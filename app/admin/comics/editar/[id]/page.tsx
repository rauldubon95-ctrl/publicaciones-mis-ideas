"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { AVISO_FORMATO, claseDeImagen, subirPaginaComic } from "@/lib/subirPaginaComic";
import { BOLETIN, TEMAS } from "@/lib/infografias";

interface Pagina { id: string; imageUrl: string; orden: number; caption: string | null }
interface Comic  {
  id: string; titulo: string; descripcion: string; publicado: boolean;
  tipo: string; tema: string | null; publicarAt: string | null; contenido: string | null; textoAlternativo: string | null;
}
// El campo de fecha trabaja en la hora de El Salvador (UTC−6, sin horario de verano).
const aHoraLocal = (iso: string) => new Date(Date.parse(iso) - 6 * 3_600_000).toISOString().slice(0, 16);

export default function EditarComicPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [comic, setComic] = useState<Comic | null>(null);
  const [paginas, setPaginas] = useState<Pagina[]>([]);
  const [cargando, setCargando] = useState(true);
  const [storageOk, setStorageOk] = useState<boolean | null>(null);

  // Edición del cómic
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [publicado, setPublicado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState("");
  // Solo infografías
  const [tema, setTema] = useState("");
  const [publicarAt, setPublicarAt] = useState("");
  const [contenido, setContenido] = useState("");
  const [textoAlternativo, setTextoAlternativo] = useState("");

  // Upload de imagen
  const fileRef = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [errorUpload, setErrorUpload] = useState("");

  const labelClass = "block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-1.5";

  useEffect(() => {
    // Verificar y configurar Storage automáticamente
    fetch("/api/admin/setup-storage", { method: "POST" })
      .then((r) => r.json())
      .then((d) => setStorageOk(d.ok === true))
      .catch(() => setStorageOk(false));

    Promise.all([
      fetch(`/api/admin/comics/${id}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/admin/comics/${id}/paginas`).then((r) => r.json()),
    ]).then(([c, pags]: [Comic | null, Pagina[]]) => {
      if (!c) { router.replace("/admin/comics"); return; }
      setTema(c.tema ?? ""); setPublicarAt(c.publicarAt ? aHoraLocal(c.publicarAt) : "");
      setContenido(c.contenido ?? ""); setTextoAlternativo(c.textoAlternativo ?? "");
      setComic(c); setTitulo(c.titulo); setDescripcion(c.descripcion); setPublicado(c.publicado);
      setPaginas(pags);
    }).finally(() => setCargando(false));
  }, [id, router]);

  async function cargarPaginas() {
    const r = await fetch(`/api/admin/comics/${id}/paginas`);
    if (r.ok) setPaginas(await r.json());
  }

  async function handleGuardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true); setErrorGuardar("");
    const infografia = comic?.tipo === "infografia" ? { tema, publicarAt: publicarAt ? `${publicarAt}:00-06:00` : null, contenido, textoAlternativo } : {};
    const res = await fetch(`/api/admin/comics/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo, descripcion, publicado, ...infografia }),
    }).catch(() => null);
    setGuardando(false);
    if (!res?.ok) { setErrorGuardar((await res?.json().catch(() => null))?.error ?? "No se pudo guardar."); return; }
    setComic((prev) => prev ? { ...prev, titulo, descripcion, publicado } : prev);
  }

  async function handleSubirImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true); setErrorUpload("");

    try {
      const infografia = comic?.tipo === "infografia";
      const clase = infografia ? await claseDeImagen(file) : null;
      if (infografia && !clase) throw new Error(`El archivo ${AVISO_FORMATO}.`);
      // Un PDF se marca con caption="__pdf__" para abrirlo con el visor (ver app/comics/[slug]/page.tsx).
      await subirPaginaComic(id, file, {
        caption: clase === "boletin" ? BOLETIN : file.type === "application/pdf" ? "__pdf__" : caption,
        reemplazar: infografia,
      });
      await cargarPaginas();
      setCaption("");
    } catch (err) {
      setErrorUpload(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setSubiendo(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleEliminarPagina(paginaId: string) {
    if (!confirm("¿Eliminar esta página?")) return;
    await fetch(`/api/admin/comics/${id}/paginas`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paginaId }),
    });
    await cargarPaginas();
  }

  if (cargando) return <div className="flex items-center justify-center min-h-[60vh]"><p className="text-zinc-400 text-sm">Cargando…</p></div>;
  if (!comic) return null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <nav className="text-xs text-zinc-400 flex items-center gap-1.5 uppercase tracking-wider">
        <Link href="/admin" className="hover:text-zinc-600">Admin</Link>
        <span>/</span>
        <Link href="/admin/comics" className="hover:text-zinc-600">Cómics</Link>
        <span>/</span>
        <span className="text-zinc-600">Editar</span>
      </nav>

      {/* Datos del cómic */}
      <section className="border border-zinc-200 bg-white p-6">
        <h2 className="text-lg font-serif font-semibold text-zinc-900 mb-5">Información del cómic</h2>
        <form onSubmit={handleGuardar} className="space-y-4">
          <div>
            <label className={labelClass}>Título *</label>
            <input type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} required className="input font-serif" />
          </div>
          <div>
            <label className={labelClass}>Descripción *</label>
            <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} required rows={2} className="input resize-none" />
          </div>
          {comic.tipo === "infografia" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="inf-tema" className={labelClass}>Tema</label>
                  <select id="inf-tema" value={tema} onChange={(e) => setTema(e.target.value)} required className="input">
                    {TEMAS.map((t) => <option key={t.slug}>{t.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="inf-fecha" className={labelClass}>Fecha de publicación (opcional)</label>
                  <input id="inf-fecha" type="datetime-local" value={publicarAt} onChange={(e) => setPublicarAt(e.target.value)} aria-describedby="inf-fecha-ayuda" className="input" />
                  <p id="inf-fecha-ayuda" className="mt-1 text-xs text-zinc-600">Vacía: se ve desde ya. Con fecha: aparece sola ese día, hora de El Salvador.</p>
                </div>
              </div>
              <div>
                <label htmlFor="inf-texto" className={labelClass}>Texto que acompaña a la imagen</label>
                <textarea id="inf-texto" value={contenido} onChange={(e) => setContenido(e.target.value)} rows={14} maxLength={20000} className="input text-sm" />
              </div>
              <div>
                <label htmlFor="inf-alt" className={labelClass}>Descripción de la imagen para lectores de pantalla</label>
                <textarea id="inf-alt" value={textoAlternativo} onChange={(e) => setTextoAlternativo(e.target.value)} rows={3} maxLength={1500} className="input text-sm" />
              </div>
            </>
          )}
          {errorGuardar && <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorGuardar}</p>}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <div onClick={() => setPublicado(!publicado)}
                className={`w-10 h-5 rounded-full transition-colors duration-200 relative cursor-pointer ${publicado ? "bg-brand-700" : "bg-zinc-300"}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${publicado ? "translate-x-5" : "translate-x-0.5"}`} />
              </div>
              <span className="text-sm text-zinc-700">{publicado ? "Visible al público" : "Borrador"}</span>
            </label>
            <button type="submit" disabled={guardando} className="btn-primary">
              {guardando ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        </form>
      </section>

      {/* Subir nueva página */}
      <section className="border border-zinc-200 bg-white p-6">
        <h2 className="text-lg font-serif font-semibold text-zinc-900 mb-4">Añadir página</h2>

        {/* Estado del Storage */}
        {storageOk === false && (
          <div className="mb-4 border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm rounded-sm">
            <strong>Problema con el almacenamiento de imágenes.</strong> Asegúrate de que el bucket &quot;comics&quot; esté creado en Supabase y sea público.
          </div>
        )}
        {storageOk === true && (
          <div className="mb-4 border border-emerald-200 bg-emerald-50 text-emerald-700 px-4 py-2 text-xs rounded-sm">
            Almacenamiento listo
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className={labelClass}>Pie de imagen (opcional)</label>
            <input type="text" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300}
              className="input" placeholder="Texto educativo o descripción de la imagen" />
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              className="hidden"
              onChange={handleSubirImagen}
            />
            <button type="button" disabled={subiendo} onClick={() => fileRef.current?.click()}
              className="btn-primary w-full justify-center py-3">
              {subiendo ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />Subiendo archivo…</>
              ) : "Seleccionar y subir archivo (imagen o PDF)"}
            </button>
            {errorUpload && <p className="text-red-600 text-sm mt-2 border border-red-100 bg-red-50 px-3 py-2 rounded-sm">{errorUpload}</p>}
            <div className="text-xs text-zinc-400 mt-1.5 space-y-1">
              <p>JPEG, PNG, WebP, GIF o <strong>PDF</strong> · sin límite de tamaño.</p>
              <p className="text-zinc-500">
                <strong>Modo PDF:</strong> al subir un PDF, el cómic se mostrará como visor integrado (una sola "página"). Elimina cualquier página de imagen previa para evitar mezclarlos.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Páginas actuales */}
      <section>
        <h2 className="text-lg font-serif font-semibold text-zinc-900 mb-5">
          Páginas <span className="text-zinc-400 font-sans font-normal text-sm">({paginas.length})</span>
        </h2>
        {paginas.length === 0 ? (
          <div className="text-center py-12 text-zinc-300 border border-dashed border-zinc-200 text-sm">
            No hay páginas. Sube la primera imagen arriba.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {paginas.map((p) => {
              const esPdf = p.imageUrl.toLowerCase().split("?")[0].endsWith(".pdf") || p.caption === "__pdf__";
              return (
                <div key={p.id} className="border border-zinc-200 bg-white overflow-hidden group">
                  <div className="relative aspect-3/4 overflow-hidden bg-zinc-100">
                    {esPdf ? (
                      <div className="w-full h-full bg-linear-to-br from-zinc-100 to-amber-50 flex flex-col items-center justify-center gap-2 p-4">
                        <svg className="w-10 h-10 text-amber-700" fill="none" stroke="currentColor" strokeWidth={1.4} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-800">PDF</span>
                        <a href={p.imageUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-700 underline mt-1 truncate max-w-full px-2">
                          Ver PDF
                        </a>
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.caption === BOLETIN ? "Boletín" : p.caption ?? `Página ${p.orden}`} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                      <button onClick={() => handleEliminarPagina(p.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity bg-red-600 text-white text-xs px-3 py-1.5 rounded-sm font-medium">
                        Eliminar
                      </button>
                    </div>
                  </div>
                  <div className="px-3 py-2">
                    <span className="text-xs font-mono text-zinc-400">#{p.orden}</span>
                    {p.caption && p.caption !== "__pdf__" && <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{p.caption === BOLETIN ? "Boletín" : p.caption}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
