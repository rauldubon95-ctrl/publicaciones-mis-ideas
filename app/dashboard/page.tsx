import { prisma } from "@/lib/prisma";
import Link from "next/link";
import type { Metadata } from "next";
import AvisoEnlaceInvalido from "@/components/AvisoEnlaceInvalido";

import { canonicalUrl } from "@/lib/seo";
import { unstable_cache } from "next/cache";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Dashboard",
  description: "Tableros y visualizaciones interactivas de Raúl Dubón.",
  alternates: { canonical: canonicalUrl("/dashboard") },
  robots: { index: false, follow: true },
};

const getTableros = unstable_cache(
  async () =>
    prisma.tablero.findMany({
      where: { publicado: true },
      orderBy: [{ orden: "asc" }, { creadoAt: "desc" }],
      select: { id: true, titulo: true, slug: true, descripcion: true, categoria: true, archivoNombre: true, creadoAt: true },
    }),
  ["tableros-publicados"],
  { revalidate: 300, tags: ["tableros"] }
);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ acceso?: string }> }) {
  const [tableros, { acceso }] = await Promise.all([getTableros(), searchParams]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <nav className="text-sm text-zinc-600 mb-8 flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-zinc-600 transition-colors">Inicio</Link>
        <span>/</span>
        <span className="text-zinc-600">Dashboard</span>
      </nav>

      <header className="mb-10">
        <h1 className="text-3xl font-serif font-semibold text-zinc-900 mb-2">Dashboard de datos</h1>
        <p className="text-zinc-500 text-sm leading-relaxed">
          Plantillas y conjuntos de datos para consulta y descarga. Los archivos son de solo lectura — descárgalos si quieres trabajar con ellos.
        </p>
      </header>

      <AvisoEnlaceInvalido acceso={acceso} />

      {tableros.length === 0 ? (
        <div className="text-center py-20 text-zinc-500">
          <p className="text-lg">Próximamente</p>
          <p className="text-sm mt-1">Aún no hay tableros publicados.</p>
        </div>
      ) : (
        /* grid-cols-1 = minmax(0, 1fr): sin él, la columna crece hasta el nombre de archivo más largo. */
        <div className="grid grid-cols-1 gap-4">
          {tableros.map((t) => (
            <Link
              key={t.id}
              href={`/dashboard/${t.slug}`}
              className="group block border border-zinc-200 bg-white rounded-xl p-5 hover:border-brand-300 hover:shadow-xs transition-all"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  {t.categoria && (
                    <span className="inline-block text-xs text-brand-600 bg-brand-50 px-2 py-0.5 rounded-sm mb-2">
                      {t.categoria}
                    </span>
                  )}
                  <h2 className="text-base font-semibold text-zinc-900 group-hover:text-brand-700 transition-colors wrap-anywhere">
                    {t.titulo}
                  </h2>
                  {t.descripcion && (
                    <p className="text-sm text-zinc-500 mt-1 line-clamp-2">{t.descripcion}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3">
                    <span className="flex items-center gap-1 min-w-0 text-xs text-zinc-500">
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span className="min-w-0 wrap-anywhere">{t.archivoNombre}</span>
                    </span>
                    <time className="text-xs text-zinc-500">
                      {new Date(t.creadoAt).toLocaleDateString("es", { year: "numeric", month: "long" })}
                    </time>
                  </div>
                </div>
                <svg className="w-4 h-4 text-zinc-500 group-hover:text-brand-500 transition-colors mt-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
