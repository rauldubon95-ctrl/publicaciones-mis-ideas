// ─────────────────────────────────────────────────────────────
// Escritura de fragmentos en D1 (y limpieza de sus vectores).
// Lo usan /sync (al publicar o editar un artículo) y /embed (autorreparación).
// ─────────────────────────────────────────────────────────────
import type { Env } from "./types";
import type { Fragmento } from "./fragmentos";

const LOTE_INSERT = 40;     // sentencias por db.batch()
const LOTE_BORRADO = 500;   // ids por deleteByIds()

/** Borra los fragmentos de un documento y, si puede, sus vectores. */
export async function borrarFragmentos(docId: number, env: Env): Promise<number> {
  const viejos = await env.DB.prepare("SELECT id FROM fragmentos WHERE doc_id = ?")
    .bind(docId)
    .all<{ id: number }>();
  const ids = (viejos.results ?? []).map((r) => r.id);
  if (ids.length) {
    await env.DB.prepare("DELETE FROM fragmentos WHERE doc_id = ?").bind(docId).run();
    if (env.VECTORIZE_FRAG) {
      for (let i = 0; i < ids.length; i += LOTE_BORRADO) {
        // Mejor esfuerzo: un vector huérfano es inofensivo (la recuperación lo descarta
        // si su fragmento ya no existe), pero no queremos que acumule basura.
        await env.VECTORIZE_FRAG
          .deleteByIds(ids.slice(i, i + LOTE_BORRADO).map((id) => `f${id}`))
          .catch(() => undefined);
      }
    }
  }
  return ids.length;
}

/** Reemplaza los fragmentos de un documento. Devuelve cuántos guardó. */
export async function guardarFragmentos(
  docId: number,
  titulo: string,
  fragmentos: Fragmento[],
  env: Env
): Promise<number> {
  await borrarFragmentos(docId, env);
  if (!fragmentos.length) return 0;

  const sentencias = fragmentos.map((f) =>
    env.DB.prepare(
      "INSERT INTO fragmentos (doc_id, orden, titulo, texto, embebido) VALUES (?, ?, ?, ?, 0)"
    ).bind(docId, f.orden, titulo, f.texto)
  );
  for (let i = 0; i < sentencias.length; i += LOTE_INSERT) {
    await env.DB.batch(sentencias.slice(i, i + LOTE_INSERT));
  }
  return fragmentos.length;
}

/** Actualiza el título en todos los fragmentos de un documento (sin rehacerlos). */
export async function actualizarTituloFragmentos(docId: number, titulo: string, env: Env): Promise<void> {
  await env.DB.prepare("UPDATE fragmentos SET titulo = ? WHERE doc_id = ? AND titulo <> ?")
    .bind(titulo, docId, titulo)
    .run();
}
