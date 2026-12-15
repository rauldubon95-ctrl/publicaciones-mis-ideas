// ─────────────────────────────────────────────────────────────
// Retrieval: FTS5 (BM25) → vector → LIKE fallback
// Trabaja sobre la tabla real: documentos (D1: llm_sociolog)
// ─────────────────────────────────────────────────────────────
import type { DocumentoRecuperado, Env } from "./types";
import { EMBEDDING_MODEL, clausulaCorpusPermitido } from "./config";

const MAX_DOCS = 6;
const MAX_TEXTO = 2200; // chars por documento al LLM (~550 tokens) — método anterior

// Recuperación por PASAJES (fragmentos de ~1 300 caracteres).
const MAX_PASAJES = 8;      // pasajes que llegan al modelo
const MAX_POR_DOC = 2;      // variedad: normalmente a lo sumo 2 pasajes del mismo texto
const MAX_POR_DOC_DOMINANTE = 4; // …salvo que ese texto domine los primeros puestos (ver limitePorDoc)
const CANDIDATOS = 30;      // candidatos por vía antes de fusionar
const RRF_K = 60;           // constante de Reciprocal Rank Fusion
const BONUS_PUBLICACION = 1.25; // las publicaciones propias pesan algo más que los PDFs sueltos

// Stop words para construir query FTS sin ruido
const STOP_WORDS = new Set([
  "hola","buenas","saludos","hey","hello","gracias","adios","chau",
  "este","esta","esto","esos","esas","ellos","ellas","pero","para",
  "como","cuando","donde","quien","cuyo","cual","porque","aunque",
  "sino","desde","hasta","sobre","entre","contra","tambien","solo",
  "bien","todo","todos","cada","otro","otra","otros","algun","alguna",
  "mucho","poco","algo","nada","nunca","siempre","veces","segun",
  "que","con","del","una","uno","sus","son","hay","fue","ser","han",
  // Palabras funcionales y «de pregunta» que no ayudan a encontrar un pasaje
  "por","los","las","les","unos","unas","mas","muy","sin","ante","bajo","tras",
  "cuales","cuanto","cuantos","cuanta","cuantas","quienes","dice","dicen","autor",
  "autora","plantea","explica","menciona","habla","trata","puede","pueden","tiene",
  "the","and","for","with","from","this","that","are","has","not",
]);

// ── Punto de entrada principal ────────────────────────────────

// Punto de entrada. Recupera PASAJES; si no hay fragmentos indexados (o la tabla
// no existe aún) o salen pocos, completa/cae al método anterior por documento.
export async function recuperarDocumentos(
  query: string,
  env: Env
): Promise<DocumentoRecuperado[]> {
  let pasajes: DocumentoRecuperado[] = [];
  try {
    pasajes = await recuperarPasajes(query, env);
  } catch {
    pasajes = [];
  }
  if (pasajes.length >= 4) return pasajes;

  // Pocos pasajes (o ninguno): complementar con el método anterior, sin repetir textos.
  const legado = await recuperarDocumentosLegado(query, env);
  const yaEstan = new Set(pasajes.map((p) => p.slug));
  const extra = legado.filter((d) => !yaEstan.has(d.slug));
  return [...pasajes, ...extra].slice(0, MAX_DOCS + 1);
}

// ── Recuperación por pasajes: FTS5 + vectores, fusionados con RRF ──

interface Pasaje {
  id: number; doc_id: number; orden: number; texto: string;
  titulo: string; slug: string; tipo: string; fuente: string;
}

async function recuperarPasajes(query: string, env: Env): Promise<DocumentoRecuperado[]> {
  const t = construirTerminosFTS(query);
  const [lexicos, semanticos] = await Promise.all([
    t ? pasajesPorFTS(t, env) : Promise.resolve([] as Pasaje[]),
    env.VECTORIZE_FRAG ? pasajesPorVector(query, env).catch(() => [] as Pasaje[]) : Promise.resolve([] as Pasaje[]),
  ]);
  if (!lexicos.length && !semanticos.length) return [];

  // Reciprocal Rank Fusion: cada vía aporta 1/(k+posición). Lo que aparece en ambas sube.
  const acum = new Map<number, { p: Pasaje; puntos: number; lex: boolean; sem: boolean }>();
  const sumar = (lista: Pasaje[], via: "lex" | "sem") => {
    lista.forEach((p, i) => {
      const e = acum.get(p.id) ?? { p, puntos: 0, lex: false, sem: false };
      e.puntos += 1 / (RRF_K + i + 1);
      e[via] = true;
      acum.set(p.id, e);
    });
  };
  sumar(lexicos, "lex");
  sumar(semanticos, "sem");

  const ordenados = [...acum.values()]
    .map((e) => ({ ...e, puntos: e.puntos * (e.p.tipo === "publicacion" ? BONUS_PUBLICACION : 1) }))
    .sort((a, b) => b.puntos - a.puntos);

  // Variedad adaptativa: normalmente a lo sumo MAX_POR_DOC pasajes por texto, pero si
  // un mismo texto ocupa casi todos los primeros puestos (pregunta muy específica de
  // un texto con muchos pasajes parecidos) se le deja más espacio.
  const primeros = new Map<number, number>();
  for (const e of ordenados.slice(0, 6)) primeros.set(e.p.doc_id, (primeros.get(e.p.doc_id) ?? 0) + 1);
  const limitePorDoc = (docId: number) => {
    const n = primeros.get(docId) ?? 0;
    return n >= 4 ? MAX_POR_DOC_DOMINANTE : n >= 3 ? 3 : MAX_POR_DOC;
  };
  const porDoc = new Map<number, number>();
  const elegidos: typeof ordenados = [];
  for (const e of ordenados) {
    const n = porDoc.get(e.p.doc_id) ?? 0;
    if (n >= limitePorDoc(e.p.doc_id)) continue;
    porDoc.set(e.p.doc_id, n + 1);
    elegidos.push(e);
    if (elegidos.length >= MAX_PASAJES) break;
  }

  return elegidos.map((e) => ({
    id: e.p.doc_id,
    titulo: e.p.titulo,
    slug: e.p.slug,
    texto: e.p.texto,
    tipo: e.p.tipo,
    palabras: "",
    fuente: e.p.fuente,
    score: e.puntos,
    via: e.lex && e.sem ? ("hibrido" as const) : e.sem ? ("vector" as const) : ("fts" as const),
  }));
}

const SQL_PASAJE = `f.id, f.doc_id, f.orden, f.texto, d.titulo, d.slug, d.tipo, d.fuente`;

async function pasajesPorFTS(t: { and: string; or: string }, env: Env): Promise<Pasaje[]> {
  // AND-primero (precisión); si trae poco, se completa con OR (recall).
  const consulta = async (match: string): Promise<Pasaje[]> => {
    if (!match) return [];
    const res = await env.DB.prepare(`
      SELECT ${SQL_PASAJE}
      FROM fragmentos_fts
      JOIN fragmentos f ON f.id = fragmentos_fts.rowid
      JOIN documentos d ON d.id = f.doc_id
      WHERE fragmentos_fts MATCH ?
        AND ${clausulaCorpusPermitido("d")}
      ORDER BY bm25(fragmentos_fts, 0.5, 1.0)
      LIMIT ?
    `).bind(match, CANDIDATOS).all<Pasaje>();
    return res.results ?? [];
  };
  let lista = await consulta(t.and);
  if (lista.length < 8) {
    const orLista = await consulta(t.or);
    const ids = new Set(lista.map((p) => p.id));
    lista = [...lista, ...orLista.filter((p) => !ids.has(p.id))];
  }
  return lista.slice(0, CANDIDATOS);
}

async function pasajesPorVector(query: string, env: Env): Promise<Pasaje[]> {
  if (!env.VECTORIZE_FRAG) return [];
  const emb = await env.AI.run(
    EMBEDDING_MODEL,
    { text: [query] } as Parameters<typeof env.AI.run>[1]
  ) as { data: number[][] };
  const vector = emb.data[0];
  if (!vector) return [];

  const m = await env.VECTORIZE_FRAG.query(vector, { topK: CANDIDATOS, returnMetadata: "none" });
  const ids = (m.matches ?? [])
    .map((x) => x.id)
    .filter((id) => /^f\d+$/.test(id))
    .map((id) => Number(id.slice(1)));
  if (!ids.length) return [];

  const res = await env.DB.prepare(`
    SELECT ${SQL_PASAJE}
    FROM fragmentos f
    JOIN documentos d ON d.id = f.doc_id
    WHERE f.id IN (${ids.join(",")})
      AND ${clausulaCorpusPermitido("d")}
  `).all<Pasaje>();
  // Conservar el orden de similitud de Vectorize.
  const porId = new Map((res.results ?? []).map((p) => [p.id, p]));
  return ids.map((id) => porId.get(id)).filter((p): p is Pasaje => !!p);
}

// ── Método anterior (por documento; texto = INICIO del documento) ──

export async function recuperarDocumentosLegado(
  query: string,
  env: Env
): Promise<DocumentoRecuperado[]> {
  // Estrategia (sesión 36): correr Vectorize (semántico) EN PARALELO con
  // FTS (palabra exacta) siempre que Vectorize esté disponible. Antes
  // Vectorize solo entraba si FTS traía <3 docs, perdiendo la ventaja
  // semántica cuando FTS traía basura por palabra suelta (ej. "sentido"
  // en cualquier contexto). Mezclamos por score normalizado.
  const [fts, vectores] = await Promise.all([
    buscarConFTS(query, env),
    env.VECTORIZE ? buscarConVector(query, env).catch(() => []) : Promise.resolve([]),
  ]);

  const idsVector = new Set(vectores.map((d) => d.id));
  const idsFtsSet = new Set(fts.map((d) => d.id));
  const enAmbas = fts.filter((d) => idsVector.has(d.id));
  const soloFts = fts.filter((d) => !idsVector.has(d.id));
  const soloVector = vectores.filter((d) => !idsFtsSet.has(d.id));

  // Mezcla rebalanceada (sesión 39): antes los resultados SOLO-vector
  // llenaban todos los slots primero y expulsaban los léxicos; con el modelo
  // de embeddings previo (inglés) eso enterraba las mejores coincidencias
  // léxicas. Ahora: primero lo que coincide en AMBAS vías (máxima señal),
  // luego intercalamos léxico y semántico EMPEZANDO por el léxico, que es la
  // señal más confiable para el corpus en español.
  let combinados = [...enAmbas, ...intercalar(soloFts, soloVector)].slice(0, MAX_DOCS);

  // Fallback LIKE solo si combinados es débil
  if (combinados.length < 2) {
    const like = await buscarConLIKE(query, env, MAX_DOCS - combinados.length);
    const idsExist = new Set(combinados.map((d) => d.id));
    combinados.push(...like.filter((d) => !idsExist.has(d.id)));
  }

  // Empujón SUAVE a las publicaciones del propio sitio (tipo='publicacion')
  // sobre los PDFs sueltos del corpus (tipo='articulo'): es el contenido que
  // el autor más quiere ver citado y suele ser de mayor calidad. El bonus es
  // acotado — no entierra un documento del corpus muy relevante, solo rompe
  // cuasi-empates de posición.
  combinados = promoverPublicaciones(combinados);

  return combinados.slice(0, MAX_DOCS);
}

// Intercala dos listas empezando por la primera (léxica), sin perder elementos.
function intercalar<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

// Reordena de forma estable dando a las publicaciones del sitio un bonus
// acotado de posición (~1 puesto). Array.prototype.sort es estable en V8.
function promoverPublicaciones(docs: DocumentoRecuperado[]): DocumentoRecuperado[] {
  const BONUS = 1.3;
  return docs
    .map((d, i) => ({ d, clave: i - (d.tipo === "publicacion" ? BONUS : 0) }))
    .sort((x, y) => x.clave - y.clave)
    .map((o) => o.d);
}

// ── FTS5 con BM25 ranking ─────────────────────────────────────

async function buscarConFTS(
  query: string,
  env: Env
): Promise<DocumentoRecuperado[]> {
  const t = construirTerminosFTS(query);
  if (!t) return [];

  // AND-primero (sesión 39): exigir TODAS las palabras (en su raíz singular)
  // da PRECISIÓN — evita que un documento gane solo por repetir una palabra
  // muy común como "social/sociales" aunque no trate el tema. Si AND trae
  // poco (consulta con muchos términos o corpus escaso), se completa con OR
  // para no perder RECALL.
  let docs = await ejecutarFTS(t.and, env);
  if (docs.length < 3) {
    const orDocs = await ejecutarFTS(t.or, env);
    const ids = new Set(docs.map((d) => d.id));
    docs = [...docs, ...orDocs.filter((d) => !ids.has(d.id))].slice(0, MAX_DOCS);
  }
  return docs;
}

async function ejecutarFTS(
  match: string,
  env: Env
): Promise<DocumentoRecuperado[]> {
  if (!match) return [];
  try {
    const res = await env.DB.prepare(`
      SELECT
        d.id, d.titulo, d.slug, d.texto, d.tipo, d.palabras, d.fuente,
        bm25(documentos_fts) AS score
      FROM documentos_fts
      JOIN documentos d ON documentos_fts.rowid = d.id
      WHERE documentos_fts MATCH ?
        AND ${clausulaCorpusPermitido("d")}
      ORDER BY bm25(documentos_fts)
      LIMIT ?
    `)
      .bind(match, MAX_DOCS)
      .all<{
        id: number; titulo: string; slug: string; texto: string;
        tipo: string; palabras: string; fuente: string; score: number;
      }>();

    return (res.results ?? []).map((r) => ({
      id: r.id,
      titulo: r.titulo,
      slug: r.slug,
      texto: truncar(r.texto),
      tipo: r.tipo,
      palabras: r.palabras,
      fuente: r.fuente,
      score: Math.abs(r.score), // BM25 en SQLite es negativo → absoluto
      via: "fts" as const,
    }));
  } catch {
    return []; // FTS puede fallar si la tabla fue recién creada y aún no commitada
  }
}

// ── LIKE fallback (compatible con el sistema anterior) ─────────

async function buscarConLIKE(
  query: string,
  env: Env,
  limite: number
): Promise<DocumentoRecuperado[]> {
  const palabras = extraerPalabras(query);
  if (!palabras.length) return [];

  // Search in palabras, titulo, AND texto columns so synced articles
  // (tipo='publicacion') are found even if palabras was sparse.
  const condiciones = palabras
    .map(() => "(palabras LIKE ? OR titulo LIKE ? OR texto LIKE ?)")
    .join(" OR ");
  const scoreExpr = palabras
    .map(() => "(CASE WHEN palabras LIKE ? THEN 1 ELSE 0 END)" +
               "+(CASE WHEN titulo LIKE ? THEN 1 ELSE 0 END)" +
               "+(CASE WHEN texto LIKE ? THEN 0.5 ELSE 0 END)")
    .join("+");
  const params = palabras.flatMap((p) => [`%${p}%`, `%${p}%`, `%${p}%`]);

  try {
    const res = await env.DB.prepare(`
      SELECT id, titulo, slug, texto, tipo, palabras, fuente,
             (${scoreExpr}) AS score
      FROM documentos
      WHERE (${condiciones})
        AND ${clausulaCorpusPermitido()}
      ORDER BY score DESC
      LIMIT ?
    `)
      .bind(...params, ...params, limite)
      .all<{
        id: number; titulo: string; slug: string; texto: string;
        tipo: string; palabras: string; fuente: string; score: number;
      }>();

    return (res.results ?? [])
      .filter((r) => r.score > 0)
      .map((r) => ({
        id: r.id,
        titulo: r.titulo,
        slug: r.slug,
        texto: truncar(r.texto),
        tipo: r.tipo,
        palabras: r.palabras,
        fuente: r.fuente,
        score: r.score / palabras.length, // normalizar
        via: "like" as const,
      }));
  } catch {
    return [];
  }
}

// ── Vector retrieval (Phase 3 — Cloudflare Vectorize) ─────────

async function buscarConVector(
  query: string,
  env: Env
): Promise<DocumentoRecuperado[]> {
  if (!env.VECTORIZE) return [];

  // Generar embedding de la query (modelo multilingüe central, sesión 39).
  const embeddingRes = await env.AI.run(
    EMBEDDING_MODEL,
    { text: [query] } as Parameters<typeof env.AI.run>[1]
  ) as { data: number[][] };

  const queryVector = embeddingRes.data[0];
  if (!queryVector) return [];

  // Buscar en Vectorize
  const matches = await env.VECTORIZE.query(queryVector, {
    topK: MAX_DOCS,
    returnMetadata: "all",
  });

  if (!matches.matches || matches.matches.length === 0) return [];

  // Obtener documentos de D1 por los IDs encontrados
  const idsValidos = matches.matches
    .map((m) => m.id)
    .filter((id) => /^\d+$/.test(id));
  if (idsValidos.length === 0) return [];
  const ids = idsValidos.join(",");
  // Aunque Vectorize devuelva vectores de documentos de terceros, aquí se
  // filtran contra la lista blanca: solo se hidratan (y por tanto se citan)
  // los permitidos. Los demás match semánticos se descartan silenciosamente.
  const res = await env.DB.prepare(
    `SELECT id, titulo, slug, texto, tipo, palabras, fuente FROM documentos WHERE id IN (${ids}) AND ${clausulaCorpusPermitido()}`
  ).all<{
    id: number; titulo: string; slug: string; texto: string;
    tipo: string; palabras: string; fuente: string;
  }>();

  const scoreMap = new Map(matches.matches.map((m) => [m.id, m.score]));

  return (res.results ?? []).map((r) => ({
    id: r.id,
    titulo: r.titulo,
    slug: r.slug,
    texto: truncar(r.texto),
    tipo: r.tipo,
    palabras: r.palabras,
    fuente: r.fuente,
    score: scoreMap.get(String(r.id)) ?? 0,
    via: "vector" as const,
  }));
}

// ── Helpers ───────────────────────────────────────────────────

function construirTerminosFTS(query: string): { and: string; or: string } | null {
  const palabras = extraerPalabras(query);
  if (!palabras.length) return null;

  // Raíz singular + prefijo para FTS5. Un solo objeto con las dos variantes
  // (AND para precisión, OR para recall) que usa buscarConFTS.
  const stems = [...new Set(palabras.map(stemLigero))];
  const prefijos = stems.map((s) => `"${s}"*`);
  return { and: prefijos.join(" AND "), or: prefijos.join(" OR ") };
}

// Reduce el plural español a su raíz para el prefix-match de FTS5:
// "clases"→"clase", "sociales"→"social", "movimientos"→"movimiento".
// Sin esto, el prefijo `"clases"*` NO matchea "clase" en singular (el
// prefijo de FTS5 solo extiende hacia adelante) y se perdían los textos de
// teoría que usan el singular ("clase obrera", "clase dominante").
function stemLigero(p: string): string {
  if (p.length > 4 && p.endsWith("es")) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith("s")) return p.slice(0, -1);
  return p;
}

function extraerPalabras(query: string): string[] {
  return query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((p) => p.length >= 3 && !STOP_WORDS.has(p))
    .slice(0, 8);
}

function truncar(texto: string): string {
  if (texto.length <= MAX_TEXTO) return texto;
  const cortado = texto.slice(0, MAX_TEXTO);
  const ultimoPunto = Math.max(cortado.lastIndexOf(". "), cortado.lastIndexOf(".\n"));
  return ultimoPunto > MAX_TEXTO * 0.7
    ? cortado.slice(0, ultimoPunto + 1)
    : cortado + "…";
}

// ── Grounding ratio ───────────────────────────────────────────

export function calcularGrounding(
  respuesta: string,
  docs: DocumentoRecuperado[]
): number {
  if (docs.length === 0) return 0;

  const corpus = docs
    .map((d) => d.texto + " " + d.palabras)
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

  const oraciones = respuesta
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  if (oraciones.length === 0) return 0.5;

  let ancladas = 0;
  for (const oracion of oraciones) {
    const palabras = oracion
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .split(/\s+/)
      .filter((p) => p.length >= 5);

    if (palabras.length === 0) continue;
    const encontradas = palabras.filter((p) => corpus.includes(p)).length;
    if (encontradas / palabras.length >= 0.35) ancladas++;
  }

  return ancladas / oraciones.length;
}
