// Series: textos escritos para leerse en orden (libros por capítulos,
// trilogías, investigaciones en partes).
//
// Desde la sesión 46 viven en la base de datos (tabla `Serie` + campos `serie*`
// de `Publicacion`) y se administran desde /admin/series y desde el editor de
// cada artículo. Antes eran una lista fija en este archivo.
//
// Regla editorial: un texto pertenece a UNA serie o a ninguna, y lo decide el
// autor; nada se asigna automáticamente.
//
// Este módulo es SOLO LECTURA PÚBLICA: devuelve únicamente series visibles y
// capítulos publicados. Las operaciones de administración están en
// lib/seriesAdmin.ts.

import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type UnidadSerie = "Capítulo" | "Parte" | "Artículo";

export const UNIDADES: readonly UnidadSerie[] = ["Capítulo", "Parte", "Artículo"];

export const UNIDAD_PLURAL: Record<UnidadSerie, string> = {
  Capítulo: "capítulos",
  Parte: "partes",
  Artículo: "artículos",
};

export function unidadValida(v: unknown): v is UnidadSerie {
  return typeof v === "string" && (UNIDADES as readonly string[]).includes(v);
}

export interface CapituloSerie {
  slug: string;
  titulo: string;
  resumen: string;
  /** Rótulo propio ("Parte II") cuando la numeración no es correlativa. */
  etiqueta: string | null;
  /** Agrupador opcional dentro de la serie ("Parte I · El problema…"). */
  seccion: string | null;
}

export interface Serie {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string;
  /** "Capítulo" para libros, "Parte" o "Artículo" para series de artículos. */
  unidad: UnidadSerie;
  /**
   * Enlace directo (ya validado) a la ficha del libro completo en Amazon, o null.
   * Se muestra en la página de la serie y en sus capítulos; nunca se redirige.
   */
  amazonUrl: string | null;
  /** Solo capítulos PUBLICADOS, en el orden que definió el autor. */
  capitulos: CapituloSerie[];
}

/**
 * Series visibles con al menos un capítulo publicado, en el orden del autor.
 * `cache` de React: una sola consulta por petición aunque la llamen la
 * portada, las 12 tarjetas y el artículo.
 *
 * Si la consulta falla (p. ej. migración aún no aplicada) se degrada a "sin
 * series" en vez de tumbar la página: las series son un extra de navegación,
 * nunca deben impedir leer un texto.
 */
export const obtenerSeries = cache(async (): Promise<Serie[]> => {
  try {
    const filas = await prisma.serie.findMany({
      where: { visible: true },
      orderBy: [{ orden: "asc" }, { creadoAt: "asc" }],
      select: {
        id: true,
        slug: true,
        titulo: true,
        descripcion: true,
        unidad: true,
        amazonUrl: true,
        capitulos: {
          where: { publicado: true },
          orderBy: [{ serieOrden: "asc" }, { creadoAt: "asc" }],
          select: {
            slug: true,
            titulo: true,
            resumen: true,
            serieEtiqueta: true,
            serieSeccion: true,
          },
        },
      },
    });
    return filas
      .map((f) => ({
        id: f.id,
        slug: f.slug,
        titulo: f.titulo,
        descripcion: f.descripcion,
        unidad: unidadValida(f.unidad) ? f.unidad : ("Artículo" as const),
        amazonUrl: f.amazonUrl,
        capitulos: f.capitulos.map((c) => ({
          slug: c.slug,
          titulo: c.titulo,
          resumen: c.resumen,
          etiqueta: c.serieEtiqueta,
          seccion: c.serieSeccion,
        })),
      }))
      .filter((s) => s.capitulos.length > 0);
  } catch (err) {
    console.error("[series] No se pudieron leer las series:", err);
    return [];
  }
});

export interface UbicacionEnSerie {
  serie: Serie;
  indice: number; // 0-based dentro de serie.capitulos (solo publicados)
  /** "Capítulo 4 de 10", "Parte II", "Artículo 2 de 3" */
  rotulo: string;
  anterior: CapituloSerie | null;
  siguiente: CapituloSerie | null;
}

export function rotuloCapitulo(serie: Serie, indice: number): string {
  const c = serie.capitulos[indice];
  if (c.etiqueta) return c.etiqueta;
  return `${serie.unidad} ${indice + 1} de ${serie.capitulos.length}`;
}

export async function serieDePublicacion(slug: string): Promise<UbicacionEnSerie | null> {
  for (const serie of await obtenerSeries()) {
    const indice = serie.capitulos.findIndex((c) => c.slug === slug);
    if (indice === -1) continue;
    return {
      serie,
      indice,
      rotulo: rotuloCapitulo(serie, indice),
      anterior: serie.capitulos[indice - 1] ?? null,
      siguiente: serie.capitulos[indice + 1] ?? null,
    };
  }
  return null;
}

export async function serieDeSlug(slug: string): Promise<Serie | undefined> {
  return (await obtenerSeries()).find((s) => s.slug === slug);
}
