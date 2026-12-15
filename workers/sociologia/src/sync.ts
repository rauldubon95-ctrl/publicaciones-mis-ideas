// ─────────────────────────────────────────────────────────────
// Sync endpoint: POST /sync — sincroniza artículos Supabase → D1
// Autenticado con HMAC(ADMIN_SECRET, "d1-sync-v1")
// ─────────────────────────────────────────────────────────────
import type { Env } from "./types";
import { normalizarTexto, fragmentar, MAX_TEXTO_DOCUMENTO } from "./fragmentos";
import { guardarFragmentos, borrarFragmentos, actualizarTituloFragmentos } from "./indice-fragmentos";

const SYNC_MESSAGE = "d1-sync-v1";
// Por encima de este número de fragmentos, /sync no los crea en línea (ver sincronizarFragmentos).
const MAX_FRAGMENTOS_EN_LINEA = 150;

interface SyncBody {
  action: "upsert" | "delete";
  slug: string;
  titulo?: string;
  contenido?: string;
  etiquetas?: string;
  categoria?: string;
  fuente?: string;
}

export async function handleSyncRequest(
  request: Request,
  env: Env
): Promise<Response> {
  const secret = env.D1_SYNC_SECRET ?? env.ADMIN_SECRET;
  if (!secret) {
    return jsonResp({ error: "No configurado" }, 500);
  }

  const syncToken = request.headers.get("X-Sync-Token");
  const esperado = await computarHmac(secret, SYNC_MESSAGE);

  if (!syncToken || !constantTimeEqual(syncToken, esperado)) {
    return jsonResp({ error: "No autorizado" }, 401);
  }

  let body: SyncBody;
  try {
    body = (await request.json()) as SyncBody;
  } catch {
    return jsonResp({ error: "Solicitud inválida" }, 400);
  }

  const { action, slug, titulo, contenido, etiquetas, categoria, fuente } = body;

  if (!action || !slug) {
    return jsonResp({ error: "action y slug son requeridos" }, 400);
  }

  // Texto plano CONSERVANDO párrafos (antes se colapsaban todos los saltos de línea)
  // y sin el tope de 50 000 caracteres: los textos largos se fragmentan completos.
  const texto = contenido
    ? normalizarTexto(contenido).slice(0, MAX_TEXTO_DOCUMENTO)
    : "";
  // Enriquecer palabras con titulo + primeras ~500 chars del texto + etiquetas + categoria.
  // Antes solo incluía etiquetas y categoria, dejando artículos sincronizados
  // (tipo='publicacion') invisibles al LIKE fallback en retrieval.
  const palabrasTexto = texto
    ? texto.slice(0, 500)
        .toLowerCase()
        .replace(/[^a-záéíóúüñ0-9\s]/gi, " ")
        .split(/\s+/)
        .filter((p) => p.length >= 3)
        .filter((p, i, arr) => arr.indexOf(p) === i) // dedup
        .slice(0, 40)
        .join(" ")
    : "";
  const palabras = [titulo, etiquetas, categoria, palabrasTexto].filter(Boolean).join(" ");

  try {
    if (action === "delete") {
      return await eliminarDocumento(slug, env);
    }
    if (action === "upsert") {
      if (!titulo || !texto) {
        return jsonResp({ error: "titulo y contenido requeridos para upsert" }, 400);
      }
      return await upsertDocumento(
        { slug, titulo, texto, palabras, fuente: fuente ?? "" },
        env
      );
    }
    return jsonResp({ error: "action debe ser 'upsert' o 'delete'" }, 400);
  } catch (err) {
    return jsonResp({ error: "Error de base de datos", detail: String(err) }, 500);
  }
}

async function upsertDocumento(
  doc: { slug: string; titulo: string; texto: string; palabras: string; fuente: string },
  env: Env
): Promise<Response> {
  const existing = await env.DB.prepare(
    "SELECT id, texto FROM documentos WHERE slug = ? AND tipo = 'publicacion'"
  )
    .bind(doc.slug)
    .first<{ id: number; texto: string }>();

  // El índice de texto de `documentos` lo mantienen los triggers documentos_ai/au/ad:
  // ya no hace falta «rebuild» tras cada artículo (era lento y redundante).
  if (existing) {
    const mismoTexto = existing.texto === doc.texto;
    await env.DB.prepare(
      "UPDATE documentos SET titulo = ?, texto = ?, palabras = ?, fuente = ? WHERE id = ?"
    )
      .bind(doc.titulo, doc.texto, doc.palabras, doc.fuente, existing.id)
      .run();
    const frag = await sincronizarFragmentos(existing.id, doc.titulo, doc.texto, mismoTexto, env);
    return jsonResp({ ok: true, action: "updated", id: existing.id, ...frag }, 200);
  }

  const result = await env.DB.prepare(
    "INSERT INTO documentos (titulo, slug, texto, tipo, palabras, fuente) VALUES (?, ?, ?, 'publicacion', ?, ?)"
  )
    .bind(doc.titulo, doc.slug, doc.texto, doc.palabras, doc.fuente)
    .run();
  const id = Number(result.meta.last_row_id);
  const frag = await sincronizarFragmentos(id, doc.titulo, doc.texto, false, env);
  return jsonResp({ ok: true, action: "inserted", id, ...frag }, 201);
}

// Rehace los fragmentos del documento SOLO si el texto cambió (así «Sincronizar todo»
// repetido no obliga a volver a vectorizar lo que no se tocó). Un fallo aquí no
// debe impedir que el artículo quede guardado: se informa y el /embed lo repara.
async function sincronizarFragmentos(
  docId: number,
  titulo: string,
  texto: string,
  textoSinCambios: boolean,
  env: Env
): Promise<{ fragmentos?: number; fragmentos_diferidos?: number; fragmentos_error?: string }> {
  try {
    if (textoSinCambios) {
      const hay = await env.DB.prepare("SELECT COUNT(*) n FROM fragmentos WHERE doc_id = ?").bind(docId).first<{ n: number }>();
      if ((hay?.n ?? 0) > 0) {
        await actualizarTituloFragmentos(docId, titulo, env);
        return { fragmentos: hay?.n ?? 0 };
      }
    }
    const frags = fragmentar(texto);
    if (frags.length > MAX_FRAGMENTOS_EN_LINEA) {
      // Texto enorme: no se fragmenta dentro de /sync (el cliente espera pocos segundos).
      // Se quitan los fragmentos viejos y /embed (autorreparable) hace el resto.
      await borrarFragmentos(docId, env);
      return { fragmentos: 0, fragmentos_diferidos: frags.length };
    }
    const n = await guardarFragmentos(docId, titulo, frags, env);
    return { fragmentos: n };
  } catch (err) {
    return { fragmentos_error: String(err).slice(0, 200) };
  }
}

async function eliminarDocumento(slug: string, env: Env): Promise<Response> {
  const existing = await env.DB.prepare(
    "SELECT id FROM documentos WHERE slug = ? AND tipo = 'publicacion'"
  )
    .bind(slug)
    .first<{ id: number }>();

  if (!existing) {
    return jsonResp({ ok: true, action: "not_found" }, 200);
  }

  await borrarFragmentos(existing.id, env).catch(() => 0);
  await env.DB.prepare("DELETE FROM documentos WHERE id = ?")
    .bind(existing.id)
    .run();

  return jsonResp({ ok: true, action: "deleted", id: existing.id }, 200);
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

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResp(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
