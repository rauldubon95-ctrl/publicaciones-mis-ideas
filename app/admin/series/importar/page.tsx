import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { listarSeriesAdmin } from "@/lib/seriesAdmin";
import ImportadorSerie from "@/components/ImportadorSerie";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Importar serie desde Word | Admin", robots: { index: false, follow: false } };

export default async function ImportarSeriePage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const [series, categorias] = await Promise.all([
    listarSeriesAdmin(),
    prisma.categoria.findMany({ orderBy: { nombre: "asc" }, select: { id: true, nombre: true } }),
  ]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="text-sm text-zinc-500 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <Link href="/admin/series" className="hover:text-zinc-700">Series</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Importar desde Word</span>
      </nav>
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Importar una serie desde Word</h1>
      <p className="text-sm text-zinc-600 mb-8 max-w-2xl">
        Sube de una vez todos los capítulos de un libro. Se convierten con sus notas al pie, los revisas aquí y se crean
        como <strong>borradores</strong>. Publicar y avisar a los suscriptores son pasos aparte, en{" "}
        <Link href="/admin/series" className="underline underline-offset-2">Series</Link>, para que se mande un solo
        correo por la serie y no uno por capítulo.
      </p>
      <ImportadorSerie
        series={series.map((s) => ({ id: s.id, titulo: s.titulo, capitulos: s.capitulos.length }))}
        categorias={categorias}
      />
    </div>
  );
}
