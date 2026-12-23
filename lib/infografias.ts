// lib/infografias.ts
// Las infografías son cómics con `tipo = "infografia"`: viven en /comics, ordenadas por tema. La fecha es
// opcional: sin ella se ven desde que tienen su imagen; con ella, aparecen solas ese día.

import type { Prisma } from "@prisma/client";
import { toSlug } from "@/lib/utils";

export const TEMAS = [
  { nombre: "Sociológico", punto: "bg-teal-600", resumen: "Desigualdad, trabajo, familia, ciudad y vida cotidiana." },
  { nombre: "Teórico", punto: "bg-blue-600", resumen: "Conceptos y autores para interpretar la realidad." },
  { nombre: "Político", punto: "bg-red-700", resumen: "Elecciones, gobierno, actores y derechos." },
  { nombre: "Metodológico", punto: "bg-amber-700", resumen: "De la pregunta al informe: cómo se investiga." },
  { nombre: "Estadístico", punto: "bg-purple-700", resumen: "Cómo se producen y se leen los datos." },
].map((t) => ({ ...t, slug: toSlug(t.nombre) }));

export const esTema = (v: unknown): v is string => TEMAS.some((t) => t.nombre === v);

/**
 * Una infografía tiene hasta dos imágenes: la principal (`orden` 1) y el boletín, su versión larga, que es la
 * página con esta marca (`orden` 2). El boletín solo se ofrece dentro de la página de su infografía.
 */
export const BOLETIN = "__boletin__";

/** Lo que ve el público: publicado, con su imagen principal y sin una fecha pendiente. */
export function comicVisible(ahora = new Date()): Prisma.ComicWhereInput {
  return { publicado: true, paginas: { some: { orden: 1 } }, OR: [{ publicarAt: null }, { publicarAt: { lte: ahora } }] };
}

export interface Ficha {
  numero: number;
  titulo: string;
  descripcion: string;
  tema: string;
  /** `undefined` = no tocar la fecha que tenga; `null` = quitarla. */
  publicarAt: Date | null | undefined;
  contenido: string;
  textoAlternativo: string;
}

const texto = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max ? v.trim() : null;

/** Convierte una fecha recibida en Date, o null si no es válida. */
export function leerFecha(v: unknown): Date | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Valida una ficha del archivo de textos. Devuelve la ficha limpia o el nombre del dato que falla. */
export function validarFicha(cruda: unknown): Ficha | { error: string } {
  const f = (cruda ?? {}) as Record<string, unknown>;
  const numero = f.numero;
  if (typeof numero !== "number" || !Number.isInteger(numero) || numero < 1 || numero > 999) return { error: "numero" };
  const titulo = texto(f.titulo, 200);
  if (!titulo || !toSlug(titulo)) return { error: "titulo" };
  const descripcion = texto(f.descripcion, 600);
  if (!descripcion) return { error: "descripcion" };
  if (!esTema(f.tema)) return { error: "tema" };
  const publicarAt = f.publicarAt == null ? (f.publicarAt as null | undefined) : leerFecha(f.publicarAt);
  if (f.publicarAt != null && !publicarAt) return { error: "publicarAt" };
  const contenido = texto(f.contenido, 20_000);
  if (!contenido) return { error: "contenido" };
  const textoAlternativo = texto(f.textoAlternativo, 1_500);
  if (!textoAlternativo) return { error: "textoAlternativo" };
  return { numero, titulo, descripcion, tema: f.tema, publicarAt, contenido, textoAlternativo };
}
