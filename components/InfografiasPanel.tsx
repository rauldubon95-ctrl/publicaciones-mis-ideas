"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AVISO_FORMATO, claseDeImagen, subirPaginaComic } from "@/lib/subirPaginaComic";
import { avisoDeReemplazo, BOLETIN, type ClaseImagen } from "@/lib/infografias";

interface Infografia {
  id: string; numero: number | null; titulo: string; descripcion: string; slug: string; tema: string | null;
  publicado: boolean; publicarAt: string | null; conImagen: boolean; conBoletin: boolean;
}

const IMAGENES = ["image/png", "image/jpeg", "image/webp"];
/** «07_meritocracia.png» → 7 */
const numeroDe = (nombre: string) => Number(/^0*(\d{1,3})(?=\D)/.exec(nombre)?.[1] ?? NaN);

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-SV", { day: "numeric", month: "short", year: "numeric", timeZone: "America/El_Salvador" });

export default function InfografiasPanel({ infografias, ahora }: { infografias: Infografia[]; ahora: number }) {
  const router = useRouter();
  const [avance, setAvance] = useState("");
  const [errores, setErrores] = useState<string[]>([]);
  const [trabajando, setTrabajando] = useState(false);

  async function cargarTextos(archivo: File) {
    const datos = await archivo.text().then(JSON.parse).catch(() => { throw new Error(`«${archivo.name}» no es un archivo de textos válido.`); });
    const r = await fetch("/api/admin/comics/infografias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fichas: datos?.fichas }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? "No se pudieron guardar los textos.");
    return `Textos: ${d.creadas} nuevos y ${d.actualizadas} actualizados.`;
  }

  async function cargarImagenes(archivos: File[]) {
    const lista = await fetch("/api/admin/comics/infografias").then((r) => r.json()) as { id: string; numero: number }[];
    const porNumero = new Map(lista.map((i) => [i.numero, i.id]));
    if (!archivos.some((a) => porNumero.has(numeroDe(a.name)))) {
      throw new Error("Falta el archivo de textos, el que termina en «.json»: crea las fichas donde van las imágenes. Súbalo primero, o elíjalo junto con ellas.");
    }
    const fallos: string[] = [];
    const porSubir: { archivo: File; id: string; numero: number; clase: ClaseImagen }[] = [];
    setAvance("Revisando las imágenes…");
    for (const archivo of archivos) {
      const numero = numeroDe(archivo.name);
      const id = porNumero.get(numero);
      const clase = id ? await claseDeImagen(archivo) : null;
      if (!id) fallos.push(`${archivo.name}: su número no corresponde a ninguna ficha.`);
      else if (!clase) fallos.push(`${archivo.name}: ${AVISO_FORMATO}.`);
      else porSubir.push({ archivo, id, numero, clase });
    }
    const aviso = avisoDeReemplazo(porSubir, infografias);
    if (aviso && !confirm(aviso)) return { resumen: "Imágenes: canceló el reemplazo y no se subió ninguna.", fallos };

    const pendientes = [...porSubir];
    let hechas = 0;
    const trabajador = async () => {
      for (let i = pendientes.shift(); i; i = pendientes.shift()) {
        try {
          await subirPaginaComic(i.id, i.archivo, { reemplazar: true, caption: i.clase === "boletin" ? BOLETIN : undefined });
          hechas++;
        } catch (e) {
          fallos.push(`${i.archivo.name}: ${e instanceof Error ? e.message : "no se pudo subir"}.`);
        }
        setAvance(`Imágenes: ${hechas} de ${archivos.length} subidas…`);
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador()]);
    return { resumen: `Imágenes: ${hechas} de ${archivos.length} subidas.`, fallos };
  }

  async function alElegir(lista: FileList | null) {
    const archivos = [...(lista ?? [])];
    if (archivos.length === 0) return;
    setTrabajando(true); setErrores([]); setAvance("Leyendo los archivos…");
    const resumen: string[] = [];
    try {
      const textos = archivos.filter((a) => a.name.toLowerCase().endsWith(".json"));
      const imagenes = archivos.filter((a) => IMAGENES.includes(a.type));
      const otros = archivos.filter((a) => !textos.includes(a) && !imagenes.includes(a));
      const fallos = otros.map((a) => `${a.name}: no es una imagen ni el archivo de textos.`);
      for (const t of textos) resumen.push(await cargarTextos(t));
      if (imagenes.length > 0) {
        const r = await cargarImagenes(imagenes);
        resumen.push(r.resumen);
        fallos.push(...r.fallos);
      }
      setErrores(fallos);
    } catch (e) {
      setErrores([e instanceof Error ? e.message : "No se pudo completar."]);
    }
    setAvance(resumen.join(" "));
    setTrabajando(false);
    router.refresh();
  }

  async function cambiarPausa(i: Infografia) {
    setErrores([]);
    const r = await fetch(`/api/admin/comics/${i.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: i.titulo, descripcion: i.descripcion, publicado: !i.publicado }),
    }).catch(() => null);
    if (!r?.ok) setErrores([`No se pudo cambiar «${i.titulo}».`]);
    router.refresh();
  }

  const estado = (i: Infografia) =>
    !i.publicado ? { texto: "En pausa", clase: "bg-zinc-100 text-zinc-700" }
    : !i.conImagen ? { texto: "Falta la imagen", clase: "bg-red-50 text-red-700" }
    : i.publicarAt && Date.parse(i.publicarAt) > ahora ? { texto: "Programada", clase: "bg-amber-50 text-amber-800" }
    : { texto: "Publicada", clase: "bg-emerald-50 text-emerald-700" };

  const faltan = (que: "conImagen" | "conBoletin") => infografias.filter((i) => !i[que]).map((i) => i.numero).join(", ");
  const pendientes = [["Sin infografía", faltan("conImagen")], ["Sin boletín", faltan("conBoletin")]].filter(([, n]) => n);

  return (
    <>
      <section aria-labelledby="h-subir" className="mb-10 rounded-lg border border-zinc-200 bg-white p-5">
        <h2 id="h-subir" className="mb-1 text-lg font-serif font-semibold text-zinc-900">Subir</h2>
        <p id="ayuda-subir" className="mb-4 text-sm text-zinc-600">
          Elija juntos el archivo de textos (<code>.json</code>), las infografías y los boletines. Cada imagen se empareja por el
          número con que empieza su nombre, por ejemplo <code>07_…png</code>, y el sitio distingue la infografía del boletín por su
          largo. Si vuelve a subir una, reemplaza a la anterior; antes de hacerlo le pide confirmación.
        </p>
        <label className="block text-sm font-medium text-zinc-700">
          Archivos
          <input
            type="file"
            multiple
            accept=".json,image/png,image/jpeg,image/webp"
            disabled={trabajando}
            aria-describedby="ayuda-subir"
            onChange={(e) => { const el = e.currentTarget; void alElegir(el.files).finally(() => { el.value = ""; }); }}
            className="mt-1 block w-full text-sm text-zinc-700 file:mr-4 file:min-h-10 file:cursor-pointer file:rounded file:border-0 file:bg-brand-700 file:px-4 file:text-sm file:font-medium file:text-white"
          />
        </label>
        <p role="status" className="mt-3 text-sm text-zinc-700">{avance}</p>
        {errores.length > 0 && (
          <ul role="alert" className="mt-2 list-disc rounded border border-red-200 bg-red-50 py-2 pl-8 pr-4 text-sm text-red-800">
            {errores.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
      </section>

      <h2 className="mb-3 text-lg font-serif font-semibold text-zinc-900">Todas ({infografias.length})</h2>
      {pendientes.length > 0 && (
        <dl className="mb-4 text-sm text-zinc-600">
          {pendientes.map(([rotulo, numeros]) => (
            <div key={rotulo}><dt className="inline font-medium text-zinc-700">{rotulo}:</dt> <dd className="inline">{numeros}</dd></div>
          ))}
        </dl>
      )}
      {infografias.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-10 text-center text-sm text-zinc-600">Todavía no hay infografías.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
          {infografias.map((i) => {
            const e = estado(i);
            return (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-serif font-semibold text-zinc-900">{i.numero}. {i.titulo}</p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {i.tema}{i.publicarAt && ` · ${fechaCorta(i.publicarAt)}`}{" "}
                    <span className={`ml-1 rounded px-1.5 py-0.5 font-medium ${e.clase}`}>{e.texto}</span>
                  </p>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <Link href={`/comics/${i.slug}`} target="_blank" className="py-2 text-brand-700 underline underline-offset-4">Ver<span className="sr-only"> {i.titulo}</span></Link>
                  <Link href={`/admin/comics/editar/${i.id}`} className="py-2 text-brand-700 underline underline-offset-4">Editar<span className="sr-only"> {i.titulo}</span></Link>
                  <button type="button" onClick={() => void cambiarPausa(i)} className="cursor-pointer py-2 text-zinc-700 underline underline-offset-4">
                    {i.publicado ? "Pausar" : "Reactivar"}<span className="sr-only"> {i.titulo}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
