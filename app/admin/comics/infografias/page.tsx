import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import InfografiasPanel from "@/components/InfografiasPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Infografías | Admin", robots: { index: false, follow: false } };

export default async function AdminInfografiasPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const infografias = await prisma.comic.findMany({
    where: { tipo: "infografia" },
    orderBy: { numero: "asc" },
    select: { id: true, numero: true, titulo: true, descripcion: true, slug: true, tema: true, publicado: true, publicarAt: true, paginas: { select: { orden: true } } },
  });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="mb-6 flex items-center gap-1 text-sm text-zinc-500">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <Link href="/admin/comics" className="hover:text-zinc-700">Cómics</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Infografías</span>
      </nav>
      <h1 className="mb-2 text-3xl font-serif font-semibold text-zinc-900">Infografías</h1>
      <p className="mb-8 max-w-2xl text-sm text-zinc-600">
        Se muestran en la sección Cómics, ordenadas por tema, desde que tienen su imagen. Si quiere que una aparezca otro día,
        póngale fecha en «Editar».
      </p>
      <InfografiasPanel
        ahora={Date.now()}
        infografias={infografias.map(({ paginas, publicarAt, ...i }) => ({ ...i, conImagen: paginas.some((p) => p.orden === 1), conBoletin: paginas.some((p) => p.orden === 2), publicarAt: publicarAt?.toISOString() ?? null }))}
      />
    </div>
  );
}
