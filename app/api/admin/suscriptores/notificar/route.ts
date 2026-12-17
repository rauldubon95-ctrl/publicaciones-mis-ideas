import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { notificarNuevaPublicacion } from "@/lib/notificaciones";

// Un aviso a la lista puede tardar unos segundos (envío en lotes).
export const maxDuration = 60;

// Botón «Enviar correo» del editor: REENVÍA a propósito (forzar), aunque ya se haya
// avisado de este texto. El aviso automático al publicar vive en lib/notificaciones.ts.
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  let body: { publicacionId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Formato inválido." }, { status: 400 });
  }

  if (!body.publicacionId || typeof body.publicacionId !== "string") {
    return NextResponse.json({ error: "publicacionId requerido." }, { status: 400 });
  }

  const r = await notificarNuevaPublicacion(body.publicacionId, { forzar: true, origen: "manual" });

  if (r.estado === "no_encontrada" || r.estado === "no_publicada") {
    return NextResponse.json(
      { error: "Publicación no encontrada o no está publicada." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, enviados: r.enviados, fallidos: r.fallidos, total: r.total });
}
