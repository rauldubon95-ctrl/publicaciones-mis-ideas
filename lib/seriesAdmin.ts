// Administración de series (sesión 46). SOLO SERVIDOR y SOLO ADMIN: cada ruta
// que use estas funciones debe comprobar isAdminAuthorized() antes.
//
// Reglas de diseño:
//  - Un texto pertenece a UNA serie o a ninguna (campos serie* en Publicacion).
//  - Nada se asigna solo: todo cambio viene de una decisión explícita del autor.
//  - Borrar una serie NUNCA borra artículos: quedan independientes.
//  - El orden se guarda como entero (serieOrden) y se renumera 0..n-1 cada vez
//    que se toca una serie, así nunca quedan huecos ni empates.

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { toSlug } from "@/lib/utils";
import { UNIDADES, unidadValida, type UnidadSerie } from "@/lib/series";
import { ErrorEnlaceLibro, normalizarEnlaceAmazon } from "@/lib/enlaceLibro";

export class ErrorSeries extends Error {
  constructor(message: string, public status: number = 400) {
    super(message);
  }
}

const MAX_TITULO = 160;
const MAX_DESCRIPCION = 800;
const MAX_ETIQUETA = 60;
const MAX_SECCION = 120;
const MAX_CAPITULOS = 300;

/** Texto recortado; vacío → null. */
function texto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

/** Las listas públicas (portada, /series, sitemap, artículo) se cachean. */
export function invalidarCacheSeries(): void {
  revalidateTag("series", { expire: 0 });
  revalidateTag("publicaciones", { expire: 0 });
}

// ── Lectura para el admin ────────────────────────────────────────────────

export interface CapituloAdmin {
  id: string;
  slug: string;
  titulo: string;
  publicado: boolean;
  etiqueta: string | null;
  seccion: string | null;
}

export interface SerieAdmin {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string;
  unidad: UnidadSerie;
  visible: boolean;
  orden: number;
  /** Enlace del libro completo en Amazon (ya normalizado) o null. */
  amazonUrl: string | null;
  /** true si ya se mandó el aviso de esta serie a los suscriptores. */
  avisada: boolean;
  /** Todos los capítulos (también borradores), en orden. */
  capitulos: CapituloAdmin[];
}

export async function listarSeriesAdmin(): Promise<SerieAdmin[]> {
  const filas = await prisma.serie.findMany({
    orderBy: [{ orden: "asc" }, { creadoAt: "asc" }],
    select: {
      id: true,
      slug: true,
      titulo: true,
      descripcion: true,
      unidad: true,
      visible: true,
      orden: true,
      amazonUrl: true,
      capitulos: {
        orderBy: [{ serieOrden: "asc" }, { creadoAt: "asc" }],
        select: {
          id: true,
          slug: true,
          titulo: true,
          publicado: true,
          serieEtiqueta: true,
          serieSeccion: true,
        },
      },
    },
  });
  // Series de las que ya se avisó a los suscriptores (una consulta para todas).
  const avisos = await prisma.emailEnvio.findMany({
    where: { serieId: { in: filas.map((f) => f.id) } },
    select: { serieId: true },
  });
  const avisadas = new Set(avisos.map((a) => a.serieId));

  return filas.map((f) => ({
    id: f.id,
    slug: f.slug,
    titulo: f.titulo,
    descripcion: f.descripcion,
    unidad: unidadValida(f.unidad) ? f.unidad : "Artículo",
    visible: f.visible,
    orden: f.orden,
    amazonUrl: f.amazonUrl,
    avisada: avisadas.has(f.id),
    capitulos: f.capitulos.map((c) => ({
      id: c.id,
      slug: c.slug,
      titulo: c.titulo,
      publicado: c.publicado,
      etiqueta: c.serieEtiqueta,
      seccion: c.serieSeccion,
    })),
  }));
}

/** Lo mínimo que necesita el selector del editor (se manda al navegador). */
export interface OpcionSerieEditor {
  id: string;
  titulo: string;
  unidad: UnidadSerie;
  capitulos: { id: string; titulo: string; publicado: boolean }[];
}

export async function listarOpcionesSerie(): Promise<OpcionSerieEditor[]> {
  const series = await listarSeriesAdmin();
  return series.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    unidad: s.unidad,
    capitulos: s.capitulos.map((c) => ({ id: c.id, titulo: c.titulo, publicado: c.publicado })),
  }));
}

export interface ArticuloSinSerie {
  id: string;
  slug: string;
  titulo: string;
  publicado: boolean;
}

/** Textos que todavía no están en ninguna serie (para decidir uno por uno). */
export async function articulosSinSerie(): Promise<ArticuloSinSerie[]> {
  return prisma.publicacion.findMany({
    where: { serieId: null },
    orderBy: [{ publicadoAt: "desc" }, { creadoAt: "desc" }],
    take: 500,
    select: { id: true, slug: true, titulo: true, publicado: true },
  });
}

// ── Crear / editar / borrar series ──────────────────────────────────────

export interface DatosSerie {
  titulo: string;
  descripcion?: string;
  unidad: UnidadSerie;
}

/** Campos editables de una serie ya creada. `amazonUrl: null` quita el enlace. */
export type CambiosSerie = Partial<DatosSerie> & { visible?: boolean; amazonUrl?: string | null };

export function parsearDatosSerie(raw: unknown, parcial = false): CambiosSerie {
  if (!raw || typeof raw !== "object") throw new ErrorSeries("Cuerpo inválido");
  const r = raw as Record<string, unknown>;
  const out: CambiosSerie = {};

  if (!parcial || r.titulo !== undefined) {
    const titulo = texto(r.titulo, MAX_TITULO);
    if (!titulo) throw new ErrorSeries("La serie necesita un título.");
    out.titulo = titulo;
  }
  if (r.descripcion !== undefined) {
    out.descripcion = texto(r.descripcion, MAX_DESCRIPCION) ?? "";
  }
  if (!parcial || r.unidad !== undefined) {
    if (!unidadValida(r.unidad)) {
      throw new ErrorSeries(`La unidad debe ser una de: ${UNIDADES.join(", ")}.`);
    }
    out.unidad = r.unidad;
  }
  if (r.visible !== undefined) {
    if (typeof r.visible !== "boolean") throw new ErrorSeries("'visible' debe ser verdadero o falso.");
    out.visible = r.visible;
  }
  // undefined = no tocar · "" o null = quitar el enlace · texto = validarlo y normalizarlo.
  if (r.amazonUrl !== undefined) {
    try {
      out.amazonUrl = normalizarEnlaceAmazon(r.amazonUrl);
    } catch (err) {
      if (err instanceof ErrorEnlaceLibro) throw new ErrorSeries(err.message);
      throw err;
    }
  }
  return out;
}

async function slugLibre(base: string): Promise<string> {
  const raiz = toSlug(base) || "serie";
  for (let n = 1; n < 100; n++) {
    const candidato = n === 1 ? raiz : `${raiz}-${n}`;
    const existe = await prisma.serie.findUnique({ where: { slug: candidato }, select: { id: true } });
    if (!existe) return candidato;
  }
  throw new ErrorSeries("No se pudo generar una URL libre para la serie.", 409);
}

export async function crearSerie(datos: DatosSerie): Promise<{ id: string; slug: string }> {
  const ultimo = await prisma.serie.aggregate({ _max: { orden: true } });
  return prisma.serie.create({
    data: {
      slug: await slugLibre(datos.titulo),
      titulo: datos.titulo,
      descripcion: datos.descripcion ?? "",
      unidad: datos.unidad,
      orden: (ultimo._max.orden ?? -1) + 1,
    },
    select: { id: true, slug: true },
  });
}

export async function actualizarSerie(id: string, datos: CambiosSerie): Promise<void> {
  const existe = await prisma.serie.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorSeries("La serie no existe.", 404);
  await prisma.serie.update({ where: { id }, data: datos });
}

/** Borra la serie; sus textos quedan independientes (no se borra ninguno). */
export async function eliminarSerie(id: string): Promise<{ liberados: number }> {
  const existe = await prisma.serie.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorSeries("La serie no existe.", 404);
  const [liberados] = await prisma.$transaction([
    prisma.publicacion.updateMany({
      where: { serieId: id },
      data: { serieId: null, serieOrden: null, serieEtiqueta: null, serieSeccion: null },
    }),
    prisma.serie.delete({ where: { id } }),
  ]);
  return { liberados: liberados.count };
}

/** Define el orden de las series (índice en `ids` = posición). */
export async function reordenarSeries(ids: unknown): Promise<void> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.some((x) => typeof x !== "string")) {
    throw new ErrorSeries("Lista de series inválida.");
  }
  const lista = ids as string[];
  if (new Set(lista).size !== lista.length) throw new ErrorSeries("La lista repite series.");
  const existentes = await prisma.serie.count({ where: { id: { in: lista } } });
  if (existentes !== lista.length) throw new ErrorSeries("Alguna serie ya no existe.", 404);
  await prisma.$transaction(
    lista.map((id, i) => prisma.serie.update({ where: { id }, data: { orden: i } })),
  );
}

// ── Membresía y orden de los capítulos ──────────────────────────────────

export interface ItemCapitulo {
  id: string;
  etiqueta?: string | null;
  seccion?: string | null;
}

/**
 * Reemplaza la lista completa de capítulos de una serie (membresía + orden +
 * rótulos). Los textos que estaban y ya no aparecen en la lista quedan
 * independientes; los que vienen de otra serie se mueven a esta.
 */
export async function reemplazarCapitulos(serieId: string, raw: unknown): Promise<void> {
  if (!Array.isArray(raw)) throw new ErrorSeries("Lista de capítulos inválida.");
  if (raw.length > MAX_CAPITULOS) throw new ErrorSeries(`Máximo ${MAX_CAPITULOS} capítulos por serie.`);
  const items: ItemCapitulo[] = raw.map((x) => {
    if (!x || typeof x !== "object" || typeof (x as ItemCapitulo).id !== "string") {
      throw new ErrorSeries("Capítulo inválido en la lista.");
    }
    return x as ItemCapitulo;
  });
  const ids = items.map((i) => i.id);
  if (new Set(ids).size !== ids.length) throw new ErrorSeries("La lista repite un texto.");

  const serie = await prisma.serie.findUnique({ where: { id: serieId }, select: { id: true } });
  if (!serie) throw new ErrorSeries("La serie no existe.", 404);

  const encontrados = await prisma.publicacion.count({ where: { id: { in: ids } } });
  if (encontrados !== ids.length) throw new ErrorSeries("Algún texto de la lista ya no existe.", 404);

  await prisma.$transaction([
    // Los que estaban y ya no están → independientes.
    prisma.publicacion.updateMany({
      where: { serieId, id: { notIn: ids } },
      data: { serieId: null, serieOrden: null, serieEtiqueta: null, serieSeccion: null },
    }),
    ...items.map((it, i) =>
      prisma.publicacion.update({
        where: { id: it.id },
        data: {
          serieId,
          serieOrden: i,
          serieEtiqueta: texto(it.etiqueta, MAX_ETIQUETA),
          serieSeccion: texto(it.seccion, MAX_SECCION),
        },
      }),
    ),
  ]);
}

// ── Asignación desde el editor de un artículo ───────────────────────────

/**
 *  undefined → no tocar la serie (el formulario no la modificó)
 *  null      → independiente (sin serie)
 *  { serieId, posicion?, etiqueta?, seccion? } → sumar a una serie existente
 *  { nueva: {...}, etiqueta?, seccion? }       → crear la serie y sumarlo
 */
export type AsignacionSerie =
  | null
  | { serieId: string; posicion?: number | null; etiqueta?: string | null; seccion?: string | null }
  | { nueva: DatosSerie; etiqueta?: string | null; seccion?: string | null };

export function parsearAsignacion(raw: unknown): AsignacionSerie | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== "object") throw new ErrorSeries("Serie inválida.");
  const r = raw as Record<string, unknown>;

  if (r.nueva !== undefined) {
    const datos = parsearDatosSerie(r.nueva);
    return {
      nueva: { titulo: datos.titulo!, descripcion: datos.descripcion, unidad: datos.unidad! },
      etiqueta: texto(r.etiqueta, MAX_ETIQUETA),
      seccion: texto(r.seccion, MAX_SECCION),
    };
  }
  if (typeof r.serieId !== "string" || !r.serieId) throw new ErrorSeries("Falta elegir la serie.");
  const posicion = r.posicion == null || r.posicion === "" ? null : Number(r.posicion);
  if (posicion !== null && (!Number.isFinite(posicion) || posicion < 1 || posicion > MAX_CAPITULOS)) {
    throw new ErrorSeries("La posición debe ser un número entre 1 y " + MAX_CAPITULOS + ".");
  }
  return {
    serieId: r.serieId,
    posicion,
    etiqueta: texto(r.etiqueta, MAX_ETIQUETA),
    seccion: texto(r.seccion, MAX_SECCION),
  };
}

/** Aplica la decisión del autor sobre un artículo ya guardado. */
export async function aplicarAsignacion(publicacionId: string, a: AsignacionSerie): Promise<void> {
  if (a === null) {
    await prisma.publicacion.update({
      where: { id: publicacionId },
      data: { serieId: null, serieOrden: null, serieEtiqueta: null, serieSeccion: null },
    });
    return;
  }

  // Si hay que crear la serie y algo falla después, no se deja una serie vacía.
  let creadaAhora: string | null = null;
  try {
    const serieId = "nueva" in a ? (creadaAhora = (await crearSerie(a.nueva)).id) : a.serieId;
    await colocarEnSerie(publicacionId, serieId, a, "nueva" in a);
  } catch (err) {
    if (creadaAhora) await prisma.serie.delete({ where: { id: creadaAhora } }).catch(() => {});
    throw err;
  }
}

async function colocarEnSerie(
  publicacionId: string,
  serieId: string,
  a: Exclude<AsignacionSerie, null>,
  esNueva: boolean,
): Promise<void> {
  const serie = await prisma.serie.findUnique({ where: { id: serieId }, select: { id: true } });
  if (!serie) throw new ErrorSeries("La serie elegida ya no existe.", 404);

  const otros = await prisma.publicacion.findMany({
    where: { serieId, NOT: { id: publicacionId } },
    orderBy: [{ serieOrden: "asc" }, { creadoAt: "asc" }],
    select: { id: true },
  });
  const orden = otros.map((o) => o.id);
  const posicion = esNueva || "nueva" in a ? null : a.posicion ?? null;
  const indice = posicion === null ? orden.length : Math.min(Math.max(Math.round(posicion) - 1, 0), orden.length);
  orden.splice(indice, 0, publicacionId);

  await prisma.$transaction(
    orden.map((id, i) =>
      prisma.publicacion.update({
        where: { id },
        data:
          id === publicacionId
            ? { serieId, serieOrden: i, serieEtiqueta: a.etiqueta ?? null, serieSeccion: a.seccion ?? null }
            : { serieOrden: i },
      }),
    ),
  );
}
