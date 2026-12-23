import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatFecha } from "@/lib/utils";
import type { Metadata } from "next";
import { canonicalUrl } from "@/lib/seo";
import { unstable_cache } from "next/cache";
import { TEMAS } from "@/lib/infografias";
import TarjetaInfografia from "@/components/TarjetaInfografia";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Cómics e infografías",
  description: "Infografías, cómics y presentaciones de sociología, política, método y estadística, de acceso abierto, por Raúl Dubón.",
  alternates: { canonical: canonicalUrl("/comics") },
};

const getComics = unstable_cache(
  async () =>
    prisma.comic.findMany({
      // Incluye las programadas: la fecha se compara al mostrar, para que salgan puntuales aunque esto esté en memoria.
      where: { publicado: true, paginas: { some: { orden: 1 } } },
      // Primero las de fecha más reciente (suelen hablar de algo que acaba de pasar); después, por su número.
      orderBy: [{ publicarAt: { sort: "desc", nulls: "last" } }, { numero: "asc" }, { creadoAt: "desc" }],
      select: {
        id: true, slug: true, titulo: true, descripcion: true, creadoAt: true, tipo: true, tema: true, publicarAt: true,
        _count: { select: { paginas: true } },
        paginas: { take: 1, orderBy: { orden: "asc" }, select: { imageUrl: true, caption: true } },
      },
    }),
  ["comics-publicados-v4"],
  { revalidate: 300, tags: ["comics"] }
);

function esPdf(url: string, caption: string | null): boolean {
  const limpio = url.split("?")[0].split("#")[0].toLowerCase();
  return limpio.endsWith(".pdf") || caption === "__pdf__";
}

/** Cuántas infografías de cada tema se ven antes de «Ver las…». */
const POR_TEMA = 4;

export default async function ComicsPage({ searchParams }: { searchParams: Promise<{ tema?: string | string[] }> }) {
  const { tema } = await searchParams;
  const ahora = new Date();
  const todos = (await getComics()).filter((c) => !c.publicarAt || new Date(c.publicarAt) <= ahora);
  const comics = todos.filter((c) => c.tipo !== "infografia");
  const infografias = todos.filter((c) => c.tipo === "infografia");
  const temas = TEMAS.map((t) => ({ ...t, infografias: infografias.filter((i) => i.tema === t.nombre) })).filter((t) => t.infografias.length > 0);
  const elegido = temas.find((t) => t.slug === tema);
  const filtros = [{ nombre: "Todos los temas", slug: "todas", punto: "" }, ...temas];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
      <header className="mb-12 lg:mb-14">
        <p className="text-sm font-medium text-amber-800 mb-3">
          Divulgación visual
        </p>
        <h1 className="text-4xl sm:text-5xl font-serif font-semibold text-zinc-900 tracking-tight mb-4">
          {infografias.length > 0 ? "Cómics e infografías" : "Cómics y materiales visuales"}
        </h1>
        <p className="text-zinc-500 text-sm sm:text-base max-w-xl">
          {infografias.length > 0
            ? "Infografías, cómics y presentaciones para entender conceptos, datos y problemas sociales. Todo es de acceso abierto."
            : "Cómics, presentaciones y materiales educativos para explicar conceptos, problemas sociales e ideas complejas de forma accesible."}
        </p>
      </header>

      {infografias.length > 0 && (
        <section id="infografias" aria-labelledby="h-infografias" className="mb-16 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="h-infografias" className="text-2xl font-serif font-semibold text-zinc-900">Infografías</h2>
            {comics.length > 0 && (
              <a href="#comics" className="text-sm text-brand-700 underline underline-offset-4">Ir a los cómics</a>
            )}
          </div>

          {temas.length > 1 && (
            <nav aria-label="Temas de las infografías" className="mb-6 flex flex-wrap gap-2">
              {filtros.map((f) => {
                const activo = f.slug === (elegido?.slug ?? "todas");
                return (
                  <Link
                    key={f.slug}
                    href={f.slug === "todas" ? "/comics#infografias" : `/comics?tema=${f.slug}#infografias`}
                    aria-current={activo ? "true" : undefined}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
                      activo ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                    }`}
                  >
                    {f.punto && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${f.punto}`} />}
                    {f.nombre}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="space-y-12">
            {(elegido ? [elegido] : temas).map((t, grupo) => {
              const visibles = elegido ? t.infografias : t.infografias.slice(0, POR_TEMA);
              return (
                <section key={t.slug} aria-labelledby={`h-${t.slug}`}>
                  <h3 id={`h-${t.slug}`} className="flex items-center gap-2.5 font-serif text-xl font-semibold text-zinc-900">
                    <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${t.punto}`} />
                    {t.nombre}
                  </h3>
                  <p className="mb-4 mt-1 text-sm text-zinc-600">{t.resumen}</p>
                  <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-6">
                    {visibles.map((c, i) => (
                      <li key={c.id}>
                        <TarjetaInfografia titulo="h4" infografia={c} prioritaria={grupo === 0 && i === 0} diferida={grupo > 0 || i >= POR_TEMA} />
                      </li>
                    ))}
                  </ul>
                  {visibles.length < t.infografias.length && (
                    <p className="mt-4">
                      <Link href={`/comics?tema=${t.slug}#infografias`} className="inline-flex min-h-10 items-center text-sm text-brand-700 underline underline-offset-4">
                        Ver las {t.infografias.length} de tema {t.nombre.toLowerCase()}
                      </Link>
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}

      {infografias.length > 0 && comics.length > 0 && (
        <h2 id="comics" className="mb-6 scroll-mt-24 text-2xl font-serif font-semibold text-zinc-900">Cómics y presentaciones</h2>
      )}

      {comics.length === 0 && infografias.length > 0 ? null : comics.length === 0 ? (
        <div className="text-center py-20 text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
          <p className="text-sm">No hay materiales publicados aún.</p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {comics.map((c, i) => {
            const primera = c.paginas[0];
            const pdf = primera ? esPdf(primera.imageUrl, primera.caption) : false;
            const tienePortadaImg = primera && !pdf;

            return (
              <Link
                key={c.id}
                href={`/comics/${c.slug}`}
                className="group flex flex-col bg-white rounded-xl border border-zinc-200 overflow-hidden hover:border-zinc-300 hover:shadow-md hover:shadow-zinc-200/40 transition-all"
              >
                {/* Portada */}
                <div className="aspect-[4/3] bg-zinc-100 overflow-hidden relative">
                  {tienePortadaImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={primera.imageUrl}
                      alt={c.titulo}
                      // La 1.ª portada suele ser el elemento más grande al abrir
                      // la página (LCP): prioridad alta. Desde la 4.ª (debajo
                      // del pliegue) se cargan al acercarse con el scroll.
                      fetchPriority={i === 0 && infografias.length === 0 ? "high" : undefined}
                      loading={i >= 3 || infografias.length > 0 ? "lazy" : undefined}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    // Placeholder editorial para PDFs sin portada generada aún
                    <div className="w-full h-full bg-linear-to-br from-stone-100 via-amber-50 to-rose-50 flex flex-col items-center justify-center p-8 text-center">
                      <div className="w-14 h-14 rounded-full bg-white/60 border border-amber-200/60 flex items-center justify-center mb-3 text-amber-800">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-amber-800/80">Documento</p>
                    </div>
                  )}
                  {pdf && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-white/95 text-zinc-800 text-[10px] font-semibold uppercase tracking-widest px-2 py-1 rounded shadow-sm">
                      PDF
                    </span>
                  )}
                </div>

                <div className="p-5 flex flex-col gap-2 flex-1">
                  <h2 className="font-serif font-semibold text-zinc-900 group-hover:text-amber-700 transition-colors text-lg leading-snug">
                    {c.titulo}
                  </h2>
                  <p className="text-zinc-500 text-sm leading-relaxed line-clamp-2">
                    {c.descripcion}
                  </p>
                  <div className="flex items-center justify-between mt-auto pt-3 border-t border-zinc-100 text-xs text-zinc-500">
                    <time>{formatFecha(c.creadoAt)}</time>
                    {!pdf && <span>{c._count.paginas} {c._count.paginas === 1 ? "página" : "páginas"}</span>}
                    {pdf && (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        Leer <span aria-hidden>→</span>
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
