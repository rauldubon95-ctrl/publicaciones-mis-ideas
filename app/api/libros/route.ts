import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { urlPortada } from "@/lib/portada";
import { DESCARGAS_PUBLICAS } from "@/lib/descargas";

export const dynamic = "force-dynamic";

export async function GET() {
  const libros = await prisma.libro.findMany({
    where: { publicado: true },
    orderBy: { creadoAt: "desc" },
    select: {
      id: true, titulo: true, slug: true, descripcion: true,
      paginas: true, precioCentavos: true, imagenPortada: true,
      creadoAt: true, _count: { select: { descargas: { where: DESCARGAS_PUBLICAS } } },
    },
  });
  return NextResponse.json(libros.map((l) => ({ ...l, imagenPortada: urlPortada(l.imagenPortada) })));
}
