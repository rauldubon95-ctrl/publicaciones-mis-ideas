import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";
import { huella } from "@/lib/huella";

// ──────────────────────────────────────────
// Tipos de evento
// ──────────────────────────────────────────
export type TipoEvento =
  | "LOGIN_FALLIDO"
  | "LOGIN_EXITOSO"
  | "RATE_LIMIT"
  | "BOT_DETECTADO"
  | "ACCESO_DENEGADO"
  | "SPAM"
  | "SCAN_PATH"
  | "INPUT_INVALIDO";

// ──────────────────────────────────────────
// Extracción de IP real
// ──────────────────────────────────────────
export function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-vercel-forwarded-for") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

// ──────────────────────────────────────────
// Registro de evento de seguridad
// ──────────────────────────────────────────
async function hashIpForLog(ip: string): Promise<string> {
  if (ip === "unknown") return "unknown";
  // Huella con clave secreta (no un SHA-256 simple, que se invierte por fuerza bruta).
  return huella(ip, "evento", 16);
}

export async function registrarEvento(
  tipo: TipoEvento,
  ip: string,
  ruta?: string,
  detalles?: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.eventoSeguridad.create({
      data: {
        tipo,
        ip: await hashIpForLog(ip),
        ruta: ruta ?? null,
        detalles: detalles ? JSON.stringify(detalles) : null,
      },
    });
  } catch {
    // El logging nunca debe romper el flujo principal
  }
}

// ──────────────────────────────────────────
// Rate limiting persistente en DB
// Devuelve { permitido, bloqueado, contador }
// ──────────────────────────────────────────
interface RateLimitConfig {
  maxIntentos: number;
  ventanaMs: number;
  bloqueoMs?: number;
  // fail-close: si la DB cae, rechazar el request (seguro para login/AI)
  // fail-open:  si la DB cae, permitir el request (UX para comentarios/reacciones)
  failBehavior?: "close" | "open";
}

interface RateLimitResult {
  permitido: boolean;
  bloqueado: boolean;
  contador: number;
  resetAt: Date;
  dbError?: boolean;
}

export async function checkRateLimitDb(
  ip: string,
  ruta: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  // El primer argumento puede ser una IP o un correo (límites por comprador). En la
  // base de datos NUNCA se guarda en claro: la clave lleva una huella con secreto.
  const ahora = new Date();
  const failBehavior = config.failBehavior ?? "open";

  try {
    const clave = `${await huella(ip, "limite")}:${ruta}`;
    limpiezaOportunista();
    const finVentana = new Date(ahora.getTime() + config.ventanaMs);
    const finBloqueo = config.bloqueoMs ? new Date(ahora.getTime() + config.bloqueoMs) : null;
    const estaBloqueado = (r: { bloqueadoHasta: Date | null }) => !!r.bloqueadoHasta && r.bloqueadoHasta > ahora;

    // Primero se suma (la base lo hace de a una petición) y se decide con el número que devuelve.
    // Leer el contador y escribirlo después deja pasar a todas las que llegan a la vez.
    const sumar = () =>
      prisma.rateLimitDb.upsert({
        where: { clave },
        create: { clave, contador: 1, resetAt: finVentana },
        update: { contador: { increment: 1 } },
      });
    let registro = await sumar();

    // Plazo vencido: la condición hace que solo una petición lo reinicie, y cada una vuelve a contarse.
    if (registro.resetAt < ahora && !estaBloqueado(registro)) {
      await prisma.rateLimitDb.updateMany({
        where: { clave, resetAt: { lt: ahora } },
        data: { contador: 0, resetAt: finVentana, bloqueadoHasta: null },
      });
      registro = await sumar();
    }

    if (registro.contador > config.maxIntentos && finBloqueo && !estaBloqueado(registro)) {
      registro = await prisma.rateLimitDb.update({ where: { clave }, data: { bloqueadoHasta: finBloqueo } });
    }

    const bloqueado = estaBloqueado(registro) || registro.contador > config.maxIntentos;
    return {
      permitido: !bloqueado,
      bloqueado,
      contador: registro.contador,
      resetAt: estaBloqueado(registro) ? registro.bloqueadoHasta! : registro.resetAt,
    };
  } catch {
    // fail-close: rechazar si DB no disponible (rutas críticas: login, AI)
    // fail-open: permitir si DB no disponible (rutas no críticas: comentarios)
    const permitido = failBehavior === "open";
    return {
      permitido,
      bloqueado: !permitido,
      contador: 0,
      resetAt: new Date(ahora.getTime() + config.ventanaMs),
      dbError: true,
    };
  }
}

// ──────────────────────────────────────────
// Sanitización de texto de usuario
// ──────────────────────────────────────────
export function sanitizarTexto(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;")
    .trim();
}

// ──────────────────────────────────────────
// Detección de bots / scanners por User-Agent
// Fuente única de verdad — importada también por proxy.ts
// ──────────────────────────────────────────
export const BOT_UA_PATTERNS = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /zgrab/i,
  /nuclei/i,
  /hydra/i,
  /metasploit/i,
  /burpsuite/i,
  /dirbuster/i,
  /gobuster/i,
  /wfuzz/i,
  /acunetix/i,
  /nessus/i,
  /openvas/i,
  /go-http-client/i,
  /libwww-perl/i,
  /scrapy/i,
  /httpclient/i,
  /java\/[0-9]/i,
  /zgrab/i,
  /zmeu/i,
  /harvest/i,
  /grab/i,
  // Navegadores headless y automatización
  /HeadlessChrome/i,
  /PhantomJS/i,
  /Selenium/i,
  /WebDriver/i,
  /puppeteer/i,
  /playwright/i,
];

export const SCAN_PATHS = [
  "/wp-admin",
  "/wp-login",
  "/wp-content",
  "/.env",
  "/phpinfo",
  "/admin.php",
  "/.git",
  "/shell",
  "/cmd",
  "/eval",
  "/xmlrpc",
  "/.htaccess",
  "/config.php",
  "/web.config",
  "/etc/passwd",
  "/actuator",
  "/console",
  "/.aws",
  "/.ssh",
  "/.well-known/evil",
  "/phpmyadmin",
  // Paths adicionales de reconocimiento
  "/.git/config",
  "/.git/head",
  "/env.js",
  "/config/database",
  "/server-status",
  "/.svn",
  "/debug",
  "/telescope",
  "/horizon",
  "/api/env",
  "/api/.env",
  "/server-info",
  "/elmah.axd",
  "/trace.axd",
  // Descubrimiento de agentes IA (MCP/UCP/agent cards) — no exponemos ninguno.
  "/.well-known/mcp",
  "/.well-known/agent.json",
  "/.well-known/agent-card.json",
  "/.well-known/ucp",
  "/meta.json",
  "/agent.json",
];

export function esBot(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return BOT_UA_PATTERNS.some((p) => p.test(userAgent));
}

export function esScanPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  // Rutas con backslash (crudo o URL-encoded como %5c) — nunca son legítimas
  // en nuestro App Router y Next.js las convierte en Cannot find module,
  // gastando una invocación serverless por request.
  if (lower.includes("\\") || lower.includes("%5c")) return true;
  // Usar coincidencia exacta o prefijo con separador para evitar
  // falsos positivos en rutas legítimas que contienen la cadena
  // (ej: /publicaciones/evaluacion contiene /eval pero NO es un scan path)
  return SCAN_PATHS.some(
    (p) => lower === p || lower.startsWith(p + "/") || lower.startsWith(p + "?")
  );
}

// ──────────────────────────────────────────
// Limpieza de datos con plazo de conservación
// Plazos (los mismos que declara /privacidad):
//   · límites de uso (RateLimitDb)            → ~1 hora tras vencer la ventana
//   · eventos de seguridad                    → 30 días
//   · huella de IP en las vistas              → > 24 horas (solo hace falta 4 h para
//                                               no contar dos veces la misma vista;
//                                               los conteos por país/dispositivo se conservan)
//   · huella de IP en solicitudes de cotización → 30 días
//   · correos del boletín SIN confirmar         → 30 días (se borra la fila; quien quiera,
//                                                 vuelve a suscribirse)
//   · sesiones de administración vencidas       → 7 días tras vencer (solo mantenimiento)
//   · eventos de webhook ya procesados          → 90 días (PayPal reintenta en días, no meses)
// La ejecuta el cron diario y, de respaldo, cualquier instancia con tráfico (1 vez cada
// 6 horas), para que el plazo se cumpla aunque el cron esté inactivo.
// ──────────────────────────────────────────
export async function limpiarDatosVencidos(): Promise<void> {
  const hora = 60 * 60 * 1000;
  const ahora = Date.now();
  const hace = (ms: number) => new Date(ahora - ms);
  const tareas = [
    prisma.rateLimitDb.deleteMany({ where: { resetAt: { lt: hace(hora) } } }),
    prisma.eventoSeguridad.deleteMany({ where: { creadoAt: { lt: hace(30 * 24 * hora) } } }),
    prisma.vistaPublicacion.updateMany({ where: { ipHash: { not: null }, creadoAt: { lt: hace(24 * hora) } }, data: { ipHash: null } }),
    prisma.vistaRecurso.updateMany({ where: { ipHash: { not: null }, creadoAt: { lt: hace(24 * hora) } }, data: { ipHash: null } }),
    prisma.vistaComic.updateMany({ where: { ipHash: { not: null }, creadoAt: { lt: hace(24 * hora) } }, data: { ipHash: null } }),
    prisma.solicitudCotizacion.updateMany({ where: { ipHash: { not: null }, creadoAt: { lt: hace(30 * 24 * hora) } }, data: { ipHash: null } }),
    // Solo PENDING: quien confirmó (ACTIVE) o se dio de baja (UNSUBSCRIBED) se conserva
    // según el aviso de privacidad. Un correo que nunca confirmó no tiene motivo para quedarse.
    prisma.subscription.deleteMany({ where: { status: "PENDING", creadoAt: { lt: hace(30 * 24 * hora) } } }),
    prisma.sesionAdmin.deleteMany({ where: { expiraAt: { lt: hace(7 * 24 * hora) } } }),
    prisma.webhookEventoProcesado.deleteMany({ where: { procesadoAt: { lt: hace(90 * 24 * hora) } } }),
  ];
  // Cada tarea es independiente: que una falle no impide las demás.
  await Promise.allSettled(tareas);
}

let ultimaLimpieza = 0;
function limpiezaOportunista(): void {
  const ahora = Date.now();
  if (ahora - ultimaLimpieza < 6 * 60 * 60 * 1000) return;
  ultimaLimpieza = ahora;
  void limpiarDatosVencidos().catch(() => {});
}
