// ─────────────────────────────────────────────────────────────
// Fragmentación de textos largos en PASAJES recuperables.
//
// Por qué: un artículo de ~30 000 caracteres no cabe en el contexto del modelo
// y, antes, solo se le mostraba el INICIO (los primeros 2 200 caracteres). Si la
// pregunta trataba de algo del capítulo 8, el modelo veía la introducción y no
// el capítulo. Ahora cada texto se corta en pasajes de ~1 300 caracteres, se
// indexa cada uno (texto y vector) y la recuperación devuelve el PASAJE que
// responde a la pregunta.
//
// Son funciones puras (sin red ni base de datos): se prueban solas.
// ─────────────────────────────────────────────────────────────

/** Tamaño al que se intenta llegar al agrupar (caracteres). */
export const OBJETIVO = 1300;
/** Tamaño que un fragmento nunca debe superar (las skills cortan cada fuente a 1 800). */
export const MAXIMO = 1800;
/** Cuánto de la cola del fragmento anterior se repite al inicio del siguiente. */
export const SOLAPE = 200;
/** Una cola más corta que esto se pega al fragmento anterior. */
const MINIMO_COLA = 250;
/** Tope de caracteres por documento que se guarda en D1. */
export const MAX_TEXTO_DOCUMENTO = 600_000;

export interface Fragmento {
  orden: number;
  texto: string;
}

// Convierte Markdown/HTML a texto plano CONSERVANDO párrafos y encabezados.
// (La versión anterior colapsaba todos los saltos de línea y perdía la estructura.)
export function normalizarTexto(entrada: string): string {
  return entrada
    .replace(/\r\n?/g, "\n")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&[a-z]+;/gi, " ")
    // Markdown: imágenes fuera; enlaces → su texto; encabezados → línea propia
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+(.*)$/gm, "\n$1\n")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/\*(?=\S)([^*\n]+?)(?<=\S)\*/g, "$1")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Parte un bloque largo en trozos por oraciones, cada uno de hasta MAXIMO.
function partirPorOraciones(bloque: string): string[] {
  const oraciones = bloque.split(/(?<=[.!?…])\s+(?=[A-ZÁÉÍÓÚÑ¿¡"“«(\d])/);
  const trozos: string[] = [];
  let actual = "";
  const cerrar = () => {
    if (actual.trim()) trozos.push(actual.trim());
    actual = "";
  };
  for (let o of oraciones) {
    // Una «oración» sin puntuación y más larga que MAXIMO: corte duro en un espacio.
    while (o.length > MAXIMO) {
      let corte = o.lastIndexOf(" ", MAXIMO);
      if (corte < MAXIMO * 0.5) corte = MAXIMO;
      if (actual) cerrar();
      trozos.push(o.slice(0, corte).trim());
      o = o.slice(corte).trim();
    }
    if (actual && actual.length + o.length + 1 > OBJETIVO) cerrar();
    actual = actual ? `${actual} ${o}` : o;
  }
  cerrar();
  return trozos;
}

// Última oración de un texto si es corta: se repite como solape.
function colaDeSolape(texto: string): string {
  const oraciones = texto.split(/(?<=[.!?…])\s+/);
  const ultima = oraciones[oraciones.length - 1]?.trim() ?? "";
  return ultima.length > 0 && ultima.length <= SOLAPE ? ultima : "";
}

/**
 * Divide un texto (ya normalizado) en fragmentos de ~OBJETIVO caracteres,
 * respetando párrafos y oraciones, con un pequeño solape entre vecinos.
 */
export function fragmentar(texto: string): Fragmento[] {
  const limpio = texto.trim();
  if (!limpio) return [];

  // 1) Unidades: párrafos; los muy largos (o un texto sin saltos de línea) por oraciones.
  const unidades: string[] = [];
  for (const parrafo of limpio.split(/\n{2,}|\n/)) {
    const p = parrafo.trim();
    if (!p) continue;
    if (p.length <= MAXIMO) unidades.push(p);
    else unidades.push(...partirPorOraciones(p));
  }

  // 2) Agrupar unidades hasta OBJETIVO sin pasar de MAXIMO.
  const salida: string[] = [];
  let actual: string[] = [];
  let largo = 0;
  const cerrar = () => {
    if (!actual.length) return;
    const t = actual.join("\n");
    salida.push(t);
    const cola = colaDeSolape(t);
    actual = cola ? [cola] : [];
    largo = cola.length;
  };
  for (const u of unidades) {
    if (actual.length && largo + u.length + 1 > MAXIMO) cerrar();
    actual.push(u);
    largo += u.length + 1;
    if (largo >= OBJETIVO) cerrar();
  }
  // Lo que quede: si es solo el solape repetido, no hace falta.
  if (actual.length && !(actual.length === 1 && salida.length && salida[salida.length - 1].endsWith(actual[0]))) {
    const resto = actual.join("\n");
    // Una cola muy corta se pega al fragmento anterior, pero SOLO si no lo hace pasar del máximo:
    // las skills cortan cada fuente a 1 800 caracteres y no debe perderse texto.
    if (resto.length < MINIMO_COLA && salida.length && salida[salida.length - 1].length + 1 + resto.length <= MAXIMO) {
      salida[salida.length - 1] += "\n" + resto;
    } else salida.push(resto);
  }

  return salida.map((t, i) => ({ orden: i, texto: t }));
}
