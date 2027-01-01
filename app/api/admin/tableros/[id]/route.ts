import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const BUCKET_DATOS = "datos";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  if (!(await isAdminAuthorized())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => null) as {
    titulo?: string; descripcion?: string; categoria?: string;
    publicado?: boolean; orden?: number;
    esPremium?: boolean; precioCentavos?: number | null; resumenPublico?: string | null;
  } | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  // Se valida cómo quedaría el tablero, no solo lo que llega: un tablero de pago siempre tiene precio.
  const precioCentavos = typeof body.precioCentavos === "number" && body.precioCentavos >= 100 ? Math.round(body.precioCentavos) : null;
  if (body.esPremium !== undefined || body.precioCentavos !== undefined) {
    const actual = await prisma.tablero.findUnique({ where: { id }, select: { esPremium: true, precioCentavos: true } });
    if (!actual) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    const precioFinal = body.precioCentavos === undefined ? actual.precioCentavos : precioCentavos;
    if ((body.esPremium ?? actual.esPremium) && (precioFinal ?? 0) < 100) {
      return NextResponse.json({ error: "El precio mínimo es $1.00 USD para tableros premium." }, { status: 400 });
    }
  }

  const tablero = await prisma.tablero.update({
    where: { id },
    data: {
      ...(body.titulo !== undefined && { titulo: body.titulo }),
      ...(body.descripcion !== undefined && { descripcion: body.descripcion }),
      ...(body.categoria !== undefined && { categoria: body.categoria }),
      ...(body.publicado !== undefined && { publicado: body.publicado }),
      ...(body.orden !== undefined && { orden: body.orden }),
      ...(body.esPremium !== undefined && { esPremium: body.esPremium }),
      ...(body.precioCentavos !== undefined && { precioCentavos }),
      ...(body.resumenPublico !== undefined && {
        resumenPublico: typeof body.resumenPublico === "string" && body.resumenPublico.trim()
          ? body.resumenPublico.trim().slice(0, 2000)
          : null,
      }),
    },
  });
  return NextResponse.json(tablero);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!(await isAdminAuthorized())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { id } = await params;

  const tablero = await prisma.tablero.findUnique({ where: { id }, select: { archivoUrl: true } });
  if (tablero) {
    // Eliminar archivo de Storage
    const sb = getSupabaseAdmin();
    const base = sb.storage.from(BUCKET_DATOS).getPublicUrl("").data.publicUrl;
    const ruta = tablero.archivoUrl.replace(base, "").replace(/^\//, "");
    if (ruta) await sb.storage.from(BUCKET_DATOS).remove([ruta]).catch(() => {});
  }

  await prisma.tablero.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
