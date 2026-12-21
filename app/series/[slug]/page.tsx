import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { serieDeSlug, rotuloCapitulo, UNIDAD_PLURAL } from "@/lib/series";
import { formatoMinutos, minutosPorSlug } from "@/lib/lectura";
import { breadcrumbJsonLd, canonicalUrl } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";
import CodigoQR from "@/components/CodigoQR";
import { esEnlaceDeAfiliado, relEnlaceCompra } from "@/lib/enlaceLibro";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const serie = await serieDeSlug((await params).slug);
  if (!serie) return {};
  return {
    title: serie.titulo,
    description: serie.descripcion,
    alternates: { canonical: canonicalUrl(`/series/${serie.slug}`) },
  };
}

export default async function SeriePage({ params }: Props) {
  const serie = await serieDeSlug((await params).slug);
  if (!serie) notFound();

  // serie.capitulos ya trae solo los textos PUBLICADOS, en el orden del autor.
  const minutos = await minutosPorSlug(serie.capitulos.map((c) => c.slug));
  const capitulos = serie.capitulos.map((c, indice) => ({ ...c, indice }));
  if (capitulos.length === 0) notFound();

  const total = capitulos.reduce((acc, c) => acc + (minutos[c.slug] ?? 0), 0);
  const primero = capitulos[0];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: serie.titulo,
    description: serie.descripcion,
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    itemListElement: capitulos.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: canonicalUrl(`/publicaciones/${c.slug}`),
      name: c.titulo,
    })),
  };
  const breadcrumb = breadcrumbJsonLd([
    { name: "Inicio", path: "/" },
    { name: "Series", path: "/series" },
    { name: serie.titulo, path: `/series/${serie.slug}` },
  ]);

  let seccionAnterior: string | null = null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <JsonLd data={[jsonLd, breadcrumb]} />
      <nav aria-label="Ruta de navegación" className="mb-8 text-sm text-zinc-600">
        <ol className="flex flex-wrap items-center gap-x-2">
          <li><Link href="/" className="hover:text-zinc-900">Inicio</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/series" className="hover:text-zinc-900">Series</Link></li>
        </ol>
      </nav>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <div className="min-w-0 max-w-[44rem]">
          <header className="mb-10">
            <h1 className="font-serif font-semibold text-zinc-900 text-[clamp(2.25rem,1.6rem+2.2vw,3.25rem)] leading-[1.1] tracking-tight text-balance">
              {serie.titulo}
            </h1>
            <p className="mt-5 text-xl leading-relaxed text-zinc-700 font-serif text-pretty">{serie.descripcion}</p>
            {serie.amazonUrl && (
              <p className="mt-5 text-base text-zinc-700">
                ¿Prefieres tenerlo completo?{" "}
                <a
                  href={serie.amazonUrl}
                  target="_blank"
                  rel={relEnlaceCompra(serie.amazonUrl)}
                  className="font-medium text-zinc-900 underline decoration-zinc-400 underline-offset-4 hover:decoration-zinc-900"
                >
                  El libro está disponible en Amazon
                  <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
              </p>
            )}
          </header>

          <ol className="border-t border-zinc-300">
            {capitulos.map((c) => {
              const cabecera = c.seccion && c.seccion !== seccionAnterior ? c.seccion : null;
              seccionAnterior = c.seccion;
              return (
                <li key={c.slug}>
                  {cabecera && (
                    <p className="pt-8 pb-2 text-sm font-medium text-amber-800">{cabecera}</p>
                  )}
                  <Link href={`/publicaciones/${c.slug}`} className="group grid gap-1 border-b border-zinc-200 py-6 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-6">
                    <span className="text-sm text-zinc-600 sm:pt-1">{rotuloCapitulo(serie, c.indice).replace(/ de \d+$/, "")}</span>
                    <span className="min-w-0">
                      <span className="block font-serif text-xl sm:text-2xl font-semibold leading-snug text-zinc-900 group-hover:underline underline-offset-4 decoration-1 text-balance">
                        {c.titulo}
                      </span>
                      {c.resumen && (
                        <span className="mt-2 block text-zinc-600 leading-relaxed line-clamp-2 text-pretty">{c.resumen}</span>
                      )}
                      {minutos[c.slug] ? (
                        <span className="mt-2 block text-sm text-zinc-500">{formatoMinutos(minutos[c.slug])} de lectura</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>

        <aside className="lg:pt-2">
          <div className="lg:sticky lg:top-24 rounded-lg border border-zinc-300 bg-white p-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              <div className="flex flex-col-reverse">
                <dt className="text-sm text-zinc-600">{UNIDAD_PLURAL[serie.unidad]} publicados</dt>
                <dd className="font-serif text-3xl font-semibold text-zinc-900">{capitulos.length}</dd>
              </div>
              {total > 0 && (
                <div className="flex flex-col-reverse">
                  <dt className="text-sm text-zinc-600">de lectura en total</dt>
                  <dd className="font-serif text-3xl font-semibold text-zinc-900">{formatoMinutos(total)}</dd>
                </div>
              )}
            </dl>
            <Link
              href={`/publicaciones/${primero.slug}`}
              className="mt-6 flex w-full items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
            >
              Empezar a leer
            </Link>

            {serie.amazonUrl && (
              <div className="mt-6 border-t border-zinc-200 pt-6">
                <p className="text-sm text-zinc-600">El libro completo</p>
                <a
                  href={serie.amazonUrl}
                  target="_blank"
                  rel={relEnlaceCompra(serie.amazonUrl)}
                  className="mt-3 flex w-full items-center justify-center rounded-full border border-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-50 transition-colors"
                >
                  Ver en Amazon
                  <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
                {esEnlaceDeAfiliado(serie.amazonUrl) && (
                  <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                    Enlace de afiliado: si compras desde aquí, Amazon me paga una pequeña comisión y a ti no te
                    cuesta nada más.
                  </p>
                )}
                {/* Solo en pantallas grandes: en el celular basta con tocar el botón. */}
                <div className="mt-5 hidden lg:block">
                  <CodigoQR
                    valor={serie.amazonUrl}
                    descripcion={`Código QR que abre «${serie.titulo}» en Amazon`}
                    tamano={132}
                    className="mx-auto rounded-sm border border-zinc-200"
                  />
                  <p className="mt-2 text-center text-xs text-zinc-500">Escanéalo con tu celular</p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
