// ─────────────────────────────────────────────────────────────
// POST /embed — mantiene el índice por FRAGMENTOS (requiere X-Premium-Token)
//
// Es AUTORREPARABLE y REANUDABLE: no guarda progreso aparte, mira el estado real
// de la base de datos en cada llamada. Cada llamada hace UNA de estas cosas:
//   1. Fragmenta documentos permitidos que todavía no tienen fragmentos.
//   2. Si no queda ninguno, vectoriza un lote de fragmentos pendientes.
//   3. Si no queda nada, responde «completo».
// La pantalla /admin/embed-backfill la llama en bucle hasta recibir «completo».
// ─────────────────────────────────────────────────────────────
import type { Env } from "./types";
import { validarTokenPremium } from "./ratelimit";
import { EMBEDDING_MODEL, clausulaCorpusPermitido } from "./config";
import { fragmentar } from "./fragmentos";
import { guardarFragmentos } from "./indice-fragmentos";

const LOTE_EMBEDDING = 32;          // fragmentos por llamada al modelo de embeddings
const PRESUPUESTO_FRAGMENTOS = 120; // fragmentos que se escriben por llamada (acota el tiempo)
const MAX_DOCS_POR_LLAMADA = 8;

export async function handleEmbedRequest(request: Request, env: Env): Promise<Response> {
  if (!env.VECTORIZE_FRAG) {
    return json({ error: "Vectorize de fragmentos no configurado (binding VECTORIZE_FRAG)." }, 503);
  }

  // Auth unificada con el chat: token con expiración en X-Premium-Token,
  // validado con el mismo SESSION_SIGNING_SECRET.
  const autorizado = await validarTokenPremium(request.headers.get("X-Premium-Token"), env);
  if (!autorizado) return json({ error: "No autorizado" }, 401);

  const permitido = clausulaCorpusPermitido("d");

  // 1) Fragmentar lo que falte (documentos permitidos sin fragmentos).
  const sinFragmentos = await env.DB.prepare(
    `SELECT d.id, d.titulo, d.texto FROM documentos d
     WHERE ${permitido}
       AND NOT EXISTS (SELECT 1 FROM fragmentos f WHERE f.doc_id = d.id)
     ORDER BY d.id LIMIT ?`
  )
    .bind(MAX_DOCS_POR_LLAMADA)
    .all<{ id: number; titulo: string; texto: string }>();

  const faltantes = sinFragmentos.results ?? [];
  if (faltantes.length) {
    let escritos = 0;
    let hechos = 0;
    let ultimoId = 0;
    for (const d of faltantes) {
      escritos += await guardarFragmentos(d.id, d.titulo, fragmentar(d.texto), env);
      hechos++;
      ultimoId = d.id;
      if (escritos >= PRESUPUESTO_FRAGMENTOS) break;
    }
    return json({
      status: "en_progreso",
      procesados: await contar(env, "SELECT COUNT(*) n FROM fragmentos WHERE embebido = 1"),
      errores: 0,
      ultimoId,
      mensaje: `Fragmentados ${hechos} documento(s) (${escritos} fragmentos). Llama de nuevo para continuar.`,
    });
  }

  // 2) Vectorizar un lote de fragmentos pendientes.
  const pendientes = await env.DB.prepare(
    `SELECT f.id, f.titulo, f.texto FROM fragmentos f
     JOIN documentos d ON d.id = f.doc_id
     WHERE f.embebido = 0 AND ${permitido}
     ORDER BY f.id LIMIT ?`
  )
    .bind(LOTE_EMBEDDING)
    .all<{ id: number; titulo: string; texto: string }>();

  const lote = pendientes.results ?? [];
  if (!lote.length) {
    return json({
      status: "completo",
      procesados: await contar(env, "SELECT COUNT(*) n FROM fragmentos WHERE embebido = 1"),
      errores: 0,
      mensaje: "Todos los fragmentos están indexados en Vectorize.",
    });
  }

  let errores = 0;
  try {
    const textos = lote.map((f) => `${f.titulo}. ${f.texto}`.slice(0, 2000));
    const emb = (await env.AI.run(EMBEDDING_MODEL, { text: textos } as Parameters<typeof env.AI.run>[1])) as {
      data: number[][];
    };
    const vectores = lote
      .map((f, i) => ({ id: `f${f.id}`, values: emb.data[i], metadata: { doc: f.titulo.slice(0, 80) } }))
      .filter((v) => Array.isArray(v.values) && v.values.length > 0);

    if (vectores.length) await env.VECTORIZE_FRAG.upsert(vectores);

    const hechos = vectores.map((v) => Number(v.id.slice(1)));
    if (hechos.length) {
      await env.DB.prepare(`UPDATE fragmentos SET embebido = 1 WHERE id IN (${hechos.join(",")})`).run();
    }
    errores = lote.length - hechos.length;
  } catch {
    errores = lote.length;
  }

  const restantes = await contar(
    env,
    `SELECT COUNT(*) n FROM fragmentos f JOIN documentos d ON d.id = f.doc_id WHERE f.embebido = 0 AND ${permitido}`
  );
  return json({
    status: "en_progreso",
    procesados: await contar(env, "SELECT COUNT(*) n FROM fragmentos WHERE embebido = 1"),
    errores,
    ultimoId: lote[lote.length - 1].id,
    pendientes: restantes,
    mensaje: `Vectorizados ${lote.length - errores} fragmento(s); quedan ${restantes}.`,
  });
}

async function contar(env: Env, sql: string): Promise<number> {
  const r = await env.DB.prepare(sql).first<{ n: number }>();
  return r?.n ?? 0;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
