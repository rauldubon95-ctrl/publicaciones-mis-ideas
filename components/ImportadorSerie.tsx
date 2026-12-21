"use client";
import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UNIDADES, type Unidad } from "@/components/SelectorSerie";
import { LIMITES_IMPORTACION, slugPropuesto, type CapituloAnalizado } from "@/lib/importarSerie";

// Pantalla de /admin/series/importar. Flujo: 1) elegir destino (serie nueva o existente),
// 2) subir los .docx (se convierten UNO POR UNO en el servidor), 3) revisar y editar cada
// texto, 4) crear los borradores. Aquí NO se publica ni se avisa a nadie: eso se hace
// después, desde /admin/series, cuando el autor ya revisó.

export interface SerieOpcion {
  id: string;
  titulo: string;
  capitulos: number;
}
export interface CategoriaOpcion {
  id: string;
  nombre: string;
}

interface Fila {
  clave: string;
  nombreArchivo: string;
  etiqueta: string;
  titulo: string;
  seccion: string;
  resumen: string;
  /** Dirección escrita a mano; si `slugManual` es false se calcula sola. */
  slug: string;
  slugManual: boolean;
  contenido: string;
  palabras: number;
  notas: number;
  avisos: string[];
  orden: number;
}

interface Resultado {
  serieId: string;
  serieSlug: string;
  creados: { id: string; slug: string; titulo: string }[];
}

const labelClass = "block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-1.5";
const botonMini =
  "inline-flex items-center justify-center rounded-sm border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed";

function aFila(c: CapituloAnalizado): Fila {
  return {
    clave: `${c.nombreArchivo}:${Math.random().toString(36).slice(2, 8)}`,
    nombreArchivo: c.nombreArchivo,
    etiqueta: c.etiqueta ?? "",
    titulo: c.titulo,
    seccion: "",
    resumen: c.resumen,
    slug: "",
    slugManual: false,
    contenido: c.contenido,
    palabras: c.palabras,
    notas: c.notas,
    avisos: c.avisos,
    orden: c.orden,
  };
}

const ordenar = (filas: Fila[]) =>
  [...filas].sort((a, b) => a.orden - b.orden || a.nombreArchivo.localeCompare(b.nombreArchivo, "es"));

export default function ImportadorSerie({ series, categorias }: { series: SerieOpcion[]; categorias: CategoriaOpcion[] }) {
  const router = useRouter();
  const uid = useId();
  const entrada = useRef<HTMLInputElement>(null);

  const [destino, setDestino] = useState<string>("nueva");
  const [nueva, setNueva] = useState<{ titulo: string; descripcion: string; unidad: Unidad; amazonUrl: string }>({
    titulo: "",
    descripcion: "",
    unidad: "Capítulo",
    amazonUrl: "",
  });
  const [categoriaId, setCategoriaId] = useState("");
  const [filas, setFilas] = useState<Fila[]>([]);
  const [leyendo, setLeyendo] = useState<string | null>(null);
  const [erroresArchivo, setErroresArchivo] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictos, setConflictos] = useState<string[]>([]);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const tituloBase = destino === "nueva" ? nueva.titulo : (series.find((s) => s.id === destino)?.titulo ?? "");
  const slugDe = (f: Fila) => (f.slugManual ? f.slug : slugPropuesto(tituloBase, f.etiqueta.trim() || null, f.titulo));

  async function leerArchivos(archivos: FileList | null) {
    if (!archivos || archivos.length === 0) return;
    const lista = Array.from(archivos).filter((f) => !filas.some((x) => x.nombreArchivo === f.name));
    const nuevas: Fila[] = [];
    const errs: string[] = [];
    setErroresArchivo([]);
    for (const f of lista) {
      setLeyendo(f.name);
      const fd = new FormData();
      fd.append("archivo", f);
      try {
        const res = await fetch("/api/admin/series/importar/convertir", { method: "POST", body: fd });
        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }
        const d = (await res.json().catch(() => ({}))) as { capitulo?: CapituloAnalizado; error?: string };
        if (!res.ok || !d.capitulo) errs.push(`${f.name}: ${d.error ?? "no se pudo convertir."}`);
        else nuevas.push(aFila(d.capitulo));
      } catch {
        errs.push(`${f.name}: error de conexión.`);
      }
    }
    setLeyendo(null);
    setFilas((prev) => ordenar([...prev, ...nuevas]));
    setErroresArchivo(errs);
    if (entrada.current) entrada.current.value = "";
  }

  const cambiar = (i: number, cambios: Partial<Fila>) => setFilas((prev) => prev.map((f, k) => (k === i ? { ...f, ...cambios } : f)));
  const quitar = (i: number) => setFilas((prev) => prev.filter((_, k) => k !== i));
  function mover(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= filas.length) return;
    setFilas((prev) => {
      const copia = [...prev];
      [copia[i], copia[j]] = [copia[j], copia[i]];
      return copia;
    });
  }

  function validar(): string[] {
    const p: string[] = [];
    if (destino === "nueva" && !nueva.titulo.trim()) p.push("Escribe el título de la serie nueva.");
    if (filas.length === 0) p.push("Sube al menos un archivo.");
    const slugs = filas.map(slugDe);
    filas.forEach((f, i) => {
      const n = i + 1;
      if (!f.titulo.trim()) p.push(`Texto ${n}: falta el título.`);
      if (!f.resumen.trim()) p.push(`Texto ${n}: falta el resumen.`);
      if (f.resumen.length > LIMITES_IMPORTACION.resumen) p.push(`Texto ${n}: el resumen pasa de ${LIMITES_IMPORTACION.resumen} caracteres.`);
      if (!slugs[i]) p.push(`Texto ${n}: falta la dirección.`);
      if (slugs[i] && slugs.indexOf(slugs[i]) !== i) p.push(`Texto ${n}: la dirección «${slugs[i]}» está repetida.`);
      if (f.contenido.length > LIMITES_IMPORTACION.contenido) p.push(`Texto ${n}: es demasiado largo (máximo ${LIMITES_IMPORTACION.contenido.toLocaleString("es")} caracteres).`);
    });
    if (filas.reduce((a, f) => a + f.contenido.length, 0) > 3_500_000) p.push("En total pasan de 3,5 millones de caracteres: importa la serie en dos tandas.");
    return p;
  }

  async function guardar() {
    setError(null);
    setConflictos([]);
    const problemas = validar();
    if (problemas.length) {
      setError(problemas.join("\n"));
      return;
    }
    setGuardando(true);
    try {
      const res = await fetch("/api/admin/series/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serie:
            destino === "nueva"
              ? { nueva: { titulo: nueva.titulo.trim(), descripcion: nueva.descripcion.trim(), unidad: nueva.unidad, amazonUrl: nueva.amazonUrl.trim() } }
              : { id: destino },
          categoriaId: categoriaId || null,
          capitulos: filas.map((f) => ({
            titulo: f.titulo.trim(),
            slug: slugDe(f),
            resumen: f.resumen.trim(),
            contenido: f.contenido,
            etiqueta: f.etiqueta.trim() || null,
            seccion: f.seccion.trim() || null,
          })),
        }),
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const d = (await res.json().catch(() => ({}))) as Partial<Resultado> & { error?: string; detalle?: { conflictos?: string[] } };
      if (!res.ok) {
        setError(d.error ?? "No se pudo crear la serie.");
        setConflictos(d.detalle?.conflictos ?? []);
      } else {
        setResultado(d as Resultado);
      }
    } catch {
      setError("Error de conexión: no sé si se guardó. Revisa /admin/series antes de reintentar, para no duplicar.");
    } finally {
      setGuardando(false);
    }
  }

  // ── Hecho ───────────────────────────────────────────────────────────────
  if (resultado) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6" role="status">
        <h2 className="text-lg font-semibold text-emerald-900">Listo: {resultado.creados.length} borradores creados</h2>
        <p className="mt-2 text-sm text-emerald-900">
          Todavía <strong>no hay nada publicado y no se avisó a nadie</strong>. Revisa los textos (como administrador los ves
          aunque sean borradores) y, cuando estés conforme, ve a <strong>Series</strong>: ahí está el botón para
          publicar los borradores de la serie y, después, el de avisar a tus suscriptores con un solo correo.
        </p>
        <ul className="mt-4 space-y-1 text-sm">
          {resultado.creados.map((c) => (
            <li key={c.id}>
              <Link href={`/publicaciones/${c.slug}`} target="_blank" rel="noopener" className="text-emerald-900 underline underline-offset-2">
                {c.titulo}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-5">
          <Link href="/admin/series" className="btn-primary inline-block px-6">Ir a Series para publicar</Link>
        </div>
      </div>
    );
  }

  const secciones = [...new Set(filas.map((f) => f.seccion.trim()).filter(Boolean))];
  const totalPalabras = filas.reduce((a, f) => a + f.palabras, 0);

  return (
    <div className="space-y-10">
      {/* 1 · Destino */}
      <section aria-labelledby={`${uid}-d`} className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 id={`${uid}-d`} className="text-base font-semibold text-zinc-900 mb-4">1 · ¿Dónde van los textos?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-dest`} className={labelClass}>Serie</label>
            <select id={`${uid}-dest`} value={destino} onChange={(e) => setDestino(e.target.value)} className="input">
              <option value="nueva">Crear una serie nueva</option>
              {series.map((s) => (
                <option key={s.id} value={s.id}>
                  Sumar al final de «{s.titulo}» ({s.capitulos} textos)
                </option>
              ))}
            </select>
          </div>
          {destino === "nueva" && (
            <>
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-t`} className={labelClass}>Título de la serie</label>
                <input id={`${uid}-t`} type="text" maxLength={160} value={nueva.titulo} onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })} className="input font-serif" />
              </div>
              <div>
                <label htmlFor={`${uid}-u`} className={labelClass}>Cada texto se llama</label>
                <select id={`${uid}-u`} value={nueva.unidad} onChange={(e) => setNueva({ ...nueva, unidad: e.target.value as Unidad })} className="input">
                  {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor={`${uid}-a`} className={labelClass}>Enlace del libro en Amazon (opcional)</label>
                <input id={`${uid}-a`} type="text" inputMode="url" maxLength={300} placeholder="https://www.amazon.com/dp/XXXXXXXXXX" value={nueva.amazonUrl} onChange={(e) => setNueva({ ...nueva, amazonUrl: e.target.value })} className="input" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-ds`} className={labelClass}>Descripción (opcional)</label>
                <textarea id={`${uid}-ds`} rows={3} maxLength={800} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} className="input" />
              </div>
            </>
          )}
          <div>
            <label htmlFor={`${uid}-c`} className={labelClass}>Categoría de los textos (opcional)</label>
            <select id={`${uid}-c`} value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="input">
              <option value="">Sin categoría</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
        </div>
      </section>

      {/* 2 · Archivos */}
      <section aria-labelledby={`${uid}-f`} className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 id={`${uid}-f`} className="text-base font-semibold text-zinc-900 mb-2">2 · Sube los Word</h2>
        <p className="mb-4 text-sm text-zinc-600">
          Elige todos los archivos <code>.docx</code> a la vez. Se ordenan solos por el nombre (Introducción, «Cap01», «Cap02»…,
          Epílogo) y podrás cambiar el orden abajo. El rótulo y el título se toman de las dos primeras líneas de cada documento.
        </p>
        <input
          ref={entrada}
          type="file"
          accept=".docx"
          multiple
          disabled={leyendo !== null}
          onChange={(e) => void leerArchivos(e.target.files)}
          className="block w-full text-sm text-zinc-700 file:mr-4 file:rounded-sm file:border file:border-zinc-300 file:bg-white file:px-3 file:py-1.5 file:text-sm hover:file:bg-zinc-50"
          aria-describedby={`${uid}-est`}
        />
        <p id={`${uid}-est`} className="mt-3 text-sm text-zinc-600" aria-live="polite">
          {leyendo ? `Leyendo «${leyendo}»…` : filas.length ? `${filas.length} textos listos · ${totalPalabras.toLocaleString("es")} palabras.` : "Aún no hay archivos."}
        </p>
        {erroresArchivo.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-sm border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
            {erroresArchivo.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
      </section>

      {/* 3 · Revisión */}
      {filas.length > 0 && (
        <section aria-labelledby={`${uid}-r`}>
          <h2 id={`${uid}-r`} className="text-base font-semibold text-zinc-900 mb-2">3 · Revisa cada texto</h2>
          <p className="mb-4 text-sm text-zinc-600">
            Todo es editable. La <strong>dirección</strong> (slug) no debería cambiar después de publicar, porque cambiarla
            rompería los enlaces ya compartidos: confírmala ahora. La <strong>sección</strong> agrupa los textos bajo un
            encabezado en la página de la serie (por ejemplo «Parte I · …»).
          </p>
          <datalist id={`${uid}-secs`}>{secciones.map((s) => <option key={s} value={s} />)}</datalist>
          <ol className="space-y-4">
            {filas.map((f, i) => {
              const slug = slugDe(f);
              const choca = conflictos.includes(slug);
              return (
                <li key={f.clave} className={`rounded-xl border bg-white p-4 ${choca ? "border-red-400" : "border-zinc-200"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-xs text-zinc-500">
                      <span className="font-medium text-zinc-700">{i + 1}.</span> {f.nombreArchivo} · {f.palabras.toLocaleString("es")} palabras · {f.notas} {f.notas === 1 ? "nota" : "notas"} al pie
                    </p>
                    <div className="flex gap-1.5">
                      <button type="button" className={botonMini} disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir el texto ${i + 1}`}>↑</button>
                      <button type="button" className={botonMini} disabled={i === filas.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar el texto ${i + 1}`}>↓</button>
                      <button type="button" className={`${botonMini} text-red-700 border-red-200 hover:bg-red-50`} onClick={() => quitar(i)}>Quitar</button>
                    </div>
                  </div>
                  {f.avisos.length > 0 && (
                    <ul className="mt-2 space-y-1 rounded-sm border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                      {f.avisos.map((a) => <li key={a}>⚠ {a}</li>)}
                    </ul>
                  )}
                  <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <div>
                      <label htmlFor={`${uid}-e${i}`} className={labelClass}>Rótulo</label>
                      <input id={`${uid}-e${i}`} type="text" maxLength={LIMITES_IMPORTACION.etiqueta} value={f.etiqueta} onChange={(e) => cambiar(i, { etiqueta: e.target.value })} className="input" placeholder="Capítulo 1" />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-ti${i}`} className={labelClass}>Título</label>
                      <input id={`${uid}-ti${i}`} type="text" maxLength={LIMITES_IMPORTACION.titulo} value={f.titulo} onChange={(e) => cambiar(i, { titulo: e.target.value })} className="input font-serif" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`${uid}-s${i}`} className={labelClass}>Sección (opcional)</label>
                      <input id={`${uid}-s${i}`} type="text" list={`${uid}-secs`} maxLength={LIMITES_IMPORTACION.seccion} value={f.seccion} onChange={(e) => cambiar(i, { seccion: e.target.value })} className="input" placeholder="Parte I · …" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`${uid}-r${i}`} className={labelClass}>Resumen <span className="normal-case font-normal">({f.resumen.length}/{LIMITES_IMPORTACION.resumen})</span></label>
                      <textarea id={`${uid}-r${i}`} rows={3} maxLength={LIMITES_IMPORTACION.resumen} value={f.resumen} onChange={(e) => cambiar(i, { resumen: e.target.value })} className="input" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`${uid}-sl${i}`} className={labelClass}>Dirección (slug)</label>
                      <input
                        id={`${uid}-sl${i}`}
                        type="text"
                        maxLength={LIMITES_IMPORTACION.slug}
                        value={slug}
                        onChange={(e) => cambiar(i, { slug: e.target.value, slugManual: true })}
                        className="input font-mono text-sm"
                        aria-invalid={choca}
                      />
                      <p className="mt-1 text-xs text-zinc-500 break-all">rauldubon.org/publicaciones/{slug || "…"}{choca && <span className="ml-2 font-medium text-red-700">Ya existe: cámbiala.</span>}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 4 · Crear */}
      {filas.length > 0 && (
        <section aria-labelledby={`${uid}-g`} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 id={`${uid}-g`} className="text-base font-semibold text-zinc-900 mb-2">4 · Crear los borradores</h2>
          <p className="mb-4 text-sm text-zinc-600">
            Se guardan {filas.length} textos como <strong>borradores</strong>, en este orden y dentro de la serie. No se publica
            nada ni se avisa a nadie.
          </p>
          {error && (
            <p className="mb-4 whitespace-pre-line rounded-sm border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>
          )}
          <button type="button" onClick={() => void guardar()} disabled={guardando || leyendo !== null} className="btn-primary px-6 disabled:opacity-50">
            {guardando ? "Creando…" : `Crear ${filas.length} borradores`}
          </button>
        </section>
      )}
    </div>
  );
}
