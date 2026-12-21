"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ArticuloSinSerie, SerieAdmin, CapituloAdmin } from "@/lib/seriesAdmin";
import { UNIDADES, type Unidad } from "@/components/SelectorSerie";

interface Datos {
  series: SerieAdmin[];
  sinSerie: ArticuloSinSerie[];
}

type Aviso = { tipo: "ok" | "error"; texto: string } | null;

const labelClass = "block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-1.5";
const botonMini =
  "inline-flex items-center justify-center rounded-sm border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed";

/** Lo que cambia en una serie en el servidor; sirve para reiniciar el borrador local. */
function firma(s: SerieAdmin): string {
  return [
    s.titulo,
    s.descripcion,
    s.unidad,
    s.visible,
    s.amazonUrl ?? "",
    s.avisada,
    s.capitulos.map((c) => `${c.id}:${c.publicado ? 1 : 0}:${c.etiqueta ?? ""}:${c.seccion ?? ""}`).join("|"),
  ].join("§");
}

export default function SeriesAdminPanel({ inicial }: { inicial: Datos }) {
  const router = useRouter();
  const [series, setSeries] = useState(inicial.series);
  const [sinSerie, setSinSerie] = useState(inicial.sinSerie);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [ocupado, setOcupado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [nueva, setNueva] = useState<{ titulo: string; unidad: Unidad; descripcion: string }>({
    titulo: "",
    unidad: "Artículo",
    descripcion: "",
  });
  const uid = useId();

  async function api(url: string, method: string, body?: unknown): Promise<{ ok: boolean; error?: string; data?: { id?: string } }> {
    try {
      const res = await fetch(url, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return { ok: false, error: "Tu sesión expiró." };
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string; id?: string };
      return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? "No se pudo completar la acción." };
    } catch {
      return { ok: false, error: "Error de conexión." };
    }
  }

  async function recargar() {
    const res = await fetch("/api/admin/series");
    if (res.ok) {
      const d = (await res.json()) as Datos;
      setSeries(d.series);
      setSinSerie(d.sinSerie);
    }
  }

  /** Ejecuta una acción, recarga y avisa. Devuelve true si salió bien. */
  async function ejecutar(accion: () => Promise<{ ok: boolean; error?: string }>, okMsg: string): Promise<boolean> {
    setOcupado(true);
    setAviso(null);
    const r = await accion();
    if (r.ok) {
      await recargar();
      setAviso({ tipo: "ok", texto: okMsg });
    } else {
      setAviso({ tipo: "error", texto: r.error ?? "No se pudo completar la acción." });
    }
    setOcupado(false);
    return r.ok;
  }

  /** Avisa a los suscriptores de una serie. El mensaje usa los números que devuelve el servidor. */
  async function avisarSerie(serie: SerieAdmin, forzar: boolean): Promise<void> {
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch(`/api/admin/series/${serie.id}/avisar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forzar }),
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        estado?: string;
        enviados?: number;
        fallidos?: number;
        total?: number;
      };
      if (!res.ok) {
        setAviso({ tipo: "error", texto: d.error ?? "No se pudo enviar el aviso." });
      } else if (d.estado === "ya_enviado") {
        setAviso({ tipo: "ok", texto: `De «${serie.titulo}» ya se avisó antes; no se envió nada. Usa «Reenviar aviso» si quieres repetirlo.` });
      } else if (d.estado === "sin_suscriptores") {
        setAviso({ tipo: "ok", texto: "Todavía no hay suscriptores confirmados: no se envió nada. Podrás avisar cuando los haya." });
      } else if ((d.fallidos ?? 0) > 0) {
        setAviso({ tipo: "error", texto: `Aviso de «${serie.titulo}»: ${d.enviados} de ${d.total} enviados y ${d.fallidos} fallidos. Revisa el tope diario de Resend.` });
      } else {
        setAviso({ tipo: "ok", texto: `Aviso de «${serie.titulo}» enviado a ${d.enviados} suscriptor${d.enviados === 1 ? "" : "es"}. Te llegó una copia.` });
      }
      await recargar();
    } catch {
      setAviso({ tipo: "error", texto: "Error de conexión: no sé si el aviso salió. Revisa tu correo antes de reintentar." });
    } finally {
      setOcupado(false);
    }
  }

  /** Publica de una vez los borradores de la serie. NO avisa a los suscriptores. */
  async function publicarBorradoresSerie(serie: SerieAdmin): Promise<void> {
    await ejecutar(
      async () => {
        const r = await api(`/api/admin/series/${serie.id}/publicar`, "POST");
        return r;
      },
      `Borradores de «${serie.titulo}» publicados. No se avisó a nadie: usa «Avisar a suscriptores» cuando quieras mandar el correo de la serie.`,
    );
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const ok = await ejecutar(
      () => api("/api/admin/series", "POST", { ...nueva, titulo: nueva.titulo.trim(), descripcion: nueva.descripcion.trim() }),
      "Serie creada. Ahora súmale textos desde su tarjeta o desde el editor de cada texto.",
    );
    if (ok) {
      setNueva({ titulo: "", unidad: "Artículo", descripcion: "" });
      setCreando(false);
    }
  }

  function moverSerie(indice: number, dir: -1 | 1) {
    const ids = series.map((s) => s.id);
    const destino = indice + dir;
    if (destino < 0 || destino >= ids.length) return;
    [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
    void ejecutar(() => api("/api/admin/series", "PUT", { orden: ids }), "Orden de las series actualizado.");
  }

  function sumarSueltoAlFinal(serie: SerieAdmin, articuloId: string) {
    const lista = [
      ...serie.capitulos.map((c) => ({ id: c.id, etiqueta: c.etiqueta, seccion: c.seccion })),
      { id: articuloId },
    ];
    void ejecutar(
      () => api(`/api/admin/series/${serie.id}/capitulos`, "PUT", { capitulos: lista }),
      `Texto sumado al final de «${serie.titulo}».`,
    );
  }

  async function crearConTexto(articuloId: string, titulo: string, unidad: Unidad): Promise<boolean> {
    return ejecutar(async () => {
      const creada = await api("/api/admin/series", "POST", { titulo, unidad });
      if (!creada.ok || !creada.data?.id) return creada.ok ? { ok: false, error: "No se pudo crear la serie." } : creada;
      const sumado = await api(`/api/admin/series/${creada.data.id}/capitulos`, "PUT", { capitulos: [{ id: articuloId }] });
      if (!sumado.ok) {
        // Si no se pudo sumar el texto, no se deja una serie vacía de sobra.
        await api(`/api/admin/series/${creada.data.id}`, "DELETE");
        return sumado;
      }
      return { ok: true };
    }, `Serie «${titulo}» creada con ese texto como primero. Ya puedes sumarle más.`);
  }

  return (
    <div className="space-y-10">
      <div role={aviso?.tipo === "error" ? "alert" : "status"} aria-live="polite">
        {aviso && (
          <p
            className={`rounded-sm border px-4 py-3 text-sm ${
              aviso.tipo === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {aviso.texto}
          </p>
        )}
      </div>

      {/* ── Series existentes ─────────────────────────────────────────── */}
      <section aria-labelledby={`${uid}-series`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 id={`${uid}-series`} className="text-lg font-semibold text-zinc-900">
            Series ({series.length})
          </h2>
          <button type="button" onClick={() => setCreando((v) => !v)} className="btn-secondary text-sm" aria-expanded={creando}>
            {creando ? "Cancelar" : "Nueva serie"}
          </button>
        </div>

        {creando && (
          <form onSubmit={crear} className="mb-6 grid gap-4 sm:grid-cols-2 rounded-xl border border-zinc-200 bg-white p-5">
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-nt`} className={labelClass}>Título de la serie *</label>
              <input
                id={`${uid}-nt`}
                type="text"
                required
                maxLength={160}
                value={nueva.titulo}
                onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })}
                className="input font-serif"
              />
            </div>
            <div>
              <label htmlFor={`${uid}-nu`} className={labelClass}>Cada texto se llama</label>
              <select
                id={`${uid}-nu`}
                value={nueva.unidad}
                onChange={(e) => setNueva({ ...nueva, unidad: e.target.value as Unidad })}
                className="input"
              >
                {UNIDADES.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-nd`} className={labelClass}>Descripción (opcional)</label>
              <textarea
                id={`${uid}-nd`}
                rows={2}
                maxLength={800}
                value={nueva.descripcion}
                onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })}
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" disabled={ocupado || !nueva.titulo.trim()} className="btn-primary px-6 disabled:opacity-50">
                Crear serie vacía
              </button>
            </div>
          </form>
        )}

        {series.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-600">
            Todavía no hay series. Crea una arriba, o al editar un texto elige «Empezar una serie nueva».
          </p>
        ) : (
          <>
            <p className="mb-4 text-xs text-zinc-500">
              El orden de esta lista es el de la página <code>/series</code>. En la portada aparecen las primeras
              3 series visibles que tengan al menos 2 textos publicados.
            </p>
            <ul className="space-y-5">
              {series.map((s, i) => (
                <li key={`${s.id}:${firma(s)}`}>
                  <TarjetaSerie
                    serie={s}
                    indice={i}
                    total={series.length}
                    sinSerie={sinSerie}
                    ocupado={ocupado}
                    onMover={(dir) => moverSerie(i, dir)}
                    onGuardarDatos={(datos) =>
                      ejecutar(() => api(`/api/admin/series/${s.id}`, "PUT", datos), "Datos de la serie guardados.")
                    }
                    onAvisar={(forzar) => avisarSerie(s, forzar)}
                    onPublicarBorradores={() => void publicarBorradoresSerie(s)}
                    onGuardarCapitulos={(lista) =>
                      ejecutar(
                        () => api(`/api/admin/series/${s.id}/capitulos`, "PUT", { capitulos: lista }),
                        "Capítulos guardados.",
                      )
                    }
                    onEliminar={() => {
                      const n = s.capitulos.length;
                      const msg = n
                        ? `¿Eliminar la serie «${s.titulo}»?\n\nSus ${n} textos NO se borran: quedan como independientes.`
                        : `¿Eliminar la serie vacía «${s.titulo}»?`;
                      if (!confirm(msg)) return;
                      void ejecutar(() => api(`/api/admin/series/${s.id}`, "DELETE"), "Serie eliminada.");
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* ── Textos sin serie ──────────────────────────────────────────── */}
      <section aria-labelledby={`${uid}-sin`}>
        <h2 id={`${uid}-sin`} className="text-lg font-semibold text-zinc-900 mb-1">
          Textos sin serie ({sinSerie.length})
        </h2>
        <p className="mb-4 text-sm text-zinc-600">
          Son independientes. Si alguno debe leerse dentro de una serie, súmalo aquí o desde su editor; si no,
          déjalo como está.
        </p>
        {sinSerie.length === 0 ? (
          <p className="text-sm text-zinc-500">Todos los textos pertenecen a una serie.</p>
        ) : (
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
            {sinSerie.map((a) => (
              <FilaSinSerie
                key={a.id}
                articulo={a}
                series={series}
                ocupado={ocupado}
                onSumar={(serie) => sumarSueltoAlFinal(serie, a.id)}
                onCrear={(titulo, unidad) => crearConTexto(a.id, titulo, unidad)}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ── Un texto sin serie ────────────────────────────────────────────────────

const OPCION_NUEVA = "__nueva__";

function FilaSinSerie({
  articulo,
  series,
  ocupado,
  onSumar,
  onCrear,
}: {
  articulo: ArticuloSinSerie;
  series: SerieAdmin[];
  ocupado: boolean;
  onSumar: (serie: SerieAdmin) => void;
  onCrear: (titulo: string, unidad: Unidad) => Promise<boolean>;
}) {
  const uid = useId();
  const [destino, setDestino] = useState("");
  const [tituloNueva, setTituloNueva] = useState("");
  const [unidadNueva, setUnidadNueva] = useState<Unidad>("Artículo");
  const esNueva = destino === OPCION_NUEVA;
  const serie = series.find((s) => s.id === destino);
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <Link href={`/admin/editar/${articulo.id}`} className="block truncate text-sm font-medium text-zinc-800 hover:underline">
            {articulo.titulo}
          </Link>
          {!articulo.publicado && <span className="text-xs text-zinc-500">Borrador</span>}
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={`${uid}-d`} className="sr-only">Qué hacer con «{articulo.titulo}»</label>
          <select
            id={`${uid}-d`}
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            className="input py-1! text-sm max-w-[16rem]"
          >
            <option value="">Dejar independiente…</option>
            {series.length > 0 && (
              <optgroup label="Sumar a una serie existente">
                {series.map((s) => (
                  <option key={s.id} value={s.id}>{s.titulo}</option>
                ))}
              </optgroup>
            )}
            <option value={OPCION_NUEVA}>＋ Crear una serie nueva con este texto</option>
          </select>
          {!esNueva && (
            <button
              type="button"
              disabled={!serie || ocupado}
              onClick={() => serie && onSumar(serie)}
              className={botonMini}
            >
              Sumar al final
            </button>
          )}
        </div>
      </div>

      {esNueva && (
        <form
          className="mt-3 grid gap-3 rounded-lg border border-zinc-200 bg-zinc-50/60 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await onCrear(tituloNueva.trim(), unidadNueva);
            if (ok) {
              setDestino("");
              setTituloNueva("");
            }
          }}
        >
          <div>
            <label htmlFor={`${uid}-nt`} className={labelClass}>Título de la serie nueva *</label>
            <input
              id={`${uid}-nt`}
              type="text"
              required
              maxLength={160}
              value={tituloNueva}
              onChange={(e) => setTituloNueva(e.target.value)}
              className="input py-1! font-serif text-sm"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-nu`} className={labelClass}>Cada texto se llama</label>
            <select
              id={`${uid}-nu`}
              value={unidadNueva}
              onChange={(e) => setUnidadNueva(e.target.value as Unidad)}
              className="input py-1! text-sm"
            >
              {UNIDADES.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={ocupado || !tituloNueva.trim()} className="btn-primary px-4 text-sm disabled:opacity-50">
            Crear serie y sumar
          </button>
        </form>
      )}
    </li>
  );
}

// ── Una serie ─────────────────────────────────────────────────────────────

interface PropsTarjeta {
  serie: SerieAdmin;
  indice: number;
  total: number;
  sinSerie: ArticuloSinSerie[];
  ocupado: boolean;
  onMover: (dir: -1 | 1) => void;
  onGuardarDatos: (datos: { titulo?: string; descripcion?: string; unidad?: Unidad; visible?: boolean; amazonUrl?: string }) => Promise<boolean>;
  onAvisar: (forzar: boolean) => void;
  onPublicarBorradores: () => void;
  onGuardarCapitulos: (lista: { id: string; etiqueta: string | null; seccion: string | null }[]) => Promise<boolean>;
  onEliminar: () => void;
}

function TarjetaSerie({ serie, indice, total, sinSerie, ocupado, onMover, onGuardarDatos, onAvisar, onPublicarBorradores, onGuardarCapitulos, onEliminar }: PropsTarjeta) {
  const uid = useId();
  const [caps, setCaps] = useState<CapituloAdmin[]>(serie.capitulos);
  const [editando, setEditando] = useState(false);
  const [datos, setDatos] = useState({
    titulo: serie.titulo,
    descripcion: serie.descripcion,
    unidad: serie.unidad as Unidad,
    amazonUrl: serie.amazonUrl ?? "",
  });
  const [sumar, setSumar] = useState("");

  const sucio =
    caps.length !== serie.capitulos.length ||
    caps.some((c, i) => {
      const o = serie.capitulos[i];
      return !o || o.id !== c.id || (o.etiqueta ?? "") !== (c.etiqueta ?? "") || (o.seccion ?? "") !== (c.seccion ?? "");
    });

  // Los textos sueltos que aún no están en el borrador de esta serie.
  const disponibles = sinSerie.filter((a) => !caps.some((c) => c.id === a.id));

  function mover(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= caps.length) return;
    const copia = [...caps];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    setCaps(copia);
  }
  function cambiar(i: number, campo: "etiqueta" | "seccion", valor: string) {
    setCaps(caps.map((c, k) => (k === i ? { ...c, [campo]: valor } : c)));
  }
  function agregar() {
    const a = sinSerie.find((x) => x.id === sumar);
    if (!a) return;
    setCaps([...caps, { id: a.id, slug: a.slug, titulo: a.titulo, publicado: a.publicado, etiqueta: null, seccion: null }]);
    setSumar("");
  }

  const publicados = serie.capitulos.filter((c) => c.publicado).length;
  const borradores = serie.capitulos.length - publicados;

  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-semibold text-zinc-900">{serie.titulo}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {serie.capitulos.length} {serie.capitulos.length === 1 ? "texto" : "textos"} · {publicados} publicados · unidad: {serie.unidad}
            {!serie.visible && <span className="ml-2 rounded-sm bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-700">Oculta al público</span>}
            {serie.amazonUrl && <span className="ml-2 rounded-sm bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">Con enlace a Amazon</span>}
            {serie.avisada && <span className="ml-2 rounded-sm bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-800">Aviso enviado</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => onMover(-1)} disabled={ocupado || indice === 0} className={botonMini} aria-label={`Subir la serie «${serie.titulo}»`}>↑</button>
          <button type="button" onClick={() => onMover(1)} disabled={ocupado || indice === total - 1} className={botonMini} aria-label={`Bajar la serie «${serie.titulo}»`}>↓</button>
          <button type="button" onClick={() => setEditando((v) => !v)} className={botonMini} aria-expanded={editando}>
            {editando ? "Cerrar datos" : "Editar datos"}
          </button>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void onGuardarDatos({ visible: !serie.visible })}
            className={botonMini}
          >
            {serie.visible ? "Ocultar" : "Mostrar"}
          </button>
          {serie.visible && (
            <Link href={`/series/${serie.slug}`} target="_blank" rel="noopener" className={botonMini}>
              Ver en el sitio
            </Link>
          )}
          {borradores > 0 && (
            <button
              type="button"
              disabled={ocupado}
              className={`${botonMini} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100`}
              onClick={() => {
                const msg = `¿Publicar ahora los ${borradores} ${borradores === 1 ? "borrador" : "borradores"} de «${serie.titulo}»?\n\nQuedan visibles para todo el mundo. NO se avisa a los suscriptores: el correo de la serie es un paso aparte.`;
                if (confirm(msg)) onPublicarBorradores();
              }}
            >
              Publicar {borradores} {borradores === 1 ? "borrador" : "borradores"}
            </button>
          )}
          {serie.visible && publicados > 0 && (
            <button
              type="button"
              disabled={ocupado}
              className={botonMini}
              onClick={() => {
                const msg = serie.avisada
                  ? `Ya avisaste de «${serie.titulo}».\n\n¿Reenviar el aviso otra vez a TODOS tus suscriptores?`
                  : `¿Avisar ahora de la serie «${serie.titulo}» a tus suscriptores?\n\nSale UN solo correo para toda la serie (${publicados} ${publicados === 1 ? "texto publicado" : "textos publicados"}), no uno por capítulo. Te llegará una copia.`;
                if (confirm(msg)) onAvisar(serie.avisada);
              }}
            >
              {serie.avisada ? "Reenviar aviso" : "Avisar a suscriptores"}
            </button>
          )}
          <button type="button" disabled={ocupado} onClick={onEliminar} className={`${botonMini} text-red-700 border-red-200 hover:bg-red-50`}>
            Eliminar serie
          </button>
        </div>
      </header>

      {editando && (
        <form
          className="mt-4 grid gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await onGuardarDatos({
              titulo: datos.titulo.trim(),
              descripcion: datos.descripcion.trim(),
              unidad: datos.unidad,
              amazonUrl: datos.amazonUrl.trim(),
            });
            if (ok) setEditando(false);
          }}
        >
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-t`} className={labelClass}>Título</label>
            <input id={`${uid}-t`} type="text" required maxLength={160} value={datos.titulo} onChange={(e) => setDatos({ ...datos, titulo: e.target.value })} className="input font-serif" />
            <p className="mt-1 text-xs text-zinc-500">La dirección web de la serie no cambia aunque cambies el título (así no se rompen los enlaces compartidos).</p>
          </div>
          <div>
            <label htmlFor={`${uid}-u`} className={labelClass}>Cada texto se llama</label>
            <select id={`${uid}-u`} value={datos.unidad} onChange={(e) => setDatos({ ...datos, unidad: e.target.value as Unidad })} className="input">
              {UNIDADES.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-d`} className={labelClass}>Descripción</label>
            <textarea id={`${uid}-d`} rows={3} maxLength={800} value={datos.descripcion} onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-a`} className={labelClass}>Enlace del libro en Amazon (opcional)</label>
            <input
              id={`${uid}-a`}
              type="text"
              inputMode="url"
              maxLength={300}
              placeholder="https://www.amazon.com/dp/XXXXXXXXXX"
              value={datos.amazonUrl}
              onChange={(e) => setDatos({ ...datos, amazonUrl: e.target.value })}
              className="input"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Pega la dirección de la ficha del libro. Solo se aceptan enlaces de Amazon, y se guardan en forma corta
              (…/dp/CÓDIGO). Aparece como botón y código QR en la página de la serie. Déjalo vacío para quitarlo.
              Es un enlace directo: no pasa por ninguna ruta de este sitio, así que no genera redirecciones.
            </p>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={ocupado || !datos.titulo.trim()} className="btn-primary px-6 disabled:opacity-50">Guardar datos</button>
          </div>
        </form>
      )}

      {/* Capítulos */}
      <div className="mt-5 border-t border-zinc-100 pt-4">
        {caps.length === 0 ? (
          <p className="text-sm text-zinc-500">Esta serie aún no tiene textos.</p>
        ) : (
          <ol className="space-y-3">
            {caps.map((c, i) => (
              <li key={c.id} className="rounded-lg border border-zinc-100 bg-zinc-50/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-6 shrink-0 text-right text-sm tabular-nums text-zinc-500" aria-hidden="true">{i + 1}.</span>
                  <Link href={`/admin/editar/${c.id}`} className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-800 hover:underline">
                    {c.titulo}
                  </Link>
                  {!c.publicado && <span className="rounded-sm bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">Borrador</span>}
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} className={botonMini} aria-label={`Subir «${c.titulo}»`}>↑</button>
                    <button type="button" onClick={() => mover(i, 1)} disabled={i === caps.length - 1} className={botonMini} aria-label={`Bajar «${c.titulo}»`}>↓</button>
                    <button type="button" onClick={() => setCaps(caps.filter((_, k) => k !== i))} className={botonMini} aria-label={`Quitar «${c.titulo}» de la serie`}>
                      Quitar
                    </button>
                  </div>
                </div>
                <div className="mt-2 grid gap-2 pl-8 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${uid}-e${i}`} className="sr-only">Rótulo propio de «{c.titulo}»</label>
                    <input
                      id={`${uid}-e${i}`}
                      type="text"
                      maxLength={60}
                      value={c.etiqueta ?? ""}
                      onChange={(e) => cambiar(i, "etiqueta", e.target.value)}
                      placeholder="Rótulo propio (vacío = numeración automática)"
                      className="input py-1! text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-s${i}`} className="sr-only">Sección de «{c.titulo}»</label>
                    <input
                      id={`${uid}-s${i}`}
                      type="text"
                      maxLength={120}
                      value={c.seccion ?? ""}
                      onChange={(e) => cambiar(i, "seccion", e.target.value)}
                      placeholder="Sección (agrupa textos bajo un encabezado)"
                      className="input py-1! text-sm"
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}

        {disponibles.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label htmlFor={`${uid}-add`} className="sr-only">Sumar un texto sin serie a «{serie.titulo}»</label>
            <select id={`${uid}-add`} value={sumar} onChange={(e) => setSumar(e.target.value)} className="input py-1! text-sm max-w-md">
              <option value="">Sumar un texto sin serie…</option>
              {disponibles.map((a) => (
                <option key={a.id} value={a.id}>{a.titulo}{a.publicado ? "" : " (borrador)"}</option>
              ))}
            </select>
            <button type="button" onClick={agregar} disabled={!sumar} className={botonMini}>Agregar al final</button>
          </div>
        )}

        {sucio && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm text-amber-900">Hay cambios sin guardar en esta serie.</p>
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                void onGuardarCapitulos(
                  caps.map((c) => ({ id: c.id, etiqueta: c.etiqueta?.trim() || null, seccion: c.seccion?.trim() || null })),
                )
              }
              className="btn-primary px-5 text-sm disabled:opacity-50"
            >
              Guardar capítulos
            </button>
            <button type="button" onClick={() => setCaps(serie.capitulos)} className="btn-secondary text-sm">Descartar</button>
          </div>
        )}
      </div>
    </article>
  );
}
