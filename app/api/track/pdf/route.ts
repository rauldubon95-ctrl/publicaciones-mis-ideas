import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimitDb, getIp } from "@/lib/security";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { leerCuerpo } from "@/lib/cuerpo";

export const dynamic = "force-dynamic";

// Los ids de Prisma son CUID (p. ej. "cmabc123…"), NO UUID. La validación
// anterior exigía formato UUID y rechazaba el 100 % de las peticiones, así que
// las descargas de PDF nunca se registraban (mismo bug que /api/track, sesión 37).
const ID_RE = /^[a-z0-9-]{1,50}$/i;

export async function POST(req: NextRequest) {
  try {
    // Límite de tasa: cada llamada escribe una fila en DescargaPdf.
    const rate = await checkRateLimitDb(getIp(req), "track-pdf", {
      maxIntentos: 30,
      ventanaMs: 15 * 60 * 1000,
      failBehavior: "open",
    });
    if (!rate.permitido) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const publicacionId = (await leerCuerpo(req))?.publicacionId;
    if (!publicacionId || typeof publicacionId !== "string" || !ID_RE.test(publicacionId)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // Llega aquí solo cuando alguien pulsó «PDF» o «Descargar PDF» (ver PrintButton). Las del administrador no cuentan.
    if (await isAdminAuthorized()) return NextResponse.json({ ok: true });

    const pais = req.headers.get("x-vercel-ip-country") ?? null;
    await prisma.descargaPdf.create({ data: { publicacionId, pais, desdeEnlace: true } }).catch(() => {});

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
