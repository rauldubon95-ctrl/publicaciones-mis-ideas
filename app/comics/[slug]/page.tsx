import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatFecha } from "@/lib/utils";
import Link from "next/link";
import ComicReader from "@/components/ComicReader";
import PdfReader from "@/components/PdfReader";
import TrackView from "@/components/TrackView";
import JsonLd from "@/components/JsonLd";
import BotonesCompartir from "@/components/BotonesCompartir";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { BOLETIN, comicVisible, TEMAS } from "@/lib/infografias";
import TarjetaInfografia from "@/components/TarjetaInfografia";
import type { Metadata } from "next";
import { BASE_URL, breadcrumbJsonLd, canonicalUrl, ogImagenes, recortarDescripcion, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await prisma.comic.findFirst({
    where: { slug, ...comicVisible() },
    select: { titulo: true, descripcion: true, tipo: true, paginas: { take: 1, orderBy: { orden: "asc" }, select: { imageUrl: true } } },
  });
  if (!c) return { robots: { index: false } };
  // Al compartir una infografía se ve la propia imagen.
  const imagenes = c.tipo === "infografia" ? [{ url: c.paginas[0].imageUrl, width: 1080, height: 1920, alt: c.titulo }] : ogImagenes();
  const descripcion = recortarDescripcion(c.descripcion);
  const url = canonicalUrl(`/comics/${slug}`);
  return {
    title: c.titulo,
    description: descripcion,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: c.titulo,
      description: descripcion,
      url,
      siteName: SITE_NAME,
      locale: "es_ES",
      images: imagenes,
    },
    twitter: {
      card: "summary_large_image",
      title: c.titulo,
      description: descripcion,
      images: imagenes.map((i) => i.url),
    },
  };
}

const descarga = (url: string, nombre: string) => `${url}?download=${nombre}.${url.split(".").pop()}`;

// Detecta si la primera "página" del cómic apunta a un PDF (por extensión de URL
// o por presencia del marcador "__pdf__" en el caption). En ese caso, todo el
// cómic se renderiza con el visor PdfReader, no con el ComicReader tradicional.
function esPdf(url: string, caption: string | null): boolean {
  const limpio = url.split("?")[0].split("#")[0].toLowerCase();
  return limpio.endsWith(".pdf") || caption === "__pdf__";
}

export default async function ComicPage({ params }: Props) {
  const { slug } = await params;
  const comic = await prisma.comic.findUnique({
    where: { slug },
    include: { paginas: { orderBy: { orden: "asc" } } },
  });
  if (!comic) notFound();

  const esInfografia = comic.tipo === "infografia";
  const fecha = comic.publicarAt ?? comic.creadoAt;
  const primera = comic.paginas.find((p) => p.orden === 1);
  const boletin = esInfografia ? comic.paginas.find((p) => p.caption === BOLETIN) : undefined;
  const visible = comic.publicado && primera !== undefined && (!comic.publicarAt || comic.publicarAt <= new Date());
  // Quien administra puede verla antes de su fecha; para el resto todavía no existe.
  if (!visible && !(await isAdminAuthorized())) notFound();

  // Las que siguen a esta dentro de su tema; al llegar a la última, vuelve a empezar.
  const tema = esInfografia ? TEMAS.find((t) => t.nombre === comic.tema) : undefined;
  const delTema = tema
    ? await prisma.comic.findMany({
        where: { AND: [comicVisible(), { tipo: "infografia", tema: tema.nombre, id: { not: comic.id } }] },
        orderBy: { numero: "asc" },
        select: { slug: true, titulo: true, numero: true, publicarAt: true, paginas: { where: { orden: 1 }, take: 1, select: { imageUrl: true } } },
      })
    : [];
  const posterior = (i: { numero: number | null }) => (i.numero ?? 0) > (comic.numero ?? 0);
  const relacionadas = [...delTema.filter(posterior), ...delTema.filter((i) => !posterior(i))].slice(0, 4);

  const modoPdf = primera ? esPdf(primera.imageUrl, primera.caption) : false;

  const comicJsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: comic.titulo,
    description: recortarDescripcion(comic.descripcion),
    url: canonicalUrl(`/comics/${slug}`),
    inLanguage: "es",
    author: { "@type": "Person", name: SITE_NAME, url: BASE_URL },
    ...(esInfografia && { datePublished: fecha.toISOString(), keywords: comic.tema ?? undefined, isAccessibleForFree: true }),
    ...(primera && !modoPdf && { image: primera.imageUrl }),
  };

  const breadcrumb = breadcrumbJsonLd([
    { name: "Inicio", path: "/" },
    { name: "Cómics", path: "/comics" },
    { name: comic.titulo, path: `/comics/${slug}` },
  ]);

  return (
    <div className={`${esInfografia ? "max-w-6xl" : modoPdf ? "max-w-5xl" : "max-w-3xl"} mx-auto px-4 sm:px-6 py-12`}>
      {visible ? (
        <>
          <JsonLd data={[comicJsonLd, breadcrumb]} />
          <TrackView tipo="comic" contenidoId={comic.id} />
        </>
      ) : (
        <p role="status" className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Solo usted la ve.{" "}
          {!comic.publicado ? "Está en pausa." : !primera ? "Falta subir la imagen." : `Se publica sola el ${formatFecha(fecha)}.`}
        </p>
      )}
      <nav className="text-sm text-zinc-600 mb-8 flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-zinc-600 transition-colors">Inicio</Link>
        <span>/</span>
        <Link href="/comics" className="hover:text-zinc-600 transition-colors">Cómics</Link>
        <span>/</span>
        <span className="text-zinc-600 truncate">{comic.titulo}</span>
      </nav>

      <header className="mb-8 border-b border-zinc-200 pb-6">
        <p className="text-sm font-medium text-amber-800 mb-2">
          {esInfografia ? `Infografía · ${comic.tema}` : modoPdf ? "Material · PDF" : "Cómic · secuencial"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-serif font-semibold text-zinc-900 mb-3 tracking-tight">{comic.titulo}</h1>
        <p className="text-zinc-500 text-base leading-relaxed mb-4 max-w-2xl">{comic.descripcion}</p>
        <div className="flex items-center gap-4 text-xs text-zinc-500">
          {(!esInfografia || comic.publicarAt) && <time dateTime={fecha.toISOString()}>{formatFecha(fecha)}</time>}
          {!modoPdf && !esInfografia && <span>{comic.paginas.length} páginas</span>}
        </div>
      </header>

      {esInfografia ? (
        <>
          <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
            {primera && (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={primera.imageUrl}
                  alt={comic.textoAlternativo ?? comic.titulo}
                  width={1080}
                  height={1920}
                  fetchPriority="high"
                  className="h-auto w-full rounded-xl border border-zinc-200"
                />
                <div className="mt-4 flex flex-wrap gap-3">
                  <a href={descarga(primera.imageUrl, comic.slug)} className="btn-secondary">Descargar infografía</a>
                  {boletin && <a href={descarga(boletin.imageUrl, `${comic.slug}-boletin`)} className="btn-secondary">Descargar boletín</a>}
                </div>
                {boletin && (
                  <details className="mt-4 rounded-xl border border-zinc-200 bg-white">
                    <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-800">Ver el boletín en una sola imagen</summary>
                    {/* El texto del boletín ya está en esta página: la descripción solo dice qué es. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={boletin.imageUrl}
                      alt={`Boletín «${comic.titulo}». Su contenido es el texto de esta página.`}
                      loading="lazy"
                      fetchPriority="low"
                      className="h-auto w-full rounded-b-xl border-t border-zinc-200"
                    />
                  </details>
                )}
              </div>
            )}
            <div>
              <div className="prose prose-zinc max-w-none font-serif prose-headings:font-semibold prose-h2:mt-0 prose-h2:text-xl prose-a:text-brand-700 prose-p:text-zinc-800 prose-li:text-zinc-800 [&_h2:not(:first-child)]:mt-8">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{comic.contenido ?? ""}</ReactMarkdown>
              </div>
              <div className="mt-8 border-t border-zinc-200 pt-6">
                <BotonesCompartir titulo={comic.titulo} path={`/comics/${slug}`} />
              </div>
            </div>
          </div>

          {tema && relacionadas.length > 0 && (
            <section aria-labelledby="h-relacionadas" className="mt-14 border-t border-zinc-200 pt-8">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 id="h-relacionadas" className="font-serif text-xl font-semibold text-zinc-900">Más del tema {tema.nombre.toLowerCase()}</h2>
                <Link href={`/comics?tema=${tema.slug}#infografias`} className="text-sm text-brand-700 underline underline-offset-4">Ver todo el tema</Link>
              </div>
              <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-6">
                {relacionadas.map((i) => <li key={i.slug}><TarjetaInfografia titulo="h3" infografia={i} diferida /></li>)}
              </ul>
            </section>
          )}
        </>
      ) : modoPdf && primera ? (
        <PdfReader pdfUrl={primera.imageUrl} titulo={comic.titulo} />
      ) : (
        <ComicReader paginas={comic.paginas} />
      )}
    </div>
  );
}
