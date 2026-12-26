import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { consumirDescargaDashboard } from "@/lib/accesoDashboard";
import { descargarDesdeBucket, BUCKET_DATOS } from "@/lib/supabase-admin";
import { nombreDescarga } from "@/lib/firmaDescarga";
import { registrarDescarga } from "@/lib/descargas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Proxy gateado al Excel almacenado en Supabase Storage.
// - Tableros NO premium: cualquiera puede descargar.
// - Tableros premium: valida admin o cookie de acceso.
// El servidor reenvía el archivo (stream) en vez de redirigir a la URL pública
// del bucket, de modo que el enlace permanente nunca se entrega al cliente y no
// puede recompartirse.
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;

  const tablero = await prisma.tablero.findFirst({
    where: { OR: [{ id }, { slug: id }], publicado: true },
    select: { id: true, slug: true, archivoUrl: true, archivoNombre: true, esPremium: true, precioCentavos: true },
  });

  if (!tablero) return new NextResponse("No encontrado", { status: 404 });

  // El admin descarga siempre y no consume tope. El comprador pasa por
  // consumirDescargaDashboard: valida compra + vigencia + tope y suma 1 descarga.
  // La lectura en pantalla (tabla + visor Office) sigue siendo permanente; solo
  // esta descarga del Excel está limitada (anti-reshare, sesión 21).
  const esPremium = tablero.esPremium && (tablero.precioCentavos ?? 0) > 0;
  const adminOk = await isAdminAuthorized();
  if (esPremium) {
    if (!adminOk) {
      const r = await consumirDescargaDashboard(tablero.id);
      if (!r.ok) {
        if (r.motivo === "caducado" || r.motivo === "limite") {
          return NextResponse.redirect(
            new URL(`/dashboard/${tablero.slug}?acceso=${r.motivo}`, req.url),
            { status: 302 }
          );
        }
        return new NextResponse("Pago requerido", { status: 402 });
      }
    }
  }

  const blob = await descargarDesdeBucket(BUCKET_DATOS, tablero.archivoUrl);
  if (!blob) return new NextResponse("Archivo no disponible", { status: 404 });

  registrarDescarga(req, "tablero", tablero.id, adminOk);

  const nombre = (tablero.archivoNombre || "dashboard.xlsx").replace(/[^a-zA-Z0-9.\-_]/g, "_");
  // Stream del blob en vez de bufferizarlo con Buffer.from(arrayBuffer()): evita
  // una segunda copia del archivo en memoria (menor pico de RAM bajo concurrencia).
  return new NextResponse(blob.stream(), {
    status: 200,
    headers: {
      "Content-Type": XLSX_MIME,
      "Content-Disposition": `attachment; filename="${nombreDescarga(nombre)}"`,
      "Content-Length": String(blob.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
