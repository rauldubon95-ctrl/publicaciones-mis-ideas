import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { listarOpcionesSerie } from "@/lib/seriesAdmin";
import PublicacionForm from "@/components/PublicacionForm";
import Link from "next/link";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Editar publicación | Admin" };

interface Props { params: Promise<{ id: string }> }

export default async function EditarPage({ params }: Props) {
  // El proxy solo comprueba la firma de la cookie; aquí se confirma además que
  // la sesión no esté revocada antes de leer la base de datos.
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const { id } = await params;
  const [publicacion, categorias, series, ultimoAviso] = await Promise.all([
    prisma.publicacion.findUnique({
      where: { id },
      include: { etiquetas: { include: { etiqueta: true } } },
    }),
    prisma.categoria.findMany({ orderBy: { nombre: "asc" } }),
    listarOpcionesSerie().catch(() => []),
    prisma.emailEnvio.findFirst({
      where: { publicacionId: id },
      orderBy: { creadoAt: "desc" },
      select: { creadoAt: true, totalEnviados: true, totalFallidos: true, origen: true },
    }),
  ]);

  if (!publicacion) notFound();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <nav className="text-sm text-gray-400 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-gray-600">Admin</Link>
        <span>/</span>
        <span className="text-gray-600">Editar</span>
      </nav>
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Editar publicación</h1>
      <PublicacionForm
        categorias={categorias}
        publicacion={publicacion}
        series={series}
        ultimoAviso={ultimoAviso}
      />
    </div>
  );
}
