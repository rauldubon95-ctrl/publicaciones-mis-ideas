import { Resend } from "resend";
import { conTimeout } from "@/lib/timeout";
import { CORREO_CONTACTO } from "@/lib/contacto";

// Instanciación perezosa del cliente Resend. El SDK lanza ("Missing API key") si
// se construye sin API key, lo que rompía `next build` al recolectar page data en
// entornos sin RESEND_API_KEY (contenedores de CI / Preview de Vercel). Se
// construye la primera vez que se envía un correo — momento en que las funciones
// de envío ya garantizaron que la key existe (todas hacen el guard previo).
let _resend: Resend | null = null;
function getResend(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

// Envoltura con timeout para el SDK de Resend (no acepta AbortSignal). Si el
// envío excede 10s, rechaza con TimeoutError, que cada función de envío ya
// captura en su try/catch y traduce a `false` (o `{ ok: false }`). Evita que un
// Resend lento deje colgada la respuesta del webhook/endpoint.
function enviarConResend(opts: Parameters<Resend["emails"]["send"]>[0]) {
  // Los correos salen de una dirección que nadie lee: quien responda le escribe al buzón de contacto.
  return conTimeout(getResend().emails.send({ replyTo: CORREO_CONTACTO, ...opts }), 10_000, "envío de correo (Resend)");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

const FROM = process.env.FROM_EMAIL ?? "Raúl Dubón <noreply@rauldubon.org>";
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://rauldubon.org";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? CORREO_CONTACTO;
// A dónde llega tu copia de cada aviso a suscriptores. Si no se define, va a ADMIN_EMAIL.
const COPIA_AVISOS = process.env.COPIA_AVISOS_EMAIL?.trim() || ADMIN_EMAIL;

// ─── Plantillas HTML ──────────────────────────────────────────────────────────

function baseLayout(contenido: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Raúl Dubón</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Georgia,'Times New Roman',serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;border:1px solid #e4e4e7;overflow:hidden;">
        <!-- Cabecera -->
        <tr>
          <td style="padding:28px 40px 20px;border-bottom:1px solid #e4e4e7;">
            <a href="${BASE_URL}" style="text-decoration:none;font-size:20px;font-weight:600;color:#1e3a5f;font-family:Georgia,serif;">
              Raúl Dubón
            </a>
          </td>
        </tr>
        <!-- Cuerpo -->
        <tr>
          <td style="padding:32px 40px;">
            ${contenido}
          </td>
        </tr>
        <!-- Pie -->
        <tr>
          <td style="padding:20px 40px;background:#fafafa;border-top:1px solid #e4e4e7;">
            <p style="margin:0;font-size:12px;color:#a1a1aa;font-family:sans-serif;text-align:center;">
              © ${new Date().getFullYear()} Raúl Dubón · <a href="${BASE_URL}" style="color:#6b7280;text-decoration:none;">rauldubon.org</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function htmlConfirmacion(token: string, nombre?: string | null): string {
  const url = `${BASE_URL}/api/subscribe/confirm?token=${encodeURIComponent(token)}`;
  const saludo = nombre ? `Hola <strong>${escapeHtml(nombre)}</strong>,` : "Hola,";
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    <p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 24px;">
      Gracias por suscribirte. Solo falta un paso: confirma tu correo para empezar a recibir
      una notificación cada vez que publique algo nuevo.
    </p>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${url}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            Confirmar suscripción
          </a>
        </td>
      </tr>
    </table>
    <p style="font-size:13px;color:#71717a;margin:0 0 8px;font-family:sans-serif;">
      Si el botón no funciona, copia y pega este enlace en tu navegador:
    </p>
    <p style="font-size:12px;color:#a1a1aa;word-break:break-all;font-family:monospace;margin:0 0 32px;">${url}</p>
    <p style="font-size:13px;color:#a1a1aa;margin:0;font-family:sans-serif;">
      Si no solicitaste esta suscripción, puedes ignorar este correo.
    </p>
  `);
}

export function htmlNuevaPublicacion(
  titulo: string,
  resumen: string,
  slug: string,
  token: string,
  nombre?: string | null
): string {
  const articuloUrl = `${BASE_URL}/publicaciones/${encodeURIComponent(slug)}`;
  const unsubscribeUrl = `${BASE_URL}/api/subscribe/unsubscribe?token=${encodeURIComponent(token)}`;
  const saludo = nombre ? `Hola <strong>${escapeHtml(nombre)}</strong>,` : "Hola,";
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    <p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 24px;">
      Publiqué algo nuevo que podría interesarte:
    </p>
    <h2 style="font-size:22px;font-weight:600;color:#18181b;margin:0 0 12px;line-height:1.3;font-family:Georgia,serif;">
      ${escapeHtml(titulo)}
    </h2>
    <p style="font-size:15px;line-height:1.7;color:#52525b;margin:0 0 28px;">
      ${escapeHtml(resumen)}
    </p>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 40px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${articuloUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            Leer publicación →
          </a>
        </td>
      </tr>
    </table>
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:0 0 20px;">
    <p style="font-size:12px;color:#a1a1aa;margin:0;text-align:center;font-family:sans-serif;">
      Recibiste este correo porque te suscribiste en rauldubon.org.<br>
      <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline;">Cancelar suscripción</a>
    </p>
  `);
}

// ─── Aviso de una serie nueva ────────────────────────────────────────────────
// Un SOLO correo para toda la serie (no uno por capítulo). Lleva a la página de la
// serie en este sitio, no a Amazon: el enlace del libro vive allí.

export interface SerieParaCorreo {
  titulo: string;
  descripcion: string;
  slug: string;
  /** Cuántos textos publicados tiene la serie. */
  cantidad: number;
  /** "capítulos", "partes" o "artículos". */
  unidadPlural: string;
  /** Enlace ya validado al libro completo en Amazon; si existe, el correo lo menciona. */
  amazonUrl?: string | null;
}

export function htmlNuevaSerie(
  serie: SerieParaCorreo,
  token: string,
  nombre?: string | null
): string {
  const serieUrl = `${BASE_URL}/series/${encodeURIComponent(serie.slug)}`;
  const unsubscribeUrl = `${BASE_URL}/api/subscribe/unsubscribe?token=${encodeURIComponent(token)}`;
  const saludo = nombre ? `Hola <strong>${escapeHtml(nombre)}</strong>,` : "Hola,";
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    <p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 24px;">
      Publiqué una serie nueva, para leer en orden:
    </p>
    <h2 style="font-size:22px;font-weight:600;color:#18181b;margin:0 0 12px;line-height:1.3;font-family:Georgia,serif;">
      ${escapeHtml(serie.titulo)}
    </h2>
    <p style="font-size:15px;line-height:1.7;color:#52525b;margin:0 0 12px;">
      ${escapeHtml(serie.descripcion)}
    </p>
    <p style="font-size:14px;color:#71717a;margin:0 0 28px;font-family:sans-serif;">
      ${serie.cantidad} ${escapeHtml(serie.unidadPlural)} disponibles
    </p>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${serieUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            Empezar a leer la serie →
          </a>
        </td>
      </tr>
    </table>
    <p style="font-size:14px;line-height:1.7;color:#52525b;margin:0 0 ${serie.amazonUrl ? "12px" : "32px"};">
      Puedes leerla en mi sitio web.
    </p>
    ${
      serie.amazonUrl
        ? `<p style="font-size:14px;line-height:1.7;color:#52525b;margin:0 0 32px;">
      Y si prefieres tener el libro completo, también está disponible en
      <a href="${escapeHtml(serie.amazonUrl)}" style="color:#1d4ed8;">Amazon</a>.
    </p>`
        : ""
    }
    <p style="font-size:15px;color:#3f3f46;margin:0 0 40px;">— Raúl Dubón</p>
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:0 0 20px;">
    <p style="font-size:12px;color:#a1a1aa;margin:0;text-align:center;font-family:sans-serif;">
      Recibiste este correo porque te suscribiste en rauldubon.org.<br>
      <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline;">Cancelar suscripción</a>
    </p>
  `);
}

export async function enviarNuevaSerie(
  email: string,
  token: string,
  serie: SerieParaCorreo,
  nombre?: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `Nueva serie: ${serie.titulo} — Raúl Dubón`,
      html: htmlNuevaSerie(serie, token, nombre),
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Comunicado con lista de publicaciones ───────────────────────────────────
// Para avisos que no son de UNA publicación (por ejemplo, ponerte al día tras
// un periodo sin avisos, o un resumen mensual). Los párrafos y los datos de
// cada publicación llegan en texto plano: aquí se escapan, nunca van como HTML.

export interface PublicacionParaCorreo {
  titulo: string;
  resumen: string;
  slug: string;
  publicadoAt?: Date | string | null;
}

export interface OpcionesComunicado {
  /** Párrafos de texto plano que van antes de la lista. */
  parrafos: string[];
  publicaciones: PublicacionParaCorreo[];
  /** Párrafo de texto plano después de la lista (opcional). */
  cierre?: string;
  token: string;
  nombre?: string | null;
}

function recortar(texto: string, max: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= max) return limpio;
  const corte = limpio.slice(0, max);
  const ultimoEspacio = corte.lastIndexOf(" ");
  return `${corte.slice(0, ultimoEspacio > max * 0.6 ? ultimoEspacio : max).trimEnd()}…`;
}

function fechaCorta(valor?: Date | string | null): string {
  if (!valor) return "";
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es", { day: "numeric", month: "long", timeZone: "America/El_Salvador" });
}

export function htmlComunicadoPublicaciones(op: OpcionesComunicado): string {
  const unsubscribeUrl = `${BASE_URL}/api/subscribe/unsubscribe?token=${encodeURIComponent(op.token)}`;
  const saludo = op.nombre ? `Hola <strong>${escapeHtml(op.nombre)}</strong>,` : "Hola,";
  const parrafos = op.parrafos
    .map(
      (p) =>
        `<p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 16px;">${escapeHtml(p)}</p>`
    )
    .join("");
  const items = op.publicaciones
    .map((p) => {
      const url = `${BASE_URL}/publicaciones/${encodeURIComponent(p.slug)}`;
      const fecha = fechaCorta(p.publicadoAt);
      return `
    <tr><td style="padding:0 0 22px;">
      <a href="${url}" style="font-size:18px;font-weight:600;color:#1d4ed8;text-decoration:none;line-height:1.35;font-family:Georgia,serif;">${escapeHtml(p.titulo.trim())}</a>
      ${fecha ? `<p style="margin:3px 0 0;font-size:12px;color:#a1a1aa;font-family:sans-serif;">${escapeHtml(fecha)}</p>` : ""}
      <p style="margin:6px 0 0;font-size:14px;line-height:1.65;color:#52525b;">${escapeHtml(recortar(p.resumen, 230))}</p>
    </td></tr>`;
    })
    .join("");
  const cierre = op.cierre
    ? `<p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:8px 0 0;">${escapeHtml(op.cierre)}</p>`
    : "";
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    ${parrafos}
    <table cellpadding="0" cellspacing="0" width="100%" style="margin:24px 0 8px;border-top:1px solid #e4e4e7;padding-top:20px;">
      <tr><td style="padding:20px 0 0;"></td></tr>
      ${items}
    </table>
    ${cierre}
    <p style="font-size:15px;color:#3f3f46;margin:24px 0 32px;">— Raúl</p>
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:0 0 20px;">
    <p style="font-size:12px;color:#a1a1aa;margin:0;text-align:center;font-family:sans-serif;">
      Recibiste este correo porque te suscribiste en rauldubon.org.<br>
      <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline;">Cancelar suscripción</a>
    </p>
  `);
}

export function textoComunicadoPublicaciones(op: OpcionesComunicado): string {
  const lineas: string[] = [op.nombre ? `Hola ${op.nombre},` : "Hola,", ""];
  for (const p of op.parrafos) lineas.push(p, "");
  for (const p of op.publicaciones) {
    const fecha = fechaCorta(p.publicadoAt);
    lineas.push(
      `• ${p.titulo.trim()}${fecha ? ` (${fecha})` : ""}`,
      `  ${BASE_URL}/publicaciones/${encodeURIComponent(p.slug)}`,
      `  ${recortar(p.resumen, 230)}`,
      ""
    );
  }
  if (op.cierre) lineas.push(op.cierre, "");
  lineas.push(
    "— Raúl",
    "",
    "Recibiste este correo porque te suscribiste en rauldubon.org.",
    `Cancelar suscripción: ${BASE_URL}/api/subscribe/unsubscribe?token=${encodeURIComponent(op.token)}`
  );
  return lineas.join("\n");
}

export interface ResultadoParaCopia {
  titulo: string;
  resumen: string;
  slug: string;
  enviados: number;
  fallidos: number;
  total: number;
  origen: "automatico" | "manual";
  /** "serie" = aviso de una serie completa; por defecto, de una publicación. */
  tipo?: "publicacion" | "serie";
}

// Copia para quien administra: el mismo aviso, más cuántos correos salieron. No lleva
// enlace de baja (no es una persona suscrita) ni ningún correo de suscriptores.
export function htmlCopiaAviso(r: ResultadoParaCopia): string {
  const esSerie = r.tipo === "serie";
  const articuloUrl = `${BASE_URL}/${esSerie ? "series" : "publicaciones"}/${encodeURIComponent(r.slug)}`;
  const color = r.fallidos > 0 ? "#b45309" : "#047857";
  const estado =
    r.fallidos > 0
      ? `${r.enviados} de ${r.total} enviados · ${r.fallidos} fallido${r.fallidos === 1 ? "" : "s"}`
      : `${r.enviados} de ${r.total} enviados · sin fallos`;
  return baseLayout(`
    <p style="font-size:14px;color:#71717a;margin:0 0 12px;font-family:sans-serif;">
      Copia para ti del aviso ${r.origen === "automatico" ? "automático" : "enviado a mano"} a tus suscriptores.
    </p>
    <p style="font-size:16px;font-weight:600;color:${color};margin:0 0 24px;font-family:sans-serif;">${escapeHtml(estado)}</p>
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:0 0 24px;">
    <h2 style="font-size:22px;font-weight:600;color:#18181b;margin:0 0 12px;line-height:1.3;font-family:Georgia,serif;">
      ${escapeHtml(r.titulo)}
    </h2>
    <p style="font-size:15px;line-height:1.7;color:#52525b;margin:0 0 28px;">${escapeHtml(r.resumen)}</p>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 8px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${articuloUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            ${esSerie ? "Ver serie" : "Ver publicación"} →
          </a>
        </td>
      </tr>
    </table>
  `);
}

export function htmlAccesoContenido(
  titulo: string,
  slug: string,
  token: string,
  nombre?: string | null
): string {
  const url = `${BASE_URL}/leer/${encodeURIComponent(token)}`;
  const saludo = nombre ? `Hola <strong>${escapeHtml(nombre)}</strong>,` : "Hola,";
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    <p style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 24px;">
      Gracias por tu compra. Aquí tienes el enlace para acceder al artículo:
    </p>
    <h2 style="font-size:22px;font-weight:600;color:#18181b;margin:0 0 24px;line-height:1.3;font-family:Georgia,serif;">
      ${escapeHtml(titulo)}
    </h2>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${url}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            Abrir artículo →
          </a>
        </td>
      </tr>
    </table>
    <p style="font-size:13px;color:#71717a;margin:0 0 8px;font-family:sans-serif;">
      Si el botón no funciona, copia y pega este enlace en tu navegador:
    </p>
    <p style="font-size:12px;color:#a1a1aa;word-break:break-all;font-family:monospace;margin:0 0 32px;">${url}</p>
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:0 0 16px;">
    <p style="font-size:12px;color:#a1a1aa;margin:0;font-family:sans-serif;">
      Guarda este correo: el enlace es válido por 30 días desde la compra y
      funciona desde cualquier dispositivo. Al abrirlo, tu navegador recordará
      tu acceso a este artículo.
    </p>
    <p style="font-size:11px;color:#d4d4d8;margin:8px 0 0;font-family:sans-serif;">
      Artículo: <a href="${BASE_URL}/publicaciones/${encodeURIComponent(slug)}" style="color:#a1a1aa;">${BASE_URL}/publicaciones/${escapeHtml(slug)}</a>
    </p>
  `);
}

export function htmlNotificacionDonacion(
  montoUSD: string,
  nombreDonante: string,
  correoDonante: string | null,
  donacionId: string
): string {
  const adminUrl = `${BASE_URL}/admin/donaciones`;
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 8px;">
      <strong>Nueva donación recibida</strong> 🎉
    </p>
    <p style="font-size:14px;color:#71717a;margin:0 0 24px;font-family:sans-serif;">
      Esta es una notificación automática para el administrador.
    </p>
    <table cellpadding="0" cellspacing="0" width="100%" style="background:#fafafa;border:1px solid #e4e4e7;border-radius:6px;margin:0 0 24px;">
      <tr>
        <td style="padding:20px 24px;">
          <p style="margin:0 0 12px;font-size:14px;color:#71717a;font-family:sans-serif;">Monto</p>
          <p style="margin:0 0 20px;font-size:28px;font-weight:600;color:#059669;font-family:Georgia,serif;">
            $${escapeHtml(montoUSD)} USD
          </p>
          <p style="margin:0 0 6px;font-size:13px;color:#71717a;font-family:sans-serif;">Donante</p>
          <p style="margin:0 0 16px;font-size:15px;color:#18181b;">
            ${escapeHtml(nombreDonante || "Anónimo")}
          </p>
          ${
            correoDonante
              ? `<p style="margin:0 0 6px;font-size:13px;color:#71717a;font-family:sans-serif;">Correo de contacto</p>
                 <p style="margin:0 0 16px;font-size:14px;color:#18181b;font-family:monospace;">${escapeHtml(correoDonante)}</p>`
              : ""
          }
          <p style="margin:0 0 6px;font-size:13px;color:#71717a;font-family:sans-serif;">ID de donación</p>
          <p style="margin:0;font-size:12px;color:#52525b;font-family:monospace;">${escapeHtml(donacionId)}</p>
        </td>
      </tr>
    </table>
    <table cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
      <tr>
        <td style="background:#1d4ed8;border-radius:6px;">
          <a href="${adminUrl}" style="display:inline-block;padding:12px 28px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;font-family:sans-serif;">
            Ver en el panel de admin
          </a>
        </td>
      </tr>
    </table>
    <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;font-family:sans-serif;">
      El pago ya fue procesado y capturado por PayPal. El monto aparecerá en tu cuenta Business según los tiempos habituales de PayPal.
    </p>
  `);
}

// ─── Funciones de envío ───────────────────────────────────────────────────────

export async function enviarConfirmacion(
  email: string,
  token: string,
  nombre?: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: "Confirma tu suscripción — Raúl Dubón",
      html: htmlConfirmacion(token, nombre),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarEnlaceAccesoContenido(
  email: string,
  titulo: string,
  slug: string,
  token: string,
  nombre?: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `Tu acceso a: ${titulo}`,
      html: htmlAccesoContenido(titulo, slug, token, nombre),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarNotificacionDonacion(
  montoUSD: string,
  nombreDonante: string,
  correoDonante: string | null,
  donacionId: string
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `💰 Nueva donación de $${montoUSD} — ${nombreDonante || "Anónimo"}`,
      html: htmlNotificacionDonacion(montoUSD, nombreDonante, correoDonante, donacionId),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarNuevaPublicacion(
  email: string,
  token: string,
  titulo: string,
  resumen: string,
  slug: string,
  nombre?: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `${titulo} — Raúl Dubón`,
      html: htmlNuevaPublicacion(titulo, resumen, slug, token, nombre),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarCopiaAviso(r: ResultadoParaCopia): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const asunto =
    r.fallidos > 0
      ? `⚠️ Copia: ${r.titulo.trim()} — ${r.enviados} de ${r.total} enviados`
      : `Copia: ${r.titulo.trim()} — enviado a ${r.enviados} suscriptor${r.enviados === 1 ? "" : "es"}`;
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: COPIA_AVISOS,
      subject: asunto,
      html: htmlCopiaAviso(r),
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Enlace de descarga de libro ─────────────────────────────────────────────

export async function enviarEnlaceDescargaLibro(
  email: string,
  titulo: string,
  token: string,
  nombre?: string
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const enlace = `${BASE_URL}/leer/libro/${token}`;
  const saludo = nombre ? `Hola ${escapeHtml(nombre)},` : "Hola,";
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 12px;color:#18181b;">Tu descarga está lista</h1>
    <p style="margin:0 0 8px;color:#52525b;font-size:16px;">${saludo}</p>
    <p style="margin:0 0 24px;color:#52525b;font-size:16px;">
      Gracias por adquirir <strong>${escapeHtml(titulo)}</strong>.
      Usa el botón de abajo para descargar tu PDF. Este enlace es personal: válido por 30 días
      y hasta 5 descargas. Si lo necesitas de nuevo más adelante, escríbeme y te reactivo el acceso.
    </p>
    <a href="${enlace}" style="display:inline-block;background:#1d4ed8;color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:16px;font-weight:600;">
      Descargar PDF
    </a>
    <p style="margin:24px 0 0;color:#a1a1aa;font-size:13px;">
      Si el botón no funciona, copia este enlace en tu navegador:<br>
      <a href="${enlace}" style="color:#1d4ed8;word-break:break-all;">${enlace}</a>
    </p>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `Tu libro "${titulo}" — descarga disponible`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Enlace de acceso a recurso premium (Fase 4) ─────────────────────────────

export async function enviarEnlaceAccesoRecurso(
  email: string,
  titulo: string,
  token: string,
  nombre?: string
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const enlace = `${BASE_URL}/leer/recurso/${token}`;
  const saludo = nombre ? `Hola ${escapeHtml(nombre)},` : "Hola,";
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 12px;color:#18181b;">Tu acceso está listo</h1>
    <p style="margin:0 0 8px;color:#52525b;font-size:16px;">${saludo}</p>
    <p style="margin:0 0 24px;color:#52525b;font-size:16px;">
      Gracias por adquirir el recurso <strong>${escapeHtml(titulo)}</strong>.
      Usa el botón de abajo para abrirlo. Podrás consultarlo en pantalla siempre que quieras;
      la descarga del archivo está disponible durante 30 días (hasta 5 veces). Si la necesitas
      de nuevo más adelante, escríbeme y te reactivo el acceso.
    </p>
    <a href="${enlace}" style="display:inline-block;background:#1d4ed8;color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:16px;font-weight:600;">
      Abrir recurso
    </a>
    <p style="margin:24px 0 0;color:#a1a1aa;font-size:13px;">
      Si el botón no funciona, copia este enlace en tu navegador:<br>
      <a href="${enlace}" style="color:#1d4ed8;word-break:break-all;">${enlace}</a>
    </p>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `Tu recurso "${titulo}" — acceso disponible`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarNotificacionCompraRecurso(
  montoUSD: string,
  titulo: string,
  emailComprador: string,
  nombreComprador: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 16px;color:#18181b;">🧩 Nueva venta de recurso</h1>
    <table style="width:100%;border-collapse:collapse;font-size:15px;">
      <tr><td style="padding:8px 0;color:#71717a;">Recurso</td><td style="padding:8px 0;color:#18181b;font-weight:600;">${escapeHtml(titulo)}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Monto</td><td style="padding:8px 0;color:#16a34a;font-weight:700;font-size:18px;">$${escapeHtml(montoUSD)} USD</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Comprador</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(nombreComprador || "—")}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Correo</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(emailComprador)}</td></tr>
    </table>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `🧩 Venta de recurso: ${titulo} — $${montoUSD}`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Enlace de acceso a dashboard premium (Fase 5) ───────────────────────────

export async function enviarEnlaceAccesoDashboard(
  email: string,
  titulo: string,
  token: string,
  nombre?: string
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const enlace = `${BASE_URL}/leer/dashboard/${token}`;
  const saludo = nombre ? `Hola ${escapeHtml(nombre)},` : "Hola,";
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 12px;color:#18181b;">Tu acceso está listo</h1>
    <p style="margin:0 0 8px;color:#52525b;font-size:16px;">${saludo}</p>
    <p style="margin:0 0 24px;color:#52525b;font-size:16px;">
      Gracias por adquirir el tablero <strong>${escapeHtml(titulo)}</strong>.
      Usa el botón de abajo para abrirlo. Podrás consultarlo en pantalla siempre que quieras;
      la descarga del Excel está disponible durante 30 días (hasta 5 veces). Si la necesitas
      de nuevo más adelante, escríbeme y te reactivo el acceso.
    </p>
    <a href="${enlace}" style="display:inline-block;background:#1d4ed8;color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:16px;font-weight:600;">
      Abrir tablero
    </a>
    <p style="margin:24px 0 0;color:#a1a1aa;font-size:13px;">
      Si el botón no funciona, copia este enlace en tu navegador:<br>
      <a href="${enlace}" style="color:#1d4ed8;word-break:break-all;">${enlace}</a>
    </p>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: `Tu tablero "${titulo}" — acceso disponible`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarNotificacionCompraDashboard(
  montoUSD: string,
  titulo: string,
  emailComprador: string,
  nombreComprador: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 16px;color:#18181b;">📊 Nueva venta de tablero</h1>
    <table style="width:100%;border-collapse:collapse;font-size:15px;">
      <tr><td style="padding:8px 0;color:#71717a;">Tablero</td><td style="padding:8px 0;color:#18181b;font-weight:600;">${escapeHtml(titulo)}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Monto</td><td style="padding:8px 0;color:#16a34a;font-weight:700;font-size:18px;">$${escapeHtml(montoUSD)} USD</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Comprador</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(nombreComprador || "—")}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Correo</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(emailComprador)}</td></tr>
    </table>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `📊 Venta de tablero: ${titulo} — $${montoUSD}`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Mensajes que llegan al buzón de contacto ─────────────────────────────────

/** Comprueba la firma de un aviso de Resend y devuelve su contenido; lanza si no es auténtico. */
export function verificarAvisoResend(cuerpo: string, firma: { id: string; timestamp: string; signature: string }, secreto: string) {
  // La comprobación es local: no usa la llave de la API, pero el SDK exige que haya una.
  return new Resend(process.env.RESEND_API_KEY || "re_sin_llave").webhooks.verify({ payload: cuerpo, headers: firma, webhookSecret: secreto });
}

const direccionDe = (remitente: string) => (/<([^<>]+)>\s*$/.exec(remitente)?.[1] ?? remitente).trim().toLowerCase();

/** Lo que escribe el propio sitio: avisar de eso sería avisarse a sí mismo sin fin. */
export const esCorreoDelSitio = (remitente: string) => [direccionDe(FROM), CORREO_CONTACTO].includes(direccionDe(remitente));

/** Avisa a ADMIN_EMAIL de que alguien escribió. Lleva quién y el asunto, nunca el mensaje. */
export async function enviarAvisoMensajeNuevo(remitente: string, asunto: string, adjuntos: number, ultimoDelDia: boolean): Promise<boolean> {
  if (!process.env.RESEND_API_KEY || !process.env.ADMIN_EMAIL) return false;
  const corto = (texto: string, n: number) => texto.replace(/\s+/g, " ").trim().slice(0, n);
  const fila = (nombre: string, valor: string) =>
    `<tr><td style="padding:8px 12px 8px 0;color:#71717a;vertical-align:top;">${nombre}</td><td style="padding:8px 0;color:#18181b;word-break:break-word;">${escapeHtml(valor)}</td></tr>`;
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 16px;color:#18181b;">Le escribieron a ${CORREO_CONTACTO}</h1>
    <table style="width:100%;border-collapse:collapse;font-size:15px;">
      ${fila("De", corto(remitente, 200))}
      ${fila("Asunto", corto(asunto, 200) || "(sin asunto)")}
      ${adjuntos > 0 ? fila("Adjuntos", String(adjuntos)) : ""}
    </table>
    <p style="font-size:15px;color:#3f3f46;margin:20px 0 0;">Léalo y respóndalo en su panel de Resend, sección Inboxes. No responda a este aviso: su respuesta no le llegaría a esa persona.</p>
    <p style="font-size:13px;color:#71717a;margin:12px 0 0;">El nombre y el asunto los escribe quien envía. Si no conoce a la persona, no abra enlaces ni adjuntos.</p>
    ${ultimoDelDia ? `<p style="font-size:13px;color:#b45309;margin:12px 0 0;">Es el último aviso por ahora, para no gastar el cupo diario de correos. Pueden llegar más mensajes: revise el buzón.</p>` : ""}
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: process.env.ADMIN_EMAIL,
      subject: `✉️ Mensaje nuevo: ${corto(asunto, 120) || "(sin asunto)"}`,
      html,
      // Pide a los contestadores automáticos que no respondan.
      headers: { "Auto-Submitted": "auto-generated", "X-Auto-Response-Suppress": "All" },
    });
    return !error;
  } catch {
    return false;
  }
}

// ─── Respuesta a cotización (Fase 3) ─────────────────────────────────────────
// El admin redacta cuerpo libre desde /admin/cotizaciones. Aquí solo envolvemos
// con el baseLayout para mantener identidad visual. Devuelve messageId para
// que el endpoint guarde la trazabilidad en RespuestaCotizacion.

export function htmlRespuestaCotizacion(
  cuerpoTexto: string,
  nombreDestinatario?: string | null
): string {
  const saludo = nombreDestinatario
    ? `Hola <strong>${escapeHtml(nombreDestinatario)}</strong>,`
    : "Hola,";
  // Convertimos saltos de línea simples a <br> para preservar el formato del
  // textarea del admin sin requerir HTML.
  const cuerpoFormateado = escapeHtml(cuerpoTexto).replace(/\n/g, "<br>");
  return baseLayout(`
    <p style="font-size:16px;color:#3f3f46;margin:0 0 16px;">${saludo}</p>
    <div style="font-size:15px;line-height:1.7;color:#3f3f46;margin:0 0 24px;">
      ${cuerpoFormateado}
    </div>
    <p style="font-size:13px;color:#a1a1aa;margin:24px 0 0;font-family:sans-serif;">
      — Raúl Dubón
    </p>
  `);
}

export async function enviarRespuestaCotizacion(
  email: string,
  asunto: string,
  cuerpoTexto: string,
  nombreDestinatario?: string | null
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  if (!process.env.RESEND_API_KEY) {
    return { ok: false, error: "RESEND_API_KEY no configurado" };
  }
  try {
    const { data, error } = await enviarConResend({
      from: FROM,
      to: email,
      subject: asunto,
      html: htmlRespuestaCotizacion(cuerpoTexto, nombreDestinatario),
      text: cuerpoTexto,
    });
    if (error) return { ok: false, error: error.message ?? String(error) };
    return { ok: true, messageId: data?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Alerta de salud (vigilante interno) ─────────────────────────────────────
// La envía /api/cron/health-check al admin SOLO cuando alguna dependencia
// (base de datos / Worker / Storage) falla. En estado sano no se envía nada.

export async function enviarAlertaSalud(
  fallidos: { nombre: string; error?: string }[]
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const filas = fallidos
    .map(
      (f) =>
        `<tr><td style="padding:8px 0;color:#b91c1c;font-weight:600;">${escapeHtml(f.nombre)}</td>
         <td style="padding:8px 0;color:#52525b;font-family:monospace;font-size:13px;">${escapeHtml(f.error ?? "sin detalle")}</td></tr>`
    )
    .join("");
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 12px;color:#b91c1c;">⚠️ Alerta: una dependencia está caída</h1>
    <p style="margin:0 0 20px;color:#52525b;font-size:15px;">
      El chequeo automático de salud detectó que ${fallidos.length === 1 ? "una dependencia no responde" : "varias dependencias no responden"}.
      Tu web puede estar funcionando parcialmente. Revisa el panel y los servicios externos.
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;border:1px solid #e4e4e7;border-radius:6px;">
      <tr style="background:#fafafa;"><th align="left" style="padding:8px;color:#71717a;">Dependencia</th><th align="left" style="padding:8px;color:#71717a;">Detalle</th></tr>
      ${filas}
    </table>
    <p style="margin:24px 0 0;color:#a1a1aa;font-size:12px;">
      Notificación automática del vigilante de salud. Si recibiste esto, conviene comprobar
      ${BASE_URL}/admin/observabilidad y el estado de Supabase / Cloudflare.
    </p>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `⚠️ rauldubon.org — ${fallidos.map((f) => f.nombre).join(", ")} no responde`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function enviarNotificacionCompraLibro(
  montoUSD: string,
  titulo: string,
  emailComprador: string,
  nombreComprador: string | null
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const html = baseLayout(`
    <h1 style="font-size:22px;margin:0 0 16px;color:#18181b;">📚 Nueva venta de libro</h1>
    <table style="width:100%;border-collapse:collapse;font-size:15px;">
      <tr><td style="padding:8px 0;color:#71717a;">Libro</td><td style="padding:8px 0;color:#18181b;font-weight:600;">${escapeHtml(titulo)}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Monto</td><td style="padding:8px 0;color:#16a34a;font-weight:700;font-size:18px;">$${escapeHtml(montoUSD)} USD</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Comprador</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(nombreComprador || "—")}</td></tr>
      <tr><td style="padding:8px 0;color:#71717a;">Correo</td><td style="padding:8px 0;color:#18181b;">${escapeHtml(emailComprador)}</td></tr>
    </table>
  `);
  try {
    const { error } = await enviarConResend({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `📚 Venta de libro: ${titulo} — $${montoUSD}`,
      html,
    });
    return !error;
  } catch {
    return false;
  }
}

