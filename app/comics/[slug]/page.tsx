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
import { comicVisible } from "@/lib/infografias";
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
  const visible = comic.publicado && comic.paginas.length > 0 && (!comic.publicarAt || comic.publicarAt <= new Date());
  // Quien administra puede verla antes de su fecha; para el resto todavía no existe.
  if (!visible && !(await isAdminAuthorized())) notFound();

  const vecina = (sentido: "asc" | "desc") =>
    prisma.comic.findFirst({
      where: { AND: [comicVisible(), { tipo: "infografia", publicarAt: sentido === "asc" ? { gt: fecha } : { lt: fecha } }] },
      orderBy: { publicarAt: sentido },
      select: { slug: true, titulo: true },
    });
  const [anterior, siguiente] = esInfografia ? await Promise.all([vecina("desc"), vecina("asc")]) : [null, null];

  const primera = comic.paginas[0];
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
    ...(comic.paginas[0]?.imageUrl && !modoPdf && { image: comic.paginas[0].imageUrl }),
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
          {!comic.publicado ? "Está en pausa." : comic.paginas.length === 0 ? "Falta subir la imagen." : `Se publica sola el ${formatFecha(fecha)}.`}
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
          <time dateTime={fecha.toISOString()}>{formatFecha(fecha)}</time>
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
                <a href={`${primera.imageUrl}?download=${comic.slug}.${primera.imageUrl.split(".").pop()}`} className="btn-secondary mt-4">
                  Descargar imagen
                </a>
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

          {(anterior || siguiente) && (
            <nav aria-label="Más infografías" className="mt-14 grid gap-4 border-t border-zinc-200 pt-8 sm:grid-cols-2">
              {[["Anterior", anterior, ""], ["Siguiente", siguiente, "sm:col-start-2 sm:text-right"]].map(([rotulo, v, clase]) => {
                const destino = v as typeof anterior;
                return destino && (
                  <Link key={rotulo as string} href={`/comics/${destino.slug}`} className={`rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-400 ${clase}`}>
                    <span className="block text-xs text-zinc-600">{rotulo as string}</span>
                    <span className="font-serif font-semibold text-zinc-900">{destino.titulo}</span>
                  </Link>
                );
              })}
            </nav>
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
