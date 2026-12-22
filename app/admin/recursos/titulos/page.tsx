import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import TitulosRecursosForm from "@/components/TitulosRecursosForm";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { proponerTextos } from "@/lib/propuestaRecursos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Títulos de Recursos | Admin" };

export default async function TitulosRecursosPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const recursos = await prisma.recursoHtml.findMany({
    orderBy: { creadoAt: "desc" },
    select: { id: true, slug: true, titulo: true, descripcion: true, publicado: true },
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="flex items-start justify-between gap-4 mb-8 border-b border-zinc-200 pb-8">
        <div>
          <h1 className="text-3xl font-serif font-semibold text-zinc-900">Títulos de Recursos</h1>
          <p className="text-zinc-600 text-sm mt-2 max-w-xl leading-relaxed">
            Cada recurso trae escrita una propuesta. Corríjala o déjelo como está, y guarde todo junto al final.
            Las direcciones (/recursos/…) no cambian.
          </p>
        </div>
        <Link href="/admin/recursos" className="btn-secondary shrink-0">← Recursos</Link>
      </div>

      {recursos.length === 0 ? (
        <p className="text-sm text-zinc-500">No hay recursos aún.</p>
      ) : (
        <TitulosRecursosForm recursos={recursos.map((r) => ({ ...r, propuesta: proponerTextos(r) }))} />
      )}
    </div>
  );
}
