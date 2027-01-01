// Webhook de PayPal — fuente de verdad para el estado de las donaciones.
//
// PayPal nos llama aquí (configurar en PayPal Dashboard → Webhooks) cada vez
// que un pago cambia de estado. Verificamos la firma con PayPal antes de
// confiar en el contenido, y usamos WebhookEventoProcesado para que un mismo
// evento reenviado no se aplique dos veces.
//
// El evento se anota DESPUÉS de aplicarlo. Si algo falla en el camino respondemos
// 500 y PayPal lo reenvía. Aplicarlo de nuevo es inofensivo: una compra solo pasa a
// COMPLETADO una vez, y solo esa vez se envía el correo. Por eso cada
// función lee primero lo que necesita y escribe al final.
//
// La firma dice que el aviso viene de PayPal; no dice que sea el pago de ESTE pedido.
// Antes de dar acceso se comprueba la orden, la moneda y el monto (correspondeA).
//
// La página /donar/gracias sigue capturando el pago como UX rápido para el
// donante, pero este webhook es el respaldo que garantiza que toda donación
// completada en PayPal queda registrada en la DB aunque el navegador del
// donante se cierre antes de cargar la página.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cobroCubre, verificarFirmaWebhookPayPal, type Precio } from "@/lib/paypal";
import { nuevaExpiracionAcceso } from "@/lib/accesoComun";
import {
  enviarNotificacionDonacion,
  enviarEnlaceAccesoContenido,
  enviarEnlaceDescargaLibro,
  enviarNotificacionCompraLibro,
  enviarEnlaceAccesoRecurso,
  enviarNotificacionCompraRecurso,
  enviarEnlaceAccesoDashboard,
  enviarNotificacionCompraDashboard,
} from "@/lib/resend";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PayPalWebhookEvent {
  id: string;
  event_type: string;
  resource?: {
    id?: string;
    amount?: { value?: string; currency_code?: string };
    // custom_id puede estar a nivel de captura O dentro de purchase_units;
    // cuando va a nivel de orden suele aparecer aquí.
    custom_id?: string;
    // Solo en un reembolso: todo lo devuelto de ese cobro hasta la fecha.
    seller_payable_breakdown?: { total_refunded_amount?: { value?: string; currency_code?: string } };
    supplementary_data?: {
      related_ids?: { order_id?: string };
    };
    payer?: { name?: { given_name?: string; surname?: string } };
  };
}

const PREFIJO_CONTENIDO = "contenido:";
const PREFIJO_LIBRO = "libro:";
const PREFIJO_RECURSO = "recurso:";
const PREFIJO_DASHBOARD = "dashboard:";
const PREFIJO_DONACION = "donacion:";

/** Un pago rechazado puede reintentarse con otra tarjeta; un reembolso es definitivo. */
const COMPLETABLE = { in: ["PENDIENTE", "FALLIDO"] };

/** PayPal no garantiza el orden de los avisos: un rechazo atrasado no toca un pedido ya pagado o reembolsado. */
const desdeEstado = (nuevo: string) => (nuevo === "FALLIDO" ? { estado: "PENDIENTE" } : {});

/**
 * ¿Este cobro es el de este pedido? La orden debe ser la que creó el servidor (si el aviso la trae) y el dinero
 * debe cubrir el precio. Si no corresponde, se deja anotado y el pedido no cambia: reenviar el aviso no lo arreglaría.
 */
function correspondeA(
  event: PayPalWebhookEvent,
  pedido: Precio & { id: string; paypalOrderId: string | null }
): boolean {
  const orden = event.resource?.supplementary_data?.related_ids?.order_id;
  const ok =
    (!orden || !pedido.paypalOrderId || orden === pedido.paypalOrderId) &&
    cobroCubre(event.resource?.amount, pedido);
  if (!ok) console.error(`[paypal-webhook] el cobro del aviso ${event.id} no corresponde al pedido ${pedido.id}`);
  return ok;
}

export async function POST(req: NextRequest) {
  // Necesitamos el body crudo (texto exacto) para que PayPal pueda verificar la firma.
  const rawBody = await req.text();

  const firmaOk = await verificarFirmaWebhookPayPal(req.headers, rawBody);
  if (!firmaOk) {
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }

  let event: PayPalWebhookEvent;
  try {
    event = JSON.parse(rawBody) as PayPalWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  if (!event.id || !event.event_type) {
    return NextResponse.json({ error: "Evento mal formado" }, { status: 400 });
  }

  try {
    // Idempotencia: si ya procesamos este eventId, responder 200 para que PayPal deje de reintentar.
    const yaProcesado = await prisma.webhookEventoProcesado.findUnique({
      where: { eventId: event.id },
      select: { eventId: true },
    });
    if (yaProcesado) return NextResponse.json({ ok: true, duplicado: true });

    const customId = event.resource?.custom_id ?? "";
    const esCompraContenido = customId.startsWith(PREFIJO_CONTENIDO);
    const esCompraLibro = customId.startsWith(PREFIJO_LIBRO);
    const esCompraRecurso = customId.startsWith(PREFIJO_RECURSO);
    const esCompraDashboard = customId.startsWith(PREFIJO_DASHBOARD);

    switch (event.event_type) {
      case "PAYMENT.CAPTURE.COMPLETED":
        if (esCompraContenido) {
          await procesarCompraContenidoCompletada(event, customId);
        } else if (esCompraLibro) {
          await procesarCompraLibroCompletada(event, customId);
        } else if (esCompraRecurso) {
          await procesarCompraRecursoCompletada(event, customId);
        } else if (esCompraDashboard) {
          await procesarCompraDashboardCompletada(event, customId);
        } else {
          await procesarDonacionCompletada(event);
        }
        break;
      case "PAYMENT.CAPTURE.DENIED":
      case "PAYMENT.CAPTURE.DECLINED":
        if (esCompraContenido) {
          await marcarPedidoPorCustomId(customId, "FALLIDO");
        } else if (esCompraLibro) {
          await marcarPedidoLibroPorCustomId(customId, "FALLIDO");
        } else if (esCompraRecurso) {
          await marcarPedidoRecursoPorCustomId(customId, "FALLIDO");
        } else if (esCompraDashboard) {
          await marcarPedidoDashboardPorCustomId(customId, "FALLIDO");
        } else {
          await marcarDonacion(event, "FALLIDO");
        }
        break;
      case "PAYMENT.CAPTURE.REFUNDED":
        if (await esReembolsoParcial(event, customId)) break;
      // falls through
      case "PAYMENT.CAPTURE.REVERSED": // PayPal devolvió el dinero por su cuenta (contracargo o disputa)
        if (esCompraContenido) {
          await marcarPedidoPorCustomId(customId, "CANCELADO");
        } else if (esCompraLibro) {
          await marcarPedidoLibroPorCustomId(customId, "CANCELADO");
        } else if (esCompraRecurso) {
          await marcarPedidoRecursoPorCustomId(customId, "CANCELADO");
        } else if (esCompraDashboard) {
          await marcarPedidoDashboardPorCustomId(customId, "CANCELADO");
        } else {
          await marcarDonacion(event, "CANCELADO");
        }
        break;
    }

    // skipDuplicates: dos entregas simultáneas del mismo evento no son un error.
    await prisma.webhookEventoProcesado.createMany({
      data: [{ eventId: event.id, proveedor: "paypal", tipoEvento: event.event_type }],
      skipDuplicates: true,
    });
  } catch (err) {
    console.error("[paypal-webhook] error procesando", event.event_type, err);
    return NextResponse.json({ error: "No se pudo procesar. Reintentar." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

/** Precio guardado del pedido o la donación a la que se refiere el aviso. */
async function precioDelAviso(event: PayPalWebhookEvent, customId: string): Promise<Precio | null> {
  const buscar = { where: { id: customId.slice(customId.indexOf(":") + 1) }, select: { montoCentavos: true, moneda: true } };
  if (customId.startsWith(PREFIJO_CONTENIDO)) return prisma.pedidoContenido.findUnique(buscar);
  if (customId.startsWith(PREFIJO_LIBRO)) return prisma.pedidoLibro.findUnique(buscar);
  if (customId.startsWith(PREFIJO_RECURSO)) return prisma.pedidoRecurso.findUnique(buscar);
  if (customId.startsWith(PREFIJO_DASHBOARD)) return prisma.pedidoDashboard.findUnique(buscar);
  const cual = donacionDelAviso(event);
  const d = cual && (await prisma.donacion.findUnique({ where: cual, select: { monto: true, moneda: true } }));
  return d ? { montoCentavos: d.monto, moneda: d.moneda } : null;
}

/** Devolver una parte no anula la compra. Ante un monto que no se entiende, el reembolso se toma como completo. */
async function esReembolsoParcial(event: PayPalWebhookEvent, customId: string): Promise<boolean> {
  const devuelto = event.resource?.seller_payable_breakdown?.total_refunded_amount ?? event.resource?.amount;
  const precio = await precioDelAviso(event, customId);
  return (
    !!precio && devuelto?.currency_code === precio.moneda &&
    Math.round(Number(devuelto.value) * 100) < precio.montoCentavos
  );
}

/** La donación del aviso: por su identificador o, en las anteriores a usarlo, por el número de la orden. */
function donacionDelAviso(event: PayPalWebhookEvent) {
  const customId = event.resource?.custom_id ?? "";
  if (customId.startsWith(PREFIJO_DONACION)) return { id: customId.slice(PREFIJO_DONACION.length) };
  const orderId = event.resource?.supplementary_data?.related_ids?.order_id;
  return orderId ? { stripeId: orderId } : null;
}

async function procesarDonacionCompletada(event: PayPalWebhookEvent) {
  const cual = donacionDelAviso(event);
  if (!cual) return;

  const donacion = await prisma.donacion.findUnique({
    where: cual,
    select: { id: true, monto: true, moneda: true, stripeId: true, correo: true, nombre: true },
  });
  if (!donacion) return;
  const esperado = { id: donacion.id, montoCentavos: donacion.monto, moneda: donacion.moneda, paypalOrderId: donacion.stripeId };
  if (!correspondeA(event, esperado)) return;

  // updateMany para que el WHERE incluya el estado: si ya estaba COMPLETADO
  // (porque la página /donar/gracias se adelantó), no enviamos doble correo.
  const r = await prisma.donacion.updateMany({
    where: { id: donacion.id, estado: COMPLETABLE },
    data: { estado: "COMPLETADO" },
  });

  if (r.count > 0) {
    const nombrePayPal = [
      event.resource?.payer?.name?.given_name,
      event.resource?.payer?.name?.surname,
    ]
      .filter(Boolean)
      .join(" ");
    const nombreFinal = nombrePayPal || donacion.nombre || "Anónimo";
    await enviarNotificacionDonacion(
      event.resource?.amount?.value ?? "0",
      nombreFinal,
      donacion.correo,
      donacion.id
    ).catch(() => {});
  }
}

async function marcarDonacion(
  event: PayPalWebhookEvent,
  estado: string
) {
  const cual = donacionDelAviso(event);
  if (!cual) return;
  await prisma.donacion.updateMany({
    where: { ...cual, ...desdeEstado(estado) },
    data: { estado },
  });
}

async function procesarCompraContenidoCompletada(
  event: PayPalWebhookEvent,
  customId: string
) {
  const pedidoId = customId.slice(PREFIJO_CONTENIDO.length);
  if (!pedidoId) return;

  const pedido = await prisma.pedidoContenido.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      montoCentavos: true,
      moneda: true,
      paypalOrderId: true,
      tokenAcceso: true,
      emailComprador: true,
      nombreComprador: true,
      publicacion: { select: { titulo: true, slug: true } },
    },
  });
  if (!pedido || !correspondeA(event, pedido)) return;

  const r = await prisma.pedidoContenido.updateMany({
    where: { id: pedidoId, estado: COMPLETABLE },
    data: {
      estado: "COMPLETADO",
      completadoAt: new Date(),
      expiraAccesoAt: nuevaExpiracionAcceso(),
    },
  });

  if (r.count === 0) return; // ya estaba procesado

  await enviarEnlaceAccesoContenido(
    pedido.emailComprador,
    pedido.publicacion.titulo,
    pedido.publicacion.slug,
    pedido.tokenAcceso,
    pedido.nombreComprador
  ).catch(() => {});
}

async function marcarPedidoPorCustomId(customId: string, estado: string) {
  const pedidoId = customId.slice(PREFIJO_CONTENIDO.length);
  if (!pedidoId) return;
  await prisma.pedidoContenido.updateMany({
    where: { id: pedidoId, ...desdeEstado(estado) },
    data: { estado },
  });
}

async function procesarCompraLibroCompletada(
  event: PayPalWebhookEvent,
  customId: string
) {
  const pedidoId = customId.slice(PREFIJO_LIBRO.length);
  if (!pedidoId) return;

  const montoStr = event.resource?.amount?.value ?? "0";

  const pedido = await prisma.pedidoLibro.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      montoCentavos: true,
      moneda: true,
      paypalOrderId: true,
      tokenAcceso: true,
      emailComprador: true,
      nombreComprador: true,
      libro: { select: { titulo: true } },
    },
  });
  if (!pedido || !correspondeA(event, pedido)) return;

  const r = await prisma.pedidoLibro.updateMany({
    where: { id: pedidoId, estado: COMPLETABLE },
    data: {
      estado: "COMPLETADO",
      completadoAt: new Date(),
      expiraAccesoAt: nuevaExpiracionAcceso(),
    },
  });

  if (r.count === 0) return; // ya estaba procesado

  await Promise.all([
    enviarEnlaceDescargaLibro(
      pedido.emailComprador,
      pedido.libro.titulo,
      pedido.tokenAcceso,
      pedido.nombreComprador ?? undefined
    ).catch(() => {}),
    enviarNotificacionCompraLibro(
      montoStr,
      pedido.libro.titulo,
      pedido.emailComprador,
      pedido.nombreComprador
    ).catch(() => {}),
  ]);
}

async function marcarPedidoLibroPorCustomId(customId: string, estado: string) {
  const pedidoId = customId.slice(PREFIJO_LIBRO.length);
  if (!pedidoId) return;
  await prisma.pedidoLibro.updateMany({
    where: { id: pedidoId, ...desdeEstado(estado) },
    data: { estado },
  });
}

async function procesarCompraRecursoCompletada(
  event: PayPalWebhookEvent,
  customId: string
) {
  const pedidoId = customId.slice(PREFIJO_RECURSO.length);
  if (!pedidoId) return;

  const montoStr = event.resource?.amount?.value ?? "0";

  const pedido = await prisma.pedidoRecurso.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      montoCentavos: true,
      moneda: true,
      paypalOrderId: true,
      tokenAcceso: true,
      emailComprador: true,
      nombreComprador: true,
      recurso: { select: { titulo: true } },
    },
  });
  if (!pedido || !correspondeA(event, pedido)) return;

  const r = await prisma.pedidoRecurso.updateMany({
    where: { id: pedidoId, estado: COMPLETABLE },
    data: {
      estado: "COMPLETADO",
      completadoAt: new Date(),
      expiraAccesoAt: nuevaExpiracionAcceso(),
    },
  });

  if (r.count === 0) return; // ya estaba procesado

  await Promise.all([
    enviarEnlaceAccesoRecurso(
      pedido.emailComprador,
      pedido.recurso.titulo,
      pedido.tokenAcceso,
      pedido.nombreComprador ?? undefined
    ).catch(() => {}),
    enviarNotificacionCompraRecurso(
      montoStr,
      pedido.recurso.titulo,
      pedido.emailComprador,
      pedido.nombreComprador
    ).catch(() => {}),
  ]);
}

async function marcarPedidoRecursoPorCustomId(customId: string, estado: string) {
  const pedidoId = customId.slice(PREFIJO_RECURSO.length);
  if (!pedidoId) return;
  await prisma.pedidoRecurso.updateMany({
    where: { id: pedidoId, ...desdeEstado(estado) },
    data: { estado },
  });
}

async function procesarCompraDashboardCompletada(
  event: PayPalWebhookEvent,
  customId: string
) {
  const pedidoId = customId.slice(PREFIJO_DASHBOARD.length);
  if (!pedidoId) return;

  const montoStr = event.resource?.amount?.value ?? "0";

  const pedido = await prisma.pedidoDashboard.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      montoCentavos: true,
      moneda: true,
      paypalOrderId: true,
      tokenAcceso: true,
      emailComprador: true,
      nombreComprador: true,
      tablero: { select: { titulo: true } },
    },
  });
  if (!pedido || !correspondeA(event, pedido)) return;

  const r = await prisma.pedidoDashboard.updateMany({
    where: { id: pedidoId, estado: COMPLETABLE },
    data: {
      estado: "COMPLETADO",
      completadoAt: new Date(),
      expiraAccesoAt: nuevaExpiracionAcceso(),
    },
  });

  if (r.count === 0) return; // ya estaba procesado

  await Promise.all([
    enviarEnlaceAccesoDashboard(
      pedido.emailComprador,
      pedido.tablero.titulo,
      pedido.tokenAcceso,
      pedido.nombreComprador ?? undefined
    ).catch(() => {}),
    enviarNotificacionCompraDashboard(
      montoStr,
      pedido.tablero.titulo,
      pedido.emailComprador,
      pedido.nombreComprador
    ).catch(() => {}),
  ]);
}

async function marcarPedidoDashboardPorCustomId(customId: string, estado: string) {
  const pedidoId = customId.slice(PREFIJO_DASHBOARD.length);
  if (!pedidoId) return;
  await prisma.pedidoDashboard.updateMany({
    where: { id: pedidoId, ...desdeEstado(estado) },
    data: { estado },
  });
}
