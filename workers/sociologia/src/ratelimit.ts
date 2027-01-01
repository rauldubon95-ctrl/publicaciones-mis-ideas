// ─────────────────────────────────────────────────────────────
// Rate limiting via Cloudflare KV (RATE_LIMIT namespace)
// Compatible con el formato de clave del Worker v1
// ─────────────────────────────────────────────────────────────
import type { Env, RateLimitResult } from "./types";
import { constantTimeEqual, hmacHex } from "./telemetry";

const LIMITE_GRATIS = 5;
const VENTANA_HORAS = 24;

export async function checkRateLimit(
  ip: string,
  env: Env
): Promise<RateLimitResult> {
  const fecha = new Date().toISOString().slice(0, 10);
  // La dirección nunca se guarda en claro: la clave lleva una huella con secreto.
  const huella = (await hmacHex(`huella-v1:${env.SESSION_SIGNING_SECRET ?? ""}`, `limite:${ip}`)).slice(0, 32);
  const clave = `rl:${huella}:${fecha}`;
  const ahora = Date.now();
  const resetAt = ahora + VENTANA_HORAS * 3600 * 1000;

  try {
    const raw = await env.RATE_LIMIT.get(clave);
    const contador = raw ? parseInt(raw, 10) : 0;

    if (contador >= LIMITE_GRATIS) {
      return { permitido: false, restantes: 0, resetAt };
    }

    await env.RATE_LIMIT.put(clave, String(contador + 1), {
      expirationTtl: VENTANA_HORAS * 3600,
    });

    return {
      permitido: true,
      restantes: LIMITE_GRATIS - contador - 1,
      resetAt,
    };
  } catch {
    // KV caído: fail-close para el asistente AI
    return { permitido: false, restantes: 0, resetAt, dbError: true };
  }
}

// El sitio cuenta las consultas de cada visitante antes de llamar (app/api/chat/route.ts) y lo dice con
// esta firma. Desde aquí todas las del sitio llegan con la dirección de Vercel: contarlas por
// dirección haría que un visitante gastara las consultas de los demás.
export async function vieneDelSitio(request: Request, env: Env): Promise<boolean> {
  const firma = request.headers.get("X-Sitio");
  if (!firma || !env.D1_SYNC_SECRET) return false;
  return constantTimeEqual(firma, await hmacHex(env.D1_SYNC_SECRET, "chat-sitio-v1"));
}

// Valida el token premium del autor: "{hmac}.{jti}.{exp}".
//
// - El HMAC firma "premium-bypass-v1:{jti}:{exp}" con SESSION_SIGNING_SECRET.
// - `exp` (ms epoch) va DENTRO de lo firmado, así que no se puede alargar.
// - Se aceptan únicamente tokens con expiración. Ya no existen las vías heredadas
//   (HMAC estático permanente ni token maestro guardado en KV): un token
//   filtrado que no caduca nunca era justo lo que la expiración quería evitar.
// - Sin SESSION_SIGNING_SECRET se rechaza todo (falla cerrado).
export async function validarTokenPremium(
  token: string | null,
  env: Env
): Promise<boolean> {
  if (!token) return false;

  const signingSecret = env.SESSION_SIGNING_SECRET;
  if (!signingSecret) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [hmac, jti, expStr] = parts;
  const exp = parseInt(expStr, 10);
  if (isNaN(exp) || Date.now() > exp) return false;

  try {
    const expected = await computarHmac(signingSecret, `premium-bypass-v1:${jti}:${exp}`);
    if (hmac.length !== expected.length) return false;
    // Comparación en tiempo constante.
    let diff = 0;
    for (let i = 0; i < hmac.length; i++) {
      diff |= hmac.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

async function computarHmac(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const LIMITE_GLOBAL_RPM = 200;

export async function checkGlobalRateLimit(env: Env): Promise<boolean> {
  const minuto = new Date().toISOString().slice(0, 16);
  const clave = `global:rpm:${minuto}`;
  try {
    const raw = await env.RATE_LIMIT.get(clave);
    const contador = raw ? parseInt(raw, 10) : 0;
    if (contador >= LIMITE_GLOBAL_RPM) return false;
    await env.RATE_LIMIT.put(clave, String(contador + 1), { expirationTtl: 70 });
    return true;
  } catch {
    // fail-close: si KV cae bajo un DDoS es precisamente cuando más
    // se necesita el límite global. Preferimos rechazar que no proteger.
    return false;
  }
}

export function contarTokens(texto: string): number {
  return Math.ceil(texto.length / 4);
}
