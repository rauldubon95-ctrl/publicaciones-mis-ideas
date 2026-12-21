import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { notificarNuevaSerie } from "@/lib/notificaciones";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Un aviso a la lista puede tardar unos segundos (envío en lotes).
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

// POST { forzar?: boolean } — avisa a los suscriptores de una SERIE nueva (un solo
// correo por persona). Sin `forzar`, una serie se avisa una sola vez; con `forzar`
// (botón «Reenviar aviso») se vuelve a mandar a propósito.
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const { id } = await params;
  // CUID, no UUID (CLAUDE.md, regla 11). Se admite «_» porque las 6 series sembradas en la
  // migración de series editables tienen ids como «seed_la-ideologia-en-disputa».
  if (!/^[a-z0-9_-]{1,50}$/i.test(id)) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { forzar?: unknown } | null;
  const forzar = body?.forzar === true;

  try {
    const r = await notificarNuevaSerie(id, { forzar, origen: "manual" });

    if (r.estado === "no_encontrada") {
      return NextResponse.json({ error: "La serie no existe." }, { status: 404 });
    }
    if (r.estado === "no_publicada") {
      return NextResponse.json(
        { error: "La serie está oculta o todavía no tiene textos publicados: no hay nada que avisar." },
        { status: 409 }
      );
    }
    return NextResponse.json({
      ok: true,
      estado: r.estado,
      enviados: r.enviados,
      fallidos: r.fallidos,
      total: r.total,
    });
  } catch (err) {
    console.error("[api/admin/series/[id]/avisar]", err);
    return NextResponse.json({ error: "No se pudo enviar el aviso." }, { status: 500 });
  }
}
