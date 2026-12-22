import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { SLUG_JUEGO_COMPLETO } from "@/lib/juego";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const { titulo, descripcion, contenido, publicado, esPremium, precioCentavos, resumenPublico } =
    (body ?? {}) as Record<string, unknown>;

  if (
    typeof titulo !== "string" || !titulo.trim() ||
    typeof descripcion !== "string" || !descripcion.trim() ||
    typeof contenido !== "string" || !contenido.trim() || contenido.length > 8_000_000
  ) {
    return NextResponse.json({ error: "Campos inválidos" }, { status: 400 });
  }

  const premium = !!esPremium;
  const precio = typeof precioCentavos === "number" && precioCentavos >= 100 ? Math.round(precioCentavos) : null;
  if (premium && precio == null) {
    return NextResponse.json({ error: "El precio mínimo es $1.00 USD para recursos premium." }, { status: 400 });
  }
  const resumen = typeof resumenPublico === "string" && resumenPublico.trim()
    ? resumenPublico.trim().slice(0, 2000)
    : null;

  // La edición completa del juego nunca queda gratis por un descuido.
  if (!premium && (await prisma.recursoHtml.count({ where: { id, slug: SLUG_JUEGO_COMPLETO } })) > 0) {
    return NextResponse.json({ error: "La edición completa del juego no puede quedar gratis. Déjela como «Recurso de pago»." }, { status: 400 });
  }

  const recurso = await prisma.recursoHtml.update({
    where: { id },
    data: {
      titulo,
      descripcion,
      contenido,
      publicado: !!publicado,
      esPremium: premium,
      precioCentavos: premium ? precio : null,
      resumenPublico: resumen,
    },
  });
  revalidateTag("recursos", { expire: 0 });
  return NextResponse.json(recurso);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;
  await prisma.recursoHtml.delete({ where: { id } });
  revalidateTag("recursos", { expire: 0 });
  return NextResponse.json({ ok: true });
}
