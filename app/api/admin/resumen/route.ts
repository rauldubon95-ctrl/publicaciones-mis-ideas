import { NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { estadoConfiguracion } from "@/lib/configEstado";
import { estadoWebhookPaypal } from "@/lib/estadoSistema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Alerta {
  nivel: "aviso" | "mal";
  texto: string;
  href: string;
}

// Datos de la portada del panel: pocos números baratos de calcular y las cosas que
// piden atención. Todo es de solo lectura.
export async function GET() {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const dia = 24 * 60 * 60 * 1000;
  const ahora = Date.now();
  const hace7 = new Date(ahora - 7 * dia);
  const hace14 = new Date(ahora - 14 * dia);

  const [activos, pendientes, visitas7, visitasPrevias7, cotizacionesPendientes, borradores, ultimoAviso, paypal] =
    await Promise.all([
      prisma.subscription.count({ where: { status: "ACTIVE" } }),
      prisma.subscription.count({ where: { status: "PENDING" } }),
      prisma.vistaPublicacion.count({ where: { creadoAt: { gte: hace7 } } }),
      prisma.vistaPublicacion.count({ where: { creadoAt: { gte: hace14, lt: hace7 } } }),
      prisma.solicitudCotizacion.count({ where: { estado: "PENDIENTE" } }),
      prisma.publicacion.count({ where: { publicado: false } }),
      prisma.emailEnvio.findFirst({
        orderBy: { creadoAt: "desc" },
        select: { asunto: true, creadoAt: true, totalEnviados: true, totalFallidos: true, origen: true },
      }),
      estadoWebhookPaypal().catch(() => null),
    ]);

  const alertas: Alerta[] = [];

  const faltan = estadoConfiguracion().filter((v) => v.requerida && !v.presente);
  if (faltan.length > 0) {
    alertas.push({
      nivel: "mal",
      texto: `Falta configurar ${faltan.length} dato${faltan.length === 1 ? "" : "s"} obligatorio${faltan.length === 1 ? "" : "s"}: ${faltan
        .map((v) => v.etiqueta)
        .join(", ")}.`,
      href: "/admin/configuracion",
    });
  }
  if (ultimoAviso && ultimoAviso.totalFallidos > 0) {
    alertas.push({
      nivel: "aviso",
      texto: `El último aviso a suscriptores tuvo ${ultimoAviso.totalFallidos} correo${ultimoAviso.totalFallidos === 1 ? "" : "s"} fallido${ultimoAviso.totalFallidos === 1 ? "" : "s"}.`,
      href: "/admin/suscriptores",
    });
  }
  if (paypal && paypal.pagosCompletados90d > 0 && paypal.avisosRecibidos === 0) {
    alertas.push({
      nivel: "aviso",
      texto: "PayPal nunca le ha avisado al sitio de un pago: conviene revisar el webhook.",
      href: "/admin/configuracion",
    });
  }

  return NextResponse.json({
    suscriptores: { activos, pendientes },
    visitas: { ultimos7: visitas7, previos7: visitasPrevias7 },
    cotizacionesPendientes,
    borradores,
    ultimoAviso,
    alertas,
  });
}
