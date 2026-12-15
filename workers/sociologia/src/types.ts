// ─────────────────────────────────────────────────────────────
// Tipos del Worker — alineados con la D1 real (tabla: documentos)
// ─────────────────────────────────────────────────────────────

export interface Env {
  AI: Ai;
  DB: D1Database;
  RATE_LIMIT: KVNamespace;          // KV namespace binding real
  // ── Secretos (transición desde ADMIN_SECRET único) ─────────────
  // Si la variable específica no está configurada, el código cae a
  // ADMIN_SECRET legacy. Permite migración gradual sin downtime.
  ADMIN_SECRET?: string;            // legacy — fallback para todos los usos
  SESSION_SIGNING_SECRET?: string;  // valida token premium vía HMAC (chat IA + embed)
  D1_SYNC_SECRET?: string;          // autentica endpoints /sync y /telemetria
  VECTORIZE?: VectorizeIndex;       // índice por documento (método anterior)
  VECTORIZE_FRAG?: VectorizeIndex;  // índice por FRAGMENTOS (pasajes) — recuperación actual
}

// ── Request / Response (backward-compatible con v1) ───────────

// Contextos válidos del sitio (whitelist estricta — cualquier otro valor
// se normaliza a "general"). NUNCA aceptar contexto arbitrario del cliente.
export type ContextoSitio =
  | "general"      // default, cualquier página sin contexto específico
  | "home"         // portada
  | "publicacion"  // /publicaciones/[slug] — referenciar artículos
  | "libro"        // /libros[/slug] — sugerir libros premium relacionados
  | "donacion";    // /donar — invitar a apoyar cuando aplique

export const CONTEXTOS_VALIDOS: readonly ContextoSitio[] = [
  "general", "home", "publicacion", "libro", "donacion",
] as const;

export interface WorkerResponse {
  respuesta?: string;
  fuentes?: string[];           // títulos de documentos (compat v1)
  error?: string;
  mensaje?: string;
  restantes?: number;
  esPremium?: boolean;
  traceId?: string;
  confianza?: "alta" | "media" | "baja";
  advertencia?: string;
}

// ── Documento recuperado de D1 ────────────────────────────────

export interface DocumentoRecuperado {
  id: number;
  titulo: string;
  slug: string;
  texto: string;
  tipo: string;
  palabras: string;
  fuente: string;
  score: number;
  via: "fts" | "like" | "vector" | "hibrido"; // cómo fue recuperado
}

// ── Rate limit ────────────────────────────────────────────────

export interface RateLimitResult {
  permitido: boolean;
  restantes: number;
  resetAt: number;
  dbError?: boolean;
}

// ── Seguridad ─────────────────────────────────────────────────

export interface AnalisisInyeccion {
  riesgo: "alto" | "medio" | "bajo";
  score: number;
  patrones: string[];
  accion: "bloquear" | "revisar" | "permitir";
}

// ── Telemetría ────────────────────────────────────────────────

export interface TelemetriaEvento {
  traceId: string;
  tipo: string;
  timestamp: number;
  duracionMs?: number;
  tokensEntrada?: number;
  tokensSalida?: number;
  docsRecuperados?: number;
  scoreConfianza?: number;
  scoreInyeccion?: number;
  groundingRatio?: number;
  modelId?: string;
  viaRetrieval?: string;
  errorMsg?: string;
}
