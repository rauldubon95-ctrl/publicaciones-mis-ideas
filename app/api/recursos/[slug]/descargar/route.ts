import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumirDescargaRecurso } from "@/lib/accesoRecurso";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { firmarRecurso, nombreDescarga } from "@/lib/firmaDescarga";
import { SLUG_JUEGO_COMPLETO } from "@/lib/juego";
import { registrarDescarga } from "@/lib/descargas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recurso = await prisma.recursoHtml.findUnique({
    where: { slug, publicado: true },
    select: { id: true, contenido: true, titulo: true, esPremium: true },
  });

  if (!recurso) return new NextResponse("No encontrado", { status: 404 });

  // El admin descarga siempre y no consume tope. El comprador pasa por
  // consumirDescargaRecurso: valida compra + vigencia + tope y suma 1 descarga.
  // La lectura en pantalla (visor HTML) sigue siendo permanente; solo esta
  // descarga del archivo está limitada (anti-reshare, sesión 21).
  const adminOk = await isAdminAuthorized();
  if (recurso.esPremium) {
    if (!adminOk) {
      const r = await consumirDescargaRecurso(recurso.id);
      if (!r.ok) {
        if (r.motivo === "caducado" || r.motivo === "limite") {
          return NextResponse.redirect(
            new URL(`/recursos/${slug}?acceso=${r.motivo}`, req.url),
            { status: 302 }
          );
        }
        return new NextResponse("Pago requerido", { status: 402 });
      }
    }
  }

  registrarDescarga(req, "recurso", recurso.id, adminOk);

  const nombre = nombreDescarga(`${slug}.html`);
  // El juego ocupa toda la pantalla: una franja al final le estorbaría.
  const archivo = slug === SLUG_JUEGO_COMPLETO ? recurso.contenido : firmarRecurso(recurso.contenido, slug);
  return new NextResponse(archivo, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
