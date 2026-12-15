// ─────────────────────────────────────────────────────────────
// Retroalimentación del asistente, con consentimiento.
//
// Son dos cosas distintas, con reglas distintas:
//
//  1. VALORACIÓN ANÓNIMA (útil / no útil): solo suma un contador por día. No se
//     guarda texto, ni IP, ni identificador de ningún tipo.
//
//  2. APORTE: la persona acepta EXPRESAMENTE que se guarden su pregunta y la
//     respuesta para mejorar el asistente. Sin `acepto: true` el Worker rechaza
//     la petición y no escribe nada: la regla vive aquí, en el servidor, no solo
//     en la interfaz. Se guarda sin IP, sin nombre y sin correo; con fecha de
//     caducidad; y la persona recibe un código con el que puede borrarlo cuando
//     quiera. Antes de guardar se tachan correos, teléfonos y DUI.
//
// Los aportes son material de REVISIÓN HUMANA: nunca alimentan al modelo ni al
// índice de forma automática.
// ─────────────────────────────────────────────────────────────
import type { Env } from "./types";
import { CONTEXTOS_VALIDOS } from "./types";
import { hmacHex, constantTimeEqual } from "./telemetry";

/** Cuánto se conserva un aporte. Debe coincidir con lo que dice el aviso de privacidad. */
export const RETENCION_APORTES_DIAS = 180;
export const MAX_PREGUNTA = 1500;
export const MAX_RESPUESTA = 6000;
export const MAX_COMENTARIO = 500;
const MAX_CUERPO = 20_000;
const MAX_APORTES_VIGENTES = 2000;
const LIMITE_GLOBAL_POR_MINUTO = 60;
const DIA_MS = 24 * 3600 * 1000;

export type Valor = "util" | "no_util";

// ── Esquema (aditivo e idempotente) ──────────────────────────

const DDL = [
  `CREATE TABLE IF NOT EXISTS aportes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     codigo_hash TEXT NOT NULL UNIQUE,
     creado_at INTEGER NOT NULL,
     expira_at INTEGER NOT NULL,
     valor TEXT NOT NULL,
     contexto TEXT,
     pregunta TEXT NOT NULL,
     respuesta TEXT NOT NULL,
     comentario TEXT,
     aviso_version TEXT NOT NULL,
     revisado INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS idx_aportes_expira ON aportes(expira_at)`,
  `CREATE TABLE IF NOT EXISTS valoraciones (
     dia TEXT NOT NULL,
     valor TEXT NOT NULL,
     n INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (dia, valor)
   )`,
];

let esquemaListo = false;
async function asegurarEsquema(env: Env): Promise<void> {
  if (esquemaListo) return;
  await env.DB.batch(DDL.map((sql) => env.DB.prepare(sql)));
  esquemaListo = true;
}

// ── Funciones puras (se prueban sin Worker) ──────────────────

export function esValor(v: unknown): v is Valor {
  return v === "util" || v === "no_util";
}

const RE_CORREO = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const RE_DUI = /(?<!\d)\d{8}-\d(?!\d)/g;
// +503 y 8 dígitos juntos, o prefijo opcional y grupos 4-4 separados por espacio o guion.
const RE_TELEFONO =
  /(?<![\w.])(?:\+\d{3}[\s-]?\d{8}|(?:\+\d{3}[\s-]?)?\d{4}[\s-]\d{4})(?![\w])/g;
// Tarjeta: cuatro grupos de 4 dígitos (el último puede tener 3-4).
const RE_TARJETA = /(?<!\d)\d{4}([ -])\d{4}\1\d{4}\1\d{3,4}(?!\d)/g;

const esAnio = (g: string) => /^(?:1[5-9]|20)\d{2}$/.test(g);

/**
 * Tacha datos personales evidentes antes de guardar un aporte. Es una red de
 * seguridad, no una garantía: no detecta nombres. Por eso el aviso pide además
 * no escribir datos personales. Respeta los rangos de años («1980-1992»), muy
 * comunes en textos de ciencias sociales.
 */
export function redactarDatosPersonales(texto: string): string {
  return texto
    .replace(RE_CORREO, "[correo]")
    .replace(RE_DUI, "[DUI]")
    .replace(RE_TARJETA, (m) => {
      const grupos = m.split(/[ -]/);
      return grupos.every(esAnio) ? m : "[tarjeta]";
    })
    .replace(RE_TELEFONO, (m) => {
      const grupos = m.split(/[\s-]/).filter(Boolean);
      return grupos.length === 2 && grupos.every(esAnio) ? m : "[teléfono]";
    });
}

/** Quita caracteres de control (menos el salto de línea), recorta y limita el largo. */
export function limpiarTexto(valor: unknown, max: number): string {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);
}

// Alfabeto de Crockford (sin I, L, O, U): evita confusiones al copiar el código.
const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LARGO_CODIGO = 12;

/** Código legible con 60 bits de azar, p. ej. `7KQ2-M9XD-4TPA`. */
export function generarCodigo(): string {
  const bytes = new Uint8Array(LARGO_CODIGO);
  crypto.getRandomValues(bytes);
  // 32 divide a 256, así que `& 31` no introduce sesgo.
  const chars = Array.from(bytes, (b) => ALFABETO[b & 31]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Normaliza lo que la persona escribe: mayúsculas, sin guiones ni espacios, O→0, I/L→1. */
export function normalizarCodigo(entrada: unknown): string | null {
  if (typeof entrada !== "string") return null;
  const limpio = entrada
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return new RegExp(`^[${ALFABETO}]{${LARGO_CODIGO}}$`).test(limpio) ? limpio : null;
}

async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface AporteValidado {
  valor: Valor;
  contexto: string;
  pregunta: string;
  respuesta: string;
  comentario: string | null;
  avisoVersion: string;
}

/** Valida el cuerpo de un aporte. Sin consentimiento expreso devuelve error y no hay nada que guardar. */
export function validarAporte(
  body: unknown
): { ok: true; aporte: AporteValidado } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Solicitud inválida" };
  const b = body as Record<string, unknown>;

  if (b.acepto !== true) {
    return { ok: false, error: "Falta tu consentimiento expreso para guardar el aporte." };
  }
  if (typeof b.avisoVersion !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.avisoVersion)) {
    return { ok: false, error: "Falta la versión del aviso de privacidad aceptado." };
  }
  if (!esValor(b.valor)) return { ok: false, error: "Valoración inválida" };

  const pregunta = limpiarTexto(b.pregunta, MAX_PREGUNTA);
  const respuesta = limpiarTexto(b.respuesta, MAX_RESPUESTA);
  if (pregunta.length < 3) return { ok: false, error: "La pregunta es muy corta" };
  if (respuesta.length < 1) return { ok: false, error: "Falta la respuesta" };

  const comentarioLimpio = limpiarTexto(b.comentario, MAX_COMENTARIO);
  const contexto =
    typeof b.contexto === "string" && (CONTEXTOS_VALIDOS as readonly string[]).includes(b.contexto)
      ? b.contexto
      : "general";

  return {
    ok: true,
    aporte: {
      valor: b.valor,
      contexto,
      pregunta: redactarDatosPersonales(pregunta),
      respuesta: redactarDatosPersonales(respuesta),
      comentario: comentarioLimpio ? redactarDatosPersonales(comentarioLimpio) : null,
      avisoVersion: b.avisoVersion,
    },
  };
}

// ── Utilidades de transporte ─────────────────────────────────

function json(data: unknown, status: number, CORS: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function leerJson(request: Request): Promise<unknown | null> {
  try {
    const raw = await request.text();
    if (raw.length > MAX_CUERPO) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Tope global por minuto (protege D1 ante abuso). Falla cerrado, igual que el resto. */
async function dentroDelLimite(env: Env): Promise<boolean> {
  const minuto = new Date().toISOString().slice(0, 16);
  const clave = `global:fb:${minuto}`;
  try {
    const raw = await env.RATE_LIMIT.get(clave);
    const n = raw ? parseInt(raw, 10) : 0;
    if (n >= LIMITE_GLOBAL_POR_MINUTO) return false;
    await env.RATE_LIMIT.put(clave, String(n + 1), { expirationTtl: 70 });
    return true;
  } catch {
    return false;
  }
}

// ── Endpoints públicos (llamados desde el proxy de Next) ─────

/** POST /feedback — solo suma un contador. No guarda nada que identifique o describa a nadie. */
export async function handleValoracion(
  request: Request,
  env: Env,
  CORS: Record<string, string>
): Promise<Response> {
  const body = await leerJson(request);
  if (typeof body !== "object" || body === null || !esValor((body as { valor?: unknown }).valor)) {
    return json({ error: "Valoración inválida" }, 400, CORS);
  }
  if (!(await dentroDelLimite(env))) {
    return json({ error: "Demasiadas solicitudes. Inténtalo en un minuto." }, 429, CORS);
  }
  try {
    await asegurarEsquema(env);
    const dia = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO valoraciones (dia, valor, n) VALUES (?1, ?2, 1)
       ON CONFLICT(dia, valor) DO UPDATE SET n = n + 1`
    )
      .bind(dia, (body as { valor: Valor }).valor)
      .run();
    return json({ ok: true }, 200, CORS);
  } catch {
    return json({ error: "No se pudo registrar la valoración." }, 500, CORS);
  }
}

/** POST /feedback/aporte — guarda el aporte SOLO si hay consentimiento expreso. */
export async function handleAporte(
  request: Request,
  env: Env,
  CORS: Record<string, string>
): Promise<Response> {
  const body = await leerJson(request);
  const v = validarAporte(body);
  if (!v.ok) return json({ error: v.error }, 400, CORS);

  if (!(await dentroDelLimite(env))) {
    return json({ error: "Demasiadas solicitudes. Inténtalo en un minuto." }, 429, CORS);
  }

  try {
    await asegurarEsquema(env);
    const ahora = Date.now();

    // Limpieza perezosa de lo vencido y tope de aportes vigentes.
    await env.DB.prepare(`DELETE FROM aportes WHERE expira_at < ?1`).bind(ahora).run();
    const cuenta = await env.DB.prepare(`SELECT COUNT(*) AS n FROM aportes`).first<{ n: number }>();
    if ((cuenta?.n ?? 0) >= MAX_APORTES_VIGENTES) {
      return json({ error: "Por ahora no se reciben más aportes." }, 503, CORS);
    }

    const codigo = generarCodigo();
    const hash = await sha256Hex(normalizarCodigo(codigo) as string);
    const expiraAt = ahora + RETENCION_APORTES_DIAS * DIA_MS;
    const a = v.aporte;

    await env.DB.prepare(
      `INSERT INTO aportes
         (codigo_hash, creado_at, expira_at, valor, contexto, pregunta, respuesta, comentario, aviso_version)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
    )
      .bind(hash, ahora, expiraAt, a.valor, a.contexto, a.pregunta, a.respuesta, a.comentario, a.avisoVersion)
      .run();

    return json({ ok: true, codigo, expiraAt }, 201, CORS);
  } catch {
    return json({ error: "No se pudo guardar el aporte." }, 500, CORS);
  }
}

/** POST /feedback/borrar — la persona borra su aporte con el código que recibió. */
export async function handleBorrarAporte(
  request: Request,
  env: Env,
  CORS: Record<string, string>
): Promise<Response> {
  const body = await leerJson(request);
  const codigo = normalizarCodigo((body as { codigo?: unknown } | null)?.codigo);
  if (!codigo) return json({ error: "El código no tiene el formato correcto." }, 400, CORS);

  if (!(await dentroDelLimite(env))) {
    return json({ error: "Demasiadas solicitudes. Inténtalo en un minuto." }, 429, CORS);
  }

  try {
    await asegurarEsquema(env);
    const r = await env.DB.prepare(`DELETE FROM aportes WHERE codigo_hash = ?1`)
      .bind(await sha256Hex(codigo))
      .run();
    return json({ ok: true, borrados: r.meta?.changes ?? 0 }, 200, CORS);
  } catch {
    return json({ error: "No se pudo borrar el aporte." }, 500, CORS);
  }
}

// ── Administración (autenticada con X-Sync-Token) ────────────

async function autorizado(request: Request, env: Env): Promise<boolean> {
  const secret = env.D1_SYNC_SECRET;
  if (!secret) return false;
  const token = request.headers.get("X-Sync-Token");
  if (!token) return false;
  return constantTimeEqual(token, await hmacHex(secret, "aportes-v1"));
}

interface FilaAporte {
  id: number;
  creado_at: number;
  expira_at: number;
  valor: string;
  contexto: string | null;
  pregunta: string;
  respuesta: string;
  comentario: string | null;
  aviso_version: string;
  revisado: number;
}

/**
 * GET  /aportes?limite=&antes=&pendientes=1&exportar=1  → lista y resumen
 * POST /aportes  { accion: "borrar" | "revisado", id, revisado? }
 */
export async function handleAportesAdmin(
  request: Request,
  env: Env,
  CORS: Record<string, string>
): Promise<Response> {
  if (!(await autorizado(request, env))) return json({ error: "No autorizado" }, 401, CORS);

  try {
    await asegurarEsquema(env);

    if (request.method === "GET") {
      const url = new URL(request.url);
      const exportar = url.searchParams.get("exportar") === "1";
      const tope = exportar ? MAX_APORTES_VIGENTES : 100;
      const limite = Math.min(Math.max(parseInt(url.searchParams.get("limite") ?? "50", 10) || 50, 1), tope);
      const antesRaw = parseInt(url.searchParams.get("antes") ?? "", 10);
      const antes = Number.isFinite(antesRaw) ? antesRaw : null;
      const soloPendientes = url.searchParams.get("pendientes") === "1" ? 1 : 0;

      const filas = await env.DB.prepare(
        `SELECT id, creado_at, expira_at, valor, contexto, pregunta, respuesta, comentario, aviso_version, revisado
           FROM aportes
          WHERE expira_at >= ?1
            AND (?2 IS NULL OR id < ?2)
            AND (?3 = 0 OR revisado = 0)
          ORDER BY id DESC
          LIMIT ?4`
      )
        .bind(Date.now(), antes, soloPendientes, limite + 1)
        .all<FilaAporte>();

      const lista = filas.results ?? [];
      const hayMas = lista.length > limite;
      const pagina = hayMas ? lista.slice(0, limite) : lista;

      const conteo = await env.DB.prepare(
        `SELECT valor, SUM(n) AS n FROM valoraciones WHERE dia >= date('now', '-30 day') GROUP BY valor`
      ).all<{ valor: string; n: number }>();
      const valoraciones = { util: 0, no_util: 0 };
      for (const f of conteo.results ?? []) {
        if (f.valor === "util" || f.valor === "no_util") valoraciones[f.valor] = f.n;
      }
      const vigentes = await env.DB.prepare(`SELECT COUNT(*) AS n FROM aportes WHERE expira_at >= ?1`)
        .bind(Date.now())
        .first<{ n: number }>();

      return json(
        {
          aportes: pagina.map((f) => ({
            id: f.id,
            creadoAt: f.creado_at,
            expiraAt: f.expira_at,
            valor: f.valor,
            contexto: f.contexto,
            pregunta: f.pregunta,
            respuesta: f.respuesta,
            comentario: f.comentario,
            avisoVersion: f.aviso_version,
            revisado: f.revisado === 1,
          })),
          siguiente: hayMas ? pagina[pagina.length - 1].id : null,
          resumen: { ultimos30dias: valoraciones, aportesVigentes: vigentes?.n ?? 0 },
          retencionDias: RETENCION_APORTES_DIAS,
        },
        200,
        CORS
      );
    }

    if (request.method === "POST") {
      const body = await leerJson(request);
      const b = (body ?? {}) as { accion?: unknown; id?: unknown; revisado?: unknown };
      const id = typeof b.id === "number" && Number.isInteger(b.id) ? b.id : null;
      if (id === null) return json({ error: "Falta el id" }, 400, CORS);

      if (b.accion === "borrar") {
        const r = await env.DB.prepare(`DELETE FROM aportes WHERE id = ?1`).bind(id).run();
        return json({ ok: true, borrados: r.meta?.changes ?? 0 }, 200, CORS);
      }
      if (b.accion === "revisado") {
        await env.DB.prepare(`UPDATE aportes SET revisado = ?2 WHERE id = ?1`)
          .bind(id, b.revisado === false ? 0 : 1)
          .run();
        return json({ ok: true }, 200, CORS);
      }
      return json({ error: "Acción desconocida" }, 400, CORS);
    }

    return json({ error: "Método no permitido" }, 405, CORS);
  } catch {
    return json({ error: "Error al consultar los aportes." }, 500, CORS);
  }
}

// ── Limpieza programada ──────────────────────────────────────

/** Borra los aportes vencidos. Lo ejecuta el cron diario del Worker. */
export async function purgarAportesVencidos(env: Env): Promise<number> {
  try {
    await asegurarEsquema(env);
    const r = await env.DB.prepare(`DELETE FROM aportes WHERE expira_at < ?1`).bind(Date.now()).run();
    return r.meta?.changes ?? 0;
  } catch {
    return 0;
  }
}
