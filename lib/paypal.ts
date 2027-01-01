import { fetchConTimeout } from "@/lib/timeout";

function getBase(): string {
  return process.env.PAYPAL_ENV === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

async function getToken(): Promise<string> {
  const BASE = getBase();
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
if (!id || !secret) throw new Error("Credenciales PayPal no configuradas");

  const creds = btoa(`${id}:${secret}`);
  const res = await fetchConTimeout(`${BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${creds}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) {
    // No se loguea el body de la respuesta de PayPal: puede contener datos
    // sensibles. El status basta para diagnosticar (+ el panel de PayPal).
    console.error(`[paypal] auth fallida status=${res.status}`);
    throw new Error(`PayPal auth fallida (${res.status})`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export async function crearOrdenPayPal(
  montoCentavos: number,
  returnUrl: string,
  cancelUrl: string,
  opciones: {
    descripcion?: string;
    customId?: string; // se usa para distinguir donaciones de compras en el webhook
  } = {}
): Promise<{ id: string; approvalUrl: string }> {
  const token = await getToken();
  const BASE = getBase();
  const valor = (montoCentavos / 100).toFixed(2);

  const purchaseUnit: Record<string, unknown> = {
    amount: { currency_code: "USD", value: valor },
    description: opciones.descripcion ?? "Donación — Raúl Dubón",
  };
  if (opciones.customId) purchaseUnit.custom_id = opciones.customId;

  const res = await fetchConTimeout(`${BASE}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [purchaseUnit],
      payment_source: {
        paypal: {
          experience_context: {
            return_url: returnUrl,
            cancel_url: cancelUrl,
            brand_name: "Raúl Dubón",
            user_action: "PAY_NOW",
            landing_page: "GUEST_CHECKOUT",
            shipping_preference: "NO_SHIPPING",
            locale: "es-MX",
          },
        },
      },
    }),
  });

  if (!res.ok) {
    console.error(`[paypal] orden fallida status=${res.status}`);
    throw new Error(`PayPal orden error (${res.status})`);
  }

  const order = (await res.json()) as {
    id: string;
    links: Array<{ rel: string; href: string }>;
  };

  // Con application_context (legacy) PayPal devuelve rel="approve".
  // Con payment_source.paypal (actual) devuelve rel="payer-action". Aceptamos
  // ambos por si PayPal cambia de nuevo el nombre según el objeto enviado.
  const link = order.links.find(
    (l) => l.rel === "payer-action" || l.rel === "approve"
  );
  if (!link) throw new Error("No se encontró el enlace de aprobación");

  return { id: order.id, approvalUrl: link.href };
}

// ─── Verificación de firma de webhook PayPal ──────────────────────────────────
// PayPal firma cada webhook con headers `paypal-transmission-*`. Llamamos a
// /v1/notifications/verify-webhook-signature con esos headers + el body crudo
// + el webhook ID (configurado en PayPal Dashboard) para que PayPal nos
// confirme que la firma es válida.
export async function verificarFirmaWebhookPayPal(
  headers: Headers,
  rawBody: string
): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) {
    console.error("[paypal-webhook] PAYPAL_WEBHOOK_ID no configurado");
    return false;
  }

  const transmissionId = headers.get("paypal-transmission-id");
  const transmissionTime = headers.get("paypal-transmission-time");
  const certUrl = headers.get("paypal-cert-url");
  const authAlgo = headers.get("paypal-auth-algo");
  const transmissionSig = headers.get("paypal-transmission-sig");

  if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
    return false;
  }

  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return false;
  }

  const token = await getToken();
  const BASE = getBase();

  const res = await fetchConTimeout(`${BASE}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transmission_id: transmissionId,
      transmission_time: transmissionTime,
      cert_url: certUrl,
      auth_algo: authAlgo,
      transmission_sig: transmissionSig,
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });

  if (!res.ok) {
    console.error("[paypal-webhook] verify falló:", res.status);
    return false;
  }

  const data = (await res.json()) as { verification_status?: string };
  return data.verification_status === "SUCCESS";
}

/** Lo que hay que haber cobrado: sale siempre de la base, nunca de la dirección ni del navegador. */
export interface Precio {
  montoCentavos: number;
  moneda: string;
}

/** true si lo que PayPal dice haber cobrado cubre el precio, en la misma moneda. */
export function cobroCubre(
  cobrado: { value?: string; currency_code?: string } | undefined,
  precio: Precio
): boolean {
  return (
    cobrado?.currency_code === precio.moneda &&
    Math.round(Number(cobrado.value) * 100) >= precio.montoCentavos
  );
}

/**
 * Cobra la orden. `completado` exige las tres cosas: la orden cerrada, el dinero cobrado (una orden puede
 * cerrarse con el pago aún en revisión) y que cubra el precio. Si falta alguna, el aviso de PayPal decide después.
 */
export async function capturarOrdenPayPal(orderId: string, precio: Precio): Promise<{
  completado: boolean;
  monto: string;
  nombre: string;
}> {
  const token = await getToken();
  const BASE = getBase();

  const res = await fetchConTimeout(`${BASE}/v2/checkout/orders/${orderId}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // Sin esto PayPal puede responder solo con el id y el estado de la orden, sin el detalle del cobro.
      Prefer: "return=representation",
    },
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error(`[paypal] captura fallida status=${res.status}`, errBody.slice(0, 200));
    throw new Error(`PayPal captura error (${res.status})`);
  }

  const data = (await res.json()) as {
    status: string;
    purchase_units?: Array<{
      payments?: {
        captures?: Array<{ status?: string; amount?: { value?: string; currency_code?: string } }>;
      };
    }>;
    payer?: { name?: { given_name?: string; surname?: string } };
  };

  const cobro = data.purchase_units?.[0]?.payments?.captures?.[0];
  const nombre = [data.payer?.name?.given_name, data.payer?.name?.surname]
    .filter(Boolean)
    .join(" ");

  return {
    completado:
      data.status === "COMPLETED" && cobro?.status === "COMPLETED" && cobroCubre(cobro.amount, precio),
    monto: cobro?.amount?.value ?? "0",
    nombre,
  };
}
