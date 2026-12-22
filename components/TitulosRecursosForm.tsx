"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MAXIMO_DESCRIPCION, MAXIMO_TITULO, revisarTextos } from "@/lib/textosRecurso";

interface Textos { titulo: string; descripcion: string }
interface Recurso extends Textos {
  id: string;
  slug: string;
  publicado: boolean;
  propuesta: Textos & { nota: string | null };
}
type Falla = { error: string; id?: string; campo?: "titulo" | "descripcion" };

const soloTextos = ({ titulo, descripcion }: Textos): Textos => ({ titulo, descripcion });

export default function TitulosRecursosForm({ recursos }: { recursos: Recurso[] }) {
  const router = useRouter();
  const [textos, setTextos] = useState<Record<string, Textos>>(() =>
    Object.fromEntries(recursos.map((r) => [r.id, soloTextos(r.propuesta)]))
  );
  const [enviando, setGuardando] = useState(false);
  const [refrescando, refrescar] = useTransition();
  const guardando = enviando || refrescando;
  const [falla, setFalla] = useState<Falla | null>(null);
  const [listo, setListo] = useState("");

  const actual = (r: Recurso) => textos[r.id] ?? soloTextos(r);
  const cambia = (r: Recurso) => ({
    titulo: actual(r).titulo.trim() !== r.titulo.trim(),
    descripcion: actual(r).descripcion.trim() !== r.descripcion.trim(),
  });
  const cambiados = recursos.filter((r) => cambia(r).titulo || cambia(r).descripcion);

  function escribir(id: string, valor: Textos) {
    setTextos((t) => ({ ...t, [id]: valor }));
    setListo("");
    if (falla?.id === id) setFalla(null);
  }

  function fallar(f: Falla) {
    setFalla(f);
    if (f.id) document.getElementById(`${f.campo ?? "titulo"}-${f.id}`)?.focus();
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setFalla(null);
    setListo("");
    const cambios = cambiados.map((r) => ({ id: r.id, titulo: actual(r).titulo.trim(), descripcion: actual(r).descripcion.trim() }));
    for (const c of cambios) {
      const f = revisarTextos(c.titulo, c.descripcion);
      if (f) return fallar({ ...f, id: c.id });
    }
    setGuardando(true);
    try {
      const res = await fetch("/api/admin/recursos/titulos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cambios }),
      });
      if (res.status === 401) return router.replace("/admin/login");
      const r = await res.json().catch(() => ({}));
      if (!res.ok) return fallar({ error: r.error ?? "No se pudo guardar. Intente de nuevo.", id: r.id, campo: r.campo });
      setListo(`Se ${r.guardados === 1 ? "guardó 1 recurso" : `guardaron ${r.guardados} recursos`}. Ya se ve en el sitio.`);
      refrescar(() => router.refresh());
    } catch {
      fallar({ error: "No hubo respuesta del servidor. Revise su conexión e intente de nuevo." });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate>
      <ol className="divide-y divide-zinc-200">
        {recursos.map((r) => {
          const t = actual(r);
          const c = cambia(r);
          const hayCambio = c.titulo || c.descripcion;
          const traePropuesta = r.propuesta.titulo !== r.titulo || r.propuesta.descripcion !== r.descripcion;
          const error = falla?.id === r.id ? falla : null;
          return (
            <li key={r.id} className="py-8 first:pt-0 grid gap-x-10 gap-y-5 lg:grid-cols-[2fr_3fr]">
              <div className="min-w-0">
                <p className="text-sm text-zinc-500">Ahora{!r.publicado && " · borrador"}</p>
                <h2 className="mt-1 font-serif text-lg font-semibold leading-snug text-zinc-900 wrap-anywhere">{r.titulo}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 line-clamp-5 wrap-anywhere">{r.descripcion}</p>
                <a
                  href={`/recursos/${r.slug}`}
                  target="_blank"
                  rel="noopener"
                  className="mt-3 inline-block text-sm text-zinc-700 underline underline-offset-2 hover:text-zinc-900 wrap-anywhere"
                >
                  Abrir el recurso<span className="sr-only"> {r.titulo}</span>
                </a>
              </div>

              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                  <p className={hayCambio ? "font-medium text-amber-800" : "text-zinc-500"}>
                    {c.titulo && c.descripcion ? "Cambian el título y la descripción" : c.titulo ? "Cambia el título" : c.descripcion ? "Cambia la descripción" : "Se queda como está"}
                  </p>
                  {hayCambio ? (
                    <button type="button" onClick={() => escribir(r.id, soloTextos(r))} className="py-1 text-zinc-700 underline underline-offset-2 hover:text-zinc-900">
                      Dejar como está
                    </button>
                  ) : traePropuesta ? (
                    <button type="button" onClick={() => escribir(r.id, soloTextos(r.propuesta))} className="py-1 text-zinc-700 underline underline-offset-2 hover:text-zinc-900">
                      Usar la propuesta
                    </button>
                  ) : null}
                </div>
                {r.propuesta.nota && (
                  <p id={`nota-${r.id}`} className="border border-amber-200 bg-amber-50 text-amber-900 rounded-sm px-3 py-2 text-sm">{r.propuesta.nota}</p>
                )}
                <div>
                  <label htmlFor={`titulo-${r.id}`} className="block text-sm font-medium text-zinc-900 mb-1">Título</label>
                  <textarea
                    id={`titulo-${r.id}`}
                    rows={1}
                    maxLength={MAXIMO_TITULO}
                    required
                    value={t.titulo}
                    // El título es de una sola línea aunque se escriba en un campo que crece.
                    onChange={(e) => escribir(r.id, { ...t, titulo: e.target.value.replace(/\n/g, " ") })}
                    aria-invalid={error?.campo === "titulo" || undefined}
                    aria-describedby={error ? `error-${r.id}` : r.propuesta.nota ? `nota-${r.id}` : undefined}
                    className="input field-sizing-content resize-none"
                  />
                </div>
                <div>
                  <label htmlFor={`descripcion-${r.id}`} className="block text-sm font-medium text-zinc-900 mb-1">Descripción</label>
                  <textarea
                    id={`descripcion-${r.id}`}
                    rows={4}
                    maxLength={MAXIMO_DESCRIPCION}
                    required
                    value={t.descripcion}
                    onChange={(e) => escribir(r.id, { ...t, descripcion: e.target.value })}
                    aria-invalid={error?.campo === "descripcion" || undefined}
                    aria-describedby={error ? `error-${r.id}` : undefined}
                    className="input field-sizing-content min-h-24 max-h-60 leading-relaxed"
                  />
                </div>
                {error && <p id={`error-${r.id}`} className="text-sm text-red-700">{error.error}</p>}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-zinc-200 bg-[#f8f7f4] px-4 py-4 sm:mx-0 sm:px-0">
        {/* A la derecha queda libre el sitio del botón flotante del asistente. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pr-20">
          <button type="submit" disabled={guardando || cambiados.length === 0} className="btn-primary px-6 py-2.5 disabled:opacity-60">
            {guardando ? "Guardando…" : cambiados.length === 0 ? "Sin cambios" : `Guardar ${cambiados.length} ${cambiados.length === 1 ? "cambio" : "cambios"}`}
          </button>
          <div role="alert" className="text-sm text-red-700">{falla?.error}</div>
          <div role="status" className="text-sm text-emerald-800">{listo}</div>
        </div>
      </div>
    </form>
  );
}
