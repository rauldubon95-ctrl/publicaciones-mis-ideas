import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { eliminarImagen } from "@/lib/supabase-admin";
import { esTema, leerFecha } from "@/lib/infografias";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;
  const comic = await prisma.comic.findUnique({ where: { id } });
  return comic ? NextResponse.json(comic) : NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const { titulo, descripcion, publicado, tema, publicarAt, contenido, textoAlternativo } = (body ?? {}) as Record<string, unknown>;

  if (
    typeof titulo !== "string" || !titulo.trim() ||
    typeof descripcion !== "string" || !descripcion.trim()
  ) {
    return NextResponse.json({ error: "Campos inválidos" }, { status: 400 });
  }
  // Datos de las infografías: lo que no llega, no se toca. `publicarAt: null` quita la fecha.
  const fecha = leerFecha(publicarAt);
  if (
    (tema !== undefined && !esTema(tema)) || (publicarAt != null && !fecha) ||
    [contenido, textoAlternativo].some((t) => t !== undefined && (typeof t !== "string" || t.length > 20_000))
  ) {
    return NextResponse.json({ error: "Revise el tema, la fecha y los textos" }, { status: 400 });
  }

  const comic = await prisma.comic.update({
    where: { id },
    data: {
      titulo, descripcion, publicado: !!publicado,
      tema: tema as string | undefined,
      publicarAt: publicarAt === null ? null : fecha ?? undefined,
      contenido: contenido as string | undefined,
      textoAlternativo: textoAlternativo as string | undefined,
    },
  });
  revalidateTag("comics", { expire: 0 });
  return NextResponse.json(comic);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  // Eliminar imágenes de Storage antes de borrar el registro
  const paginas = await prisma.paginaComic.findMany({ where: { comicId: id } });
  await Promise.allSettled(paginas.map((p) => eliminarImagen(p.imageUrl)));

  await prisma.comic.delete({ where: { id } });
  revalidateTag("comics", { expire: 0 });
  return NextResponse.json({ ok: true });
}
