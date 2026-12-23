import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { eliminarImagen } from "@/lib/supabase-admin";
import { BOLETIN } from "@/lib/infografias";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;
  const paginas = await prisma.paginaComic.findMany({
    where: { comicId: id },
    orderBy: { orden: "asc" },
  });
  return NextResponse.json(paginas);
}

// Recibe la URL pública ya subida directamente a Supabase desde el navegador
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const { imageUrl, caption, reemplazar } = (body ?? {}) as { imageUrl?: string; caption?: string; reemplazar?: boolean };

  const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
    : null;
  const urlValida = supabaseHost
    ? imageUrl?.startsWith(`https://${supabaseHost}/storage/v1/object/public/comics/`)
    : imageUrl?.startsWith("https://");
  if (!imageUrl || typeof imageUrl !== "string" || !urlValida) {
    return NextResponse.json({ error: "URL de imagen inválida" }, { status: 400 });
  }

  // El boletín de una infografía va aparte de su imagen principal: subir uno no toca al otro.
  const boletin = caption === BOLETIN;
  const reemplaza = reemplazar === true || boletin;
  const paginas = await prisma.paginaComic.findMany({ where: { comicId: id }, orderBy: { orden: "asc" } });
  const anteriores = paginas.filter((p) => (p.caption === BOLETIN) === boletin);

  const pagina = await prisma.paginaComic.create({
    data: {
      comicId: id,
      imageUrl,
      orden: boletin ? 2 : reemplaza ? 1 : (anteriores.at(-1)?.orden ?? 0) + 1,
      caption: caption?.trim().slice(0, 300) ?? null,
    },
  });
  // La imagen anterior se quita cuando la nueva ya está guardada.
  if (reemplaza && anteriores.length > 0) {
    await prisma.paginaComic.deleteMany({ where: { id: { in: anteriores.map((p) => p.id) } } });
    await Promise.allSettled(anteriores.map((p) => eliminarImagen(p.imageUrl)));
  }
  revalidateTag("comics", { expire: 0 });
  return NextResponse.json(pagina, { status: 201 });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  const { paginaId } = await req.json().catch(() => ({})) as { paginaId?: string };
  if (!paginaId) return NextResponse.json({ error: "Se requiere paginaId" }, { status: 400 });

  const pagina = await prisma.paginaComic.findFirst({
    where: { id: paginaId, comicId: id },
  });
  if (!pagina) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  await eliminarImagen(pagina.imageUrl).catch(() => {});
  await prisma.paginaComic.delete({ where: { id: paginaId } });

  // El boletín conserva su lugar: si pasara a ser la primera, ocuparía el de la imagen principal.
  const restantes = (await prisma.paginaComic.findMany({ where: { comicId: id }, orderBy: { orden: "asc" } }))
    .filter((p) => p.caption !== BOLETIN);
  await Promise.all(
    restantes.map((p, i) =>
      prisma.paginaComic.update({ where: { id: p.id }, data: { orden: i + 1 } })
    )
  );

  revalidateTag("comics", { expire: 0 });
  return NextResponse.json({ ok: true });
}
