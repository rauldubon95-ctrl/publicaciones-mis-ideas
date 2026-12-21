// Importador de series desde Word: análisis de cada capítulo. Funciones PURAS (sin
// base de datos ni red): las usa el servidor al convertir cada archivo y la pantalla
// /admin/series/importar para proponer direcciones, así que no importes aquí nada que
// sea solo de servidor.
//
// Lo que se propone sale SIEMPRE del propio texto del autor (su rótulo, su título, su
// primer párrafo); nada se inventa. El autor lo revisa y lo edita antes de guardar.

import { toSlug } from "@/lib/utils";

/** Límites iguales a los del editor de un solo texto (PUT /api/admin/publicaciones/[id]). */
export const LIMITES_IMPORTACION = {
  titulo: 200,
  slug: 200,
  resumen: 600,
  contenido: 100_000,
  etiqueta: 60,
  seccion: 120,
  capitulos: 60,
} as const;

export interface CapituloAnalizado {
  nombreArchivo: string;
  /** "Capítulo 3", "Introducción", "Epílogo"… o null si el Word no trae rótulo. */
  etiqueta: string | null;
  titulo: string;
  resumen: string;
  /** Texto sin la cabecera (rótulo y título, que van aparte). */
  contenido: string;
  palabras: number;
  notas: number;
  /** Posición propuesta según el nombre del archivo (para ordenar). */
  orden: number;
  avisos: string[];
}

/** Quita las barras con que Markdown escapa signos («1\.», «\*»). */
function sinEscapes(texto: string): string {
  return texto.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");
}

/** Texto plano de un párrafo Markdown (sin énfasis, enlaces ni llamadas a nota). */
function aTextoPlano(md: string): string {
  return sinEscapes(
    md
      .replace(/\[\^\d+\]/g, "")
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_]{1,3}/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function tituloDeArchivo(nombre: string): string {
  return (
    nombre
      .replace(/\.docx$/i, "")
      .replace(/[_-]+/g, " ")
      .replace(/\b[vV]\d+\b/g, "")
      .replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, "$1 $2")
      .replace(/\s+/g, " ")
      .trim() || "Sin título"
  );
}

const COMILLAS_INICIALES = /^["“«'‘]/;

/** Primer párrafo con cuerpo real (no epígrafe, atribución, encabezado ni nota). */
function elegirParrafoDeResumen(parrafos: string[]): string {
  const i = parrafos.findIndex((p) => /^—\s*✦\s*—$/.test(p.trim()));
  const candidatos = (i >= 0 ? parrafos.slice(i + 1) : parrafos).map((p) => p.trim()).filter(Boolean);
  const esCuerpo = (p: string) =>
    p.length >= 60 &&
    !/^_[\s\S]*_$/.test(p) && // epígrafe en cursiva
    !/^[—–>#|-]/.test(p) && // atribución, cita, encabezado, tabla, viñeta
    !/^\[\^\d+\]:/.test(p); // definición de nota
  return candidatos.find(esCuerpo) ?? candidatos[0] ?? "";
}

export function proponerResumen(cuerpo: string, max = 320): string {
  const p = aTextoPlano(elegirParrafoDeResumen(cuerpo.split(/\n{2,}/)));
  if (p.length <= max) return p;
  const corte = p.slice(0, max);
  const fin = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("? "), corte.lastIndexOf("! "));
  return fin > 120 ? corte.slice(0, fin + 1) : corte.slice(0, corte.lastIndexOf(" ")).trimEnd() + "…";
}

/**
 * Orden propuesto por el nombre del archivo: Introducción/Prólogo primero, «Cap03»
 * por su número, Epílogo/Conclusión al final; lo demás, en el medio por nombre.
 */
export function ordenDeArchivo(nombre: string): number {
  const n = nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/(^|[^a-z])(introduc|prolog|presentaci)/.test(n)) return -1000;
  const cap = /cap(?:itulo)?[\s_.-]*0*(\d{1,3})(?!\d)/.exec(n);
  if (cap) return Number(cap[1]);
  if (/(^|[^a-z])(epilog|conclusi|posfacio)/.test(n)) return 100_000;
  return 5_000;
}

export function analizarCapitulo(nombreArchivo: string, markdown: string): CapituloAnalizado {
  const avisos: string[] = [];
  const parrafos = markdown.trim().split(/\n{2,}/);
  const p0 = (parrafos[0] ?? "").trim();
  const p1 = (parrafos[1] ?? "").trim();

  let etiqueta: string | null = null;
  let titulo = "";
  let resto = parrafos;

  const negrita = /^\*\*([^*]{1,60})\*\*$/.exec(p0);
  const cursiva = /^_([\s\S]+)_$/.exec(p1);
  const p1EsTitulo = !!cursiva && cursiva[1].length <= 200 && !COMILLAS_INICIALES.test(cursiva[1].trim());
  const encabezado = /^#{1,3}\s+(.+)$/.exec(p0);

  if (negrita && p1EsTitulo) {
    etiqueta = aTextoPlano(negrita[1]);
    titulo = aTextoPlano(cursiva![1]);
    resto = parrafos.slice(2);
  } else if (encabezado) {
    titulo = aTextoPlano(encabezado[1]);
    resto = parrafos.slice(1);
  } else if (negrita) {
    etiqueta = aTextoPlano(negrita[1]);
    titulo = etiqueta;
    resto = parrafos.slice(1);
    avisos.push(`No encontré un título debajo de «${etiqueta}»: usé el mismo rótulo. Escríbelo tú abajo.`);
  } else {
    titulo = tituloDeArchivo(nombreArchivo);
    avisos.push("No encontré rótulo ni título al principio del Word: usé el nombre del archivo. Revísalos.");
  }

  const contenido = resto.join("\n\n").trim() + "\n";
  if (!resto.join("").trim()) avisos.push("El documento no tiene texto después del título.");
  if (contenido.length > LIMITES_IMPORTACION.contenido) {
    avisos.push(
      `El texto tiene ${contenido.length.toLocaleString("es")} caracteres y el máximo por texto es ${LIMITES_IMPORTACION.contenido.toLocaleString("es")}. Divídelo en dos.`
    );
  }

  return {
    nombreArchivo,
    etiqueta,
    titulo: titulo.slice(0, LIMITES_IMPORTACION.titulo),
    resumen: proponerResumen(contenido),
    contenido,
    palabras: (contenido.match(/\S+/g) ?? []).length,
    notas: (contenido.match(/^\[\^\d+\]:/gm) ?? []).length,
    orden: ordenDeArchivo(nombreArchivo),
    avisos,
  };
}

/**
 * Dirección propuesta: «<serie>-cap-3-<título corto>». El título corto es lo que
 * va antes de los dos puntos. Una vez publicada, la dirección no debe cambiar
 * (cambiarla obligaría a una redirección), por eso el autor la ve antes de guardar.
 */
export function slugPropuesto(tituloSerie: string, etiqueta: string | null, titulo: string): string {
  const num = etiqueta ? /(\d{1,3})\s*$/.exec(etiqueta)?.[1] : undefined;
  const parteEtiqueta = etiqueta ? (num && /cap/i.test(etiqueta) ? `cap-${num}` : toSlug(etiqueta)) : "";
  const partes = [toSlug(tituloSerie), parteEtiqueta, toSlug(titulo.split(":")[0])].filter(Boolean);
  const slug = partes.join("-");
  return slug.length > 80 ? slug.slice(0, 80).replace(/-[^-]*$/, "") : slug;
}
