import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { articulosSinSerie, listarSeriesAdmin } from "@/lib/seriesAdmin";
import SeriesAdminPanel from "@/components/SeriesAdminPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Series | Admin", robots: { index: false, follow: false } };

export default async function SeriesAdminPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const [series, sinSerie] = await Promise.all([listarSeriesAdmin(), articulosSinSerie()]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="text-sm text-zinc-500 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Series</span>
      </nav>
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Series</h1>
      <p className="text-sm text-zinc-600 mb-8 max-w-2xl">
        Una serie es una lista ordenada de textos que se leen en secuencia. Un texto pertenece a una sola
        serie o a ninguna, y nada se asigna solo: tú decides cuál es independiente y cuál se suma.
        También puedes hacerlo al escribir o editar un texto.
      </p>
      <p className="mb-8">
        <Link href="/admin/series/importar" className="inline-flex items-center rounded-sm border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
          Importar una serie desde Word →
        </Link>
      </p>
      <SeriesAdminPanel inicial={{ series, sinSerie }} />
    </div>
  );
}
