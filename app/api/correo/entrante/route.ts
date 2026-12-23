// app/api/correo/entrante/route.ts
// Resend avisa aquí cuando entra un correo, y el sitio se lo hace saber a quien administra.
//
// · Solo se atiende lo que trae la firma de Resend (RESEND_WEBHOOK_SECRET).
// · El aviso lleva remitente y asunto; el mensaje se lee en Resend. Aquí no se guarda nada de
//   la persona, solo el identificador del evento, para no avisar dos veces.
// · Hay un tope diario: el cupo de correos es el mismo que usan los enlaces de compra.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { correoDeVariable } from "@/lib/configEstado";
import { CORREO_CONTACTO } from "@/lib/contacto";
import { checkRateLimitDb } from "@/lib/security";
import { enviarAvisoMensajeNuevo, esCorreoDelSitio, verificarAvisoResend } from "@/lib/resend";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const AVISOS_POR_DIA = 20;

export async function POST(req: NextRequest) {
  const secreto = process.env.RESEND_WEBHOOK_SECRET;
  if (!secreto) return NextResponse.json({ error: "No configurado" }, { status: 503 });

  const id = req.headers.get("svix-id") ?? "";
  // La firma cubre el texto exacto: se lee sin convertir.
  const cuerpo = await req.text();
  let evento: ReturnType<typeof verificarAvisoResend>;
  try {
    const firma = { id, timestamp: req.headers.get("svix-timestamp") ?? "", signature: req.headers.get("svix-signature") ?? "" };
    evento = verificarAvisoResend(cuerpo, firma, secreto);
  } catch {
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }

  // La cuenta de Resend recibe correo de más de una dirección: aquí solo interesa la de contacto.
  if (evento.type !== "email.received") return NextResponse.json({ ok: true, omitido: true });
  const { from, to, cc, received_for, subject, attachments } = evento.data;
  const paraContacto = [to, cc, received_for].flat().some((d) => d?.toLowerCase().includes(CORREO_CONTACTO));
  if (!paraContacto || esCorreoDelSitio(from) || !correoDeVariable("ADMIN_EMAIL")) {
    return NextResponse.json({ ok: true, omitido: true });
  }

  try {
    const eventId = `resend:${id}`;
    if (await prisma.webhookEventoProcesado.findUnique({ where: { eventId }, select: { eventId: true } })) {
      return NextResponse.json({ ok: true, duplicado: true });
    }

    const limite = await checkRateLimitDb("contacto", "aviso-mensaje", { maxIntentos: AVISOS_POR_DIA, ventanaMs: 24 * 60 * 60 * 1000 });
    if (!limite.permitido) return NextResponse.json({ ok: true, omitido: true });

    const enviado = await enviarAvisoMensajeNuevo(from, subject ?? "", attachments?.length ?? 0, limite.contador === AVISOS_POR_DIA);
    if (!enviado) throw new Error("Resend no aceptó el aviso");

    await prisma.webhookEventoProcesado.createMany({
      data: [{ eventId, proveedor: "resend", tipoEvento: evento.type }],
      skipDuplicates: true,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    // Con un 500, Resend lo intenta otra vez más tarde.
    console.error("[correo-entrante] no se pudo avisar", err instanceof Error ? err.message : "error");
    return NextResponse.json({ error: "No se pudo avisar. Reintentar." }, { status: 500 });
  }
}
