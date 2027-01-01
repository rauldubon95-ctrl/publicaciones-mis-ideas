import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimitDb, registrarEvento, getIp } from "@/lib/security";
import { enviarConfirmacion } from "@/lib/resend";
import { TOPE_DIARIO_RESEND } from "@/lib/notificaciones";

// Cada alta envía un correo a la dirección que alguien escribió, sea suya o no.
const DIA_MS = 24 * 60 * 60 * 1000;
const CONFIRMACIONES_POR_CORREO = 3;
// La mitad del cupo diario de Resend: la otra queda para los enlaces de compra.
const CONFIRMACIONES_POR_DIA = TOPE_DIARIO_RESEND / 2;

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  const ip = getIp(req);

  const rl = await checkRateLimitDb(ip, "/api/subscribe", {
    maxIntentos: 3,
    ventanaMs: 30 * 60 * 1000,
    bloqueoMs: 60 * 60 * 1000,
    failBehavior: "close",
  });

  if (!rl.permitido) {
    await registrarEvento("RATE_LIMIT", ip, "/api/subscribe");
    return NextResponse.json(
      { error: "Demasiados intentos. Intenta más tarde." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Formato inválido." }, { status: 400 });
  }

  // Honeypot anti-bot: campo oculto debe estar vacío
  if (body.website) {
    return NextResponse.json({ ok: true }); // respuesta silenciosa
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const nombre =
    typeof body.nombre === "string" ? body.nombre.trim().slice(0, 100) || null : null;

  if (!email || !EMAIL_RE.test(email) || email.length > 200) {
    return NextResponse.json({ error: "Correo electrónico inválido." }, { status: 422 });
  }

  // Los dos topes van antes de mirar si el correo ya está suscrito: así la respuesta es igual
  // para todos y no revela quién lo está.
  const porCorreo = await checkRateLimitDb(email, "/api/subscribe:email", {
    maxIntentos: CONFIRMACIONES_POR_CORREO, ventanaMs: DIA_MS, failBehavior: "close",
  });
  if (!porCorreo.permitido) {
    await registrarEvento("RATE_LIMIT", ip, "/api/subscribe:email");
    return NextResponse.json(
      { error: "Ya se pidió varias veces la confirmación de este correo. Revisa tu bandeja y la carpeta de no deseados, o intenta mañana." },
      { status: 429 }
    );
  }
  const delDia = await checkRateLimitDb("todos", "/api/subscribe:dia", {
    maxIntentos: CONFIRMACIONES_POR_DIA, ventanaMs: DIA_MS, failBehavior: "close",
  });
  if (!delDia.permitido) {
    await registrarEvento("RATE_LIMIT", ip, "/api/subscribe:dia");
    return NextResponse.json(
      { error: "Por hoy no podemos enviar más confirmaciones. Intenta de nuevo mañana." },
      { status: 503 }
    );
  }

  // Si ya está activo, no revelar el estado — solo responder ok
  const existente = await prisma.subscription.findUnique({ where: { email }, select: { status: true } });
  if (existente?.status === "ACTIVE") {
    return NextResponse.json({ ok: true });
  }

  // Un solo paso, para que dos altas a la vez del mismo correo no choquen. Si ya estaba,
  // el token nuevo invalida el anterior.
  const token = crypto.randomUUID();
  await prisma.subscription.upsert({
    where: { email },
    create: { email, nombre, token },
    update: { nombre: nombre ?? undefined, status: "PENDING", token, confirmedAt: null, unsubscribedAt: null },
  });

  await enviarConfirmacion(email, token, nombre);

  return NextResponse.json({ ok: true });
}
