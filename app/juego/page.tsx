import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import BotonesCompartir from "@/components/BotonesCompartir";
import JsonLd from "@/components/JsonLd";
import JuegoMarco from "@/components/JuegoMarco";
import MuroRecurso from "@/components/MuroRecurso";
import PrecioConConversion from "@/components/PrecioConConversion";
import { tieneAccesoRecurso } from "@/lib/accesoRecurso";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { RUTA_JUEGO_GRATIS, SLUG_JUEGO_COMPLETO, TITULO_JUEGO } from "@/lib/juego";
import { prisma } from "@/lib/prisma";
import { BASE_URL, breadcrumbJsonLd, canonicalUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-dynamic";

const DESCRIPCION =
  "Aventura para aprender sociología con Marx, Durkheim y Weber. Se juega en el navegador, en computadora o teléfono. El primer mundo es gratis.";
const IMAGEN = { url: "/juego/valle.jpg", width: 1200, height: 630, alt: "El Valle, primer lugar del juego" };

export const metadata: Metadata = {
  title: TITULO_JUEGO,
  description: DESCRIPCION,
  alternates: { canonical: canonicalUrl("/juego") },
  openGraph: {
    type: "website",
    title: TITULO_JUEGO,
    description: DESCRIPCION,
    url: canonicalUrl("/juego"),
    siteName: SITE_NAME,
    locale: "es_ES",
    images: [IMAGEN],
  },
  twitter: { card: "summary_large_image", title: TITULO_JUEGO, description: DESCRIPCION, images: [IMAGEN.url] },
};

const LENTES = [
  { quien: "Karl Marx", pregunta: "¿Quién trabaja, quién decide y quién se queda con lo producido?" },
  { quien: "Émile Durkheim", pregunta: "¿Qué mantiene unida a la gente y qué pasa cuando eso se rompe?" },
  { quien: "Max Weber", pregunta: "¿Qué sentido le da cada quien a lo que hace y por qué obedece?" },
];

export default async function JuegoPage() {
  // La edición completa es un recurso de pago normal. Si no existe, no está publicada o no tiene
  // precio, la página solo ofrece la gratuita. Guardada en prueba, la abre solo quien administra.
  const guardada = await prisma.recursoHtml.findFirst({
    where: { slug: SLUG_JUEGO_COMPLETO, esPremium: true },
    select: { id: true, slug: true, titulo: true, precioCentavos: true, publicado: true },
  });
  const completa = guardada?.publicado && (guardada.precioCentavos ?? 0) > 0 ? guardada : null;
  const [admin, comprado] = guardada
    ? await Promise.all([isAdminAuthorized(), completa ? tieneAccesoRecurso(completa.id) : false])
    : [false, false];
  const enPrueba = admin && !!guardada && !guardada.publicado;
  const tieneCompleta = !!completa && (admin || comprado);

  const juegoJsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: TITULO_JUEGO,
    description: DESCRIPCION,
    url: canonicalUrl("/juego"),
    image: canonicalUrl(IMAGEN.url),
    inLanguage: "es",
    genre: "Educativo",
    gamePlatform: "Navegador web",
    author: { "@type": "Person", name: SITE_NAME, url: BASE_URL },
  };
  const breadcrumb = breadcrumbJsonLd([
    { name: "Inicio", path: "/" },
    { name: "Juego", path: "/juego" },
  ]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14">
      <JsonLd data={[juegoJsonLd, breadcrumb]} />

      <header className="mb-10">
        <p className="text-sm font-medium text-amber-800 mb-3">Juego</p>
        <h1 className="text-4xl sm:text-5xl font-serif font-semibold text-zinc-900 tracking-tight mb-4 text-balance">
          {TITULO_JUEGO}
        </h1>
        <p className="text-zinc-600 leading-relaxed max-w-2xl">
          Una niebla cubre el valle y todos repiten «siempre fue así». Recórrelo con Marx, Durkheim y Weber:
          cada uno ve algo distinto en la misma persona, y ninguno tiene toda la razón.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
          {enPrueba ? (
            <JuegoMarco src={`/api/recursos/${guardada.slug}/html`} titulo={guardada.titulo} etiqueta="Jugar completo (prueba)" />
          ) : tieneCompleta ? (
            <JuegoMarco src={`/api/recursos/${completa.slug}/html`} titulo={completa.titulo} etiqueta="Jugar completo" />
          ) : (
            <JuegoMarco src={RUTA_JUEGO_GRATIS} titulo={TITULO_JUEGO} etiqueta="Jugar gratis" ofreceCompleta={!!completa} />
          )}
          {completa && !tieneCompleta && (
            <a
              href="#completa"
              className="inline-flex items-center justify-center px-6 py-4 rounded-xl border border-zinc-300 hover:border-zinc-400 bg-white font-semibold text-zinc-900 transition-colors"
            >
              Comprar la edición completa
            </a>
          )}
        </div>
        {enPrueba && (
          <p className="mt-4 max-w-2xl rounded-sm border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            Solo usted ve este botón, porque inició sesión como administrador. La edición completa no está en venta:
            los demás ven «Jugar gratis».
          </p>
        )}
        <p className="text-sm text-zinc-500 mt-4">
          Sin registro ni instalación. Funciona en computadora y teléfono, y tu partida se guarda en este navegador.
        </p>
      </header>

      <Image
        src={IMAGEN.url}
        alt="Los tres pensadores en El Valle, junto al Observatorio"
        width={1200}
        height={630}
        priority
        className="w-full h-auto rounded-xl border border-zinc-200 shadow-md"
      />

      <section className="mt-14">
        <h2 className="text-2xl font-semibold text-zinc-900 mb-6">Tres preguntas para mirar lo mismo</h2>
        <ul className="grid gap-8 md:grid-cols-3">
          {LENTES.map((l) => (
            <li key={l.quien} className="border-t border-zinc-300 pt-4">
              <h3 className="font-semibold text-zinc-900">{l.quien}</h3>
              <p className="mt-1 text-zinc-600 leading-relaxed text-pretty">{l.pregunta}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-14 grid gap-6 md:grid-cols-2">
        <Image src="/juego/fabrica.jpg" alt="La Fábrica: una sala con cajas que cierran el paso" width={1200} height={630} className="w-full h-auto rounded-xl border border-zinc-200" />
        <Image src="/juego/atlas.jpg" alt="El Atlas del valle, con dieciséis lugares" width={1200} height={630} className="w-full h-auto rounded-xl border border-zinc-200" />
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-semibold text-zinc-900 mb-6">Qué trae cada edición</h2>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="border-t border-zinc-300 pt-4">
            <h3 className="font-semibold text-zinc-900">Gratuita</h3>
            <p className="mt-1 text-zinc-600 leading-relaxed">
              El primer mundo completo: El Valle, La Encuesta y La Fábrica. Son 3 lugares, 8 fichas de conceptos y 13
              casos de repaso.
            </p>
          </div>
          <div className="border-t border-zinc-300 pt-4">
            <h3 className="font-semibold text-zinc-900">Completa</h3>
            <p className="mt-1 text-zinc-600 leading-relaxed">
              Los cinco mundos: 16 lugares, 49 fichas y 54 casos. Suma cultura, escuela, género, desviación, medios,
              desigualdad, migración, globalización y movimientos sociales. Tu avance de la gratuita continúa aquí.
            </p>
            {completa?.precioCentavos ? (
              <div className="mt-3">
                <PrecioConConversion centavosUSD={completa.precioCentavos} tamano="sm" />
              </div>
            ) : (
              <p className="mt-3 text-sm font-medium text-zinc-500">Todavía no está a la venta.</p>
            )}
          </div>
        </div>
      </section>

      {completa && !tieneCompleta && (
        <section id="completa" className="mt-10 max-w-2xl mx-auto scroll-mt-20">
          <MuroRecurso recursoId={completa.id} titulo={completa.titulo} precioCentavos={completa.precioCentavos!} />
        </section>
      )}

      <section className="mt-14 border-t border-zinc-200 pt-6 text-sm text-zinc-500 leading-relaxed max-w-2xl space-y-2">
        <p>
          La historia, los lugares y los datos son ficticios. Los diálogos de Marx, Durkheim y Weber resumen sus ideas
          y no son citas. Cada ficha incluye un límite o una crítica.
        </p>
        <p>
          Es la primera versión. Si algo te confunde o encuentras un error, escríbeme: mi correo está al pie de la
          página. También puedes ver los demás <Link href="/recursos" className="underline underline-offset-2 hover:text-zinc-900">recursos</Link>.
        </p>
      </section>

      <div className="mt-8">
        <BotonesCompartir titulo={TITULO_JUEGO} path="/juego" />
      </div>
    </div>
  );
}
