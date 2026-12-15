"use client";
import { useId, useMemo } from "react";
import { sugerirSeries } from "@/lib/sugerirSerie";

// Unidades que puede tener una serie. Se repite aquí (y no se importa de
// lib/series) porque ese módulo usa la base de datos y este es un componente
// de cliente.
export const UNIDADES = ["Capítulo", "Parte", "Artículo"] as const;
export type Unidad = (typeof UNIDADES)[number];

export interface SerieOpcion {
  id: string;
  titulo: string;
  unidad: Unidad;
  /** Textos que ya están en la serie, en orden (puede incluir el actual). */
  capitulos: { id: string; titulo: string; publicado: boolean }[];
}

export interface ValorSerie {
  modo: "ninguna" | "existente" | "nueva";
  serieId: string;
  /** Posición 1-based entre los demás textos de la serie; "" = al final. */
  posicion: string;
  etiqueta: string;
  seccion: string;
  nuevaTitulo: string;
  nuevaUnidad: Unidad;
  nuevaDescripcion: string;
}

export const SERIE_VACIA: ValorSerie = {
  modo: "ninguna",
  serieId: "",
  posicion: "",
  etiqueta: "",
  seccion: "",
  nuevaTitulo: "",
  nuevaUnidad: "Artículo",
  nuevaDescripcion: "",
};

/** Estado inicial del selector para un texto ya guardado. */
export function valorInicialSerie(
  series: SerieOpcion[],
  actual?: { id: string; serieId: string | null; serieEtiqueta: string | null; serieSeccion: string | null },
): ValorSerie {
  if (!actual?.serieId) return { ...SERIE_VACIA };
  const serie = series.find((s) => s.id === actual.serieId);
  if (!serie) return { ...SERIE_VACIA };
  const indice = serie.capitulos.findIndex((c) => c.id === actual.id);
  return {
    ...SERIE_VACIA,
    modo: "existente",
    serieId: actual.serieId,
    posicion: indice >= 0 ? String(indice + 1) : "",
    etiqueta: actual.serieEtiqueta ?? "",
    seccion: actual.serieSeccion ?? "",
  };
}

/** Lo que se manda al servidor. null = independiente. */
export function construirAsignacion(v: ValorSerie): unknown {
  if (v.modo === "ninguna") return null;
  const comunes = { etiqueta: v.etiqueta.trim() || null, seccion: v.seccion.trim() || null };
  if (v.modo === "nueva") {
    return {
      nueva: { titulo: v.nuevaTitulo.trim(), unidad: v.nuevaUnidad, descripcion: v.nuevaDescripcion.trim() },
      ...comunes,
    };
  }
  return { serieId: v.serieId, posicion: v.posicion ? Number(v.posicion) : null, ...comunes };
}

/** Texto de error si la decisión está incompleta; null si está bien. */
export function validarSerie(v: ValorSerie): string | null {
  if (v.modo === "existente" && !v.serieId) return "Elegiste sumar el texto a una serie, pero falta decir a cuál.";
  if (v.modo === "nueva" && !v.nuevaTitulo.trim()) return "Elegiste empezar una serie nueva, pero falta su título.";
  return null;
}

interface Props {
  series: SerieOpcion[];
  valor: ValorSerie;
  onChange: (v: ValorSerie) => void;
  /** Título que se está escribiendo (para sugerir una serie). */
  tituloTexto: string;
  /** Id del texto que se edita (se excluye de la lista de "después de…"). */
  idActual?: string;
}

const labelClass = "block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-1.5";

export default function SelectorSerie({ series, valor, onChange, tituloTexto, idActual }: Props) {
  const uid = useId();
  const set = (parcial: Partial<ValorSerie>) => onChange({ ...valor, ...parcial });

  const serie = series.find((s) => s.id === valor.serieId);
  // Los demás textos de la serie (sin el que se está editando).
  const otros = (serie?.capitulos ?? []).filter((c) => c.id !== idActual);

  const sugerencias = useMemo(
    () => (valor.modo === "ninguna" ? sugerirSeries(tituloTexto, series) : []),
    [valor.modo, tituloTexto, series],
  );

  const opcion = (modo: ValorSerie["modo"], titulo: string, ayuda: string) => (
    <label className="flex items-start gap-3 cursor-pointer">
      <input
        type="radio"
        name={`${uid}-modo`}
        checked={valor.modo === modo}
        onChange={() =>
          set({
            modo,
            // Al cambiar de modo se parte de un estado limpio de posición.
            posicion: "",
            ...(modo === "existente" && !valor.serieId && series.length === 1 ? { serieId: series[0].id } : {}),
          })
        }
        className="mt-1"
      />
      <span>
        <span className="block text-sm font-medium text-zinc-800">{titulo}</span>
        <span className="block text-xs text-zinc-500">{ayuda}</span>
      </span>
    </label>
  );

  return (
    <fieldset className="border border-zinc-200 rounded-xl p-5 space-y-4 bg-white">
      <legend className="px-2 text-sm font-semibold text-zinc-800">Serie</legend>
      <p className="text-sm text-zinc-600">
        Una serie agrupa textos que se leen en orden (capítulos de un libro, partes de una investigación).
        Tú decides: este texto puede ser independiente, sumarse a una serie que ya existe o iniciar una nueva.
      </p>

      {sugerencias.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
          <p className="font-medium">¿Será parte de una serie?</p>
          {sugerencias.map((s) => {
            const sg = series.find((x) => x.id === s.serieId);
            if (!sg) return null;
            return (
              <p key={s.serieId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>«{sg.titulo}» — {s.motivo}.</span>
                <button
                  type="button"
                  onClick={() => set({ modo: "existente", serieId: s.serieId, posicion: "" })}
                  className="text-xs font-medium underline underline-offset-2 hover:no-underline"
                >
                  Sumarlo a esta serie
                </button>
              </p>
            );
          })}
          <p className="text-xs text-amber-800">Es solo una sugerencia: no se hace nada hasta que lo elijas.</p>
        </div>
      )}

      <div className="space-y-3">
        {opcion("ninguna", "Texto independiente", "No pertenece a ninguna serie.")}
        {opcion(
          "existente",
          "Sumarlo a una serie existente",
          series.length ? "Eliges la serie y en qué lugar entra." : "Todavía no hay series; crea la primera con la opción de abajo.",
        )}
        {opcion("nueva", "Empezar una serie nueva con este texto", "Se crea la serie y este texto queda dentro.")}
      </div>

      {valor.modo === "existente" && (
        <div className="grid gap-4 sm:grid-cols-2 pl-7">
          <div>
            <label htmlFor={`${uid}-serie`} className={labelClass}>Serie</label>
            <select
              id={`${uid}-serie`}
              value={valor.serieId}
              onChange={(e) => set({ serieId: e.target.value, posicion: "" })}
              className="input"
            >
              <option value="">Elige una serie…</option>
              {series.map((s) => (
                <option key={s.id} value={s.id}>{s.titulo}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-pos`} className={labelClass}>Lugar dentro de la serie</label>
            <select
              id={`${uid}-pos`}
              value={valor.posicion || String(otros.length + 1)}
              onChange={(e) => set({ posicion: e.target.value })}
              disabled={!serie}
              className="input"
            >
              {otros.length === 0 && <option value="1">Será el primero</option>}
              {otros.length > 0 && <option value="1">Al principio, antes de «{otros[0].titulo.slice(0, 60)}»</option>}
              {otros.map((c, i) => (
                <option key={c.id} value={String(i + 2)}>
                  {i === otros.length - 1 ? "Al final, después de" : "Después de"} «{c.titulo.slice(0, 60)}»{c.publicado ? "" : " (borrador)"}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {valor.modo === "nueva" && (
        <div className="grid gap-4 sm:grid-cols-2 pl-7">
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-nt`} className={labelClass}>Título de la serie *</label>
            <input
              id={`${uid}-nt`}
              type="text"
              value={valor.nuevaTitulo}
              onChange={(e) => set({ nuevaTitulo: e.target.value })}
              maxLength={160}
              className="input font-serif"
              placeholder="Ej.: La ideología en disputa"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-nu`} className={labelClass}>Cada texto se llama</label>
            <select
              id={`${uid}-nu`}
              value={valor.nuevaUnidad}
              onChange={(e) => set({ nuevaUnidad: e.target.value as Unidad })}
              className="input"
            >
              {UNIDADES.map((u) => (
                <option key={u} value={u}>{u} (p. ej. «{u} 2 de 5»)</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-nd`} className={labelClass}>Descripción (opcional)</label>
            <textarea
              id={`${uid}-nd`}
              value={valor.nuevaDescripcion}
              onChange={(e) => set({ nuevaDescripcion: e.target.value })}
              maxLength={800}
              rows={2}
              className="input"
              placeholder="Una o dos frases que expliquen de qué trata la serie."
            />
          </div>
        </div>
      )}

      {valor.modo !== "ninguna" && (
        <div className="grid gap-4 sm:grid-cols-2 pl-7">
          <div>
            <label htmlFor={`${uid}-et`} className={labelClass}>
              Rótulo propio <span className="normal-case tracking-normal font-normal text-zinc-500">— opcional</span>
            </label>
            <input
              id={`${uid}-et`}
              type="text"
              value={valor.etiqueta}
              onChange={(e) => set({ etiqueta: e.target.value })}
              maxLength={60}
              className="input"
              placeholder="Ej.: Parte IV"
            />
            <p className="mt-1 text-xs text-zinc-500">Si lo dejas vacío se numera solo («Capítulo 3 de 10»).</p>
          </div>
          <div>
            <label htmlFor={`${uid}-se`} className={labelClass}>
              Sección <span className="normal-case tracking-normal font-normal text-zinc-500">— opcional</span>
            </label>
            <input
              id={`${uid}-se`}
              type="text"
              value={valor.seccion}
              onChange={(e) => set({ seccion: e.target.value })}
              maxLength={120}
              className="input"
              placeholder="Ej.: Parte II · Máscara: la tradición crítica"
            />
            <p className="mt-1 text-xs text-zinc-500">Agrupa capítulos bajo un encabezado en la página de la serie.</p>
          </div>
        </div>
      )}
    </fieldset>
  );
}
