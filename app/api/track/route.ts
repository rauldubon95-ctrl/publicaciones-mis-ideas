import { NextRequest, NextResponse } from "next/server";
import { huella } from "@/lib/huella";
import { prisma } from "@/lib/prisma";
import { checkRateLimitDb, getIp } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Dispositivos detectables desde User-Agent
// Laptop vs escritorio: imposible distinguir — ambos envían la misma señal al servidor
function detectarDispositivo(ua: string): string {
  if (!ua) return "computadora";
  if (/ipad/i.test(ua)) return "tablet";
  if (/android/i.test(ua) && !/mobile/i.test(ua)) return "tablet";  // Android tablet
  if (/mobile|iphone|ipod|android|blackberry|windows phone/i.test(ua)) return "telefono";
  return "computadora";
}

// Huella de IP (con clave secreta) solo para no contar dos veces la misma vista en
// 4 horas. No se guarda la IP real y la huella se borra a las 24 horas.
function hashIp(ip: string, contenidoId: string): Promise<string> {
  return huella(ip, `vista:${contenidoId}`, 32);
}

// Ventana de deduplicación: misma IP + mismo contenido dentro de 4 horas = 1 vista
const VENTANA_MS = 4 * 60 * 60 * 1000;

export async function POST(req: NextRequest) {
  const ip = getIp(req);

  let body: { tipo?: string; contenidoId?: string; actividad?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  // La señal de actividad lleva su propio límite: no debe gastar el cupo que cuenta visitas.
  const esActividad = body?.actividad === true;

  const rate = await checkRateLimitDb(ip, esActividad ? "track-actividad" : "track", {
    maxIntentos: 60,
    ventanaMs: 15 * 60 * 1000,
    failBehavior: "open",
  });
  if (!rate.permitido) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  try {
    const { tipo, contenidoId } = body;
    // Accept CUIDs (c + 20-30 alphanum) and UUIDs (8-4-4-4-12 hex) for forward compat.
    // Reject anything else to prevent injection; Prisma FK constraint catches non-existent IDs.
    const SAFE_ID_RE = /^[a-z0-9-]{1,50}$/;
    if (!contenidoId || typeof contenidoId !== "string" || !SAFE_ID_RE.test(contenidoId)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    if (!["publicacion", "recurso", "comic"].includes(tipo ?? "")) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const pais = req.headers.get("x-vercel-ip-country") ?? null;
    const ua = req.headers.get("user-agent") ?? "";
    const dispositivo = detectarDispositivo(ua);
    const ipHash = await hashIp(ip, contenidoId);
    const hace4h = new Date(Date.now() - VENTANA_MS);

    // Segunda llamada de TrackView: alguien leyó. Marca la visita ya contada; nunca crea otra.
    if (esActividad) {
      if (tipo === "publicacion") {
        await prisma.vistaPublicacion.updateMany({
          where: { publicacionId: contenidoId, ipHash, creadoAt: { gte: hace4h } },
          data: { conActividad: true },
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (tipo === "publicacion") {
      const yaVisto = await prisma.vistaPublicacion.findFirst({
        where: { publicacionId: contenidoId, ipHash, creadoAt: { gte: hace4h } },
        select: { id: true },
      });
      if (!yaVisto) {
        await prisma.vistaPublicacion.create({
          data: { publicacionId: contenidoId, pais, dispositivo, ipHash, conActividad: false },
        });
      }
    } else if (tipo === "recurso") {
      const yaVisto = await prisma.vistaRecurso.findFirst({
        where: { recursoId: contenidoId, ipHash, creadoAt: { gte: hace4h } },
        select: { id: true },
      });
      if (!yaVisto) {
        await prisma.vistaRecurso.create({
          data: { recursoId: contenidoId, pais, dispositivo, ipHash },
        });
      }
    } else if (tipo === "comic") {
      const yaVisto = await prisma.vistaComic.findFirst({
        where: { comicId: contenidoId, ipHash, creadoAt: { gte: hace4h } },
        select: { id: true },
      });
      if (!yaVisto) {
        await prisma.vistaComic.create({
          data: { comicId: contenidoId, pais, dispositivo, ipHash },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
