// Cliente server-side para sincronizar artículos publicados hacia D1 del Worker.
// Se llama tras PUT en admin/publicaciones/[id] — fallo no bloquea la respuesta.
import { createHmac } from "crypto";
import { d1SyncSecret } from "@/lib/secrets";
import { fetchConTimeout } from "@/lib/timeout";
import { quitarImagenesMarkdown } from "@/lib/markdownSeguro";

const WORKER_URL = (() => {
  const url = process.env.WORKER_URL;
  if (!url) {
    console.warn("[d1sync] WORKER_URL no configurada — usando fallback hardcoded. Configúrala en Vercel.");
    return "https://sociologia.raul-dubon95.workers.dev";
  }
  return url;
})();
const SYNC_MESSAGE = "d1-sync-v1";

export interface SyncPayload {
  slug: string;
  titulo: string;
  contenido: string;
  resumen?: string;
  etiquetas?: string[];
  categoria?: string;
  /**
   * Artículo de pago. Su texto NUNCA debe entrar al corpus del asistente de IA
   * (podría resumirlo/citarlo gratis a cualquier visitante). Si es true, un
   * "upsert" se convierte en "delete": además purga lo que ya estuviera en D1.
   */
  esPremium?: boolean;
}

/**
 * Devuelve true si el Worker confirmó la operación. Los llamadores que no lo
 * necesitan pueden ignorar el resultado (el fallo nunca lanza ni bloquea).
 */
export async function syncPublicacionToD1(
  payload: SyncPayload,
  requestedAction: "upsert" | "delete",
  timeoutMs = 8_000
): Promise<boolean> {
  const secret = d1SyncSecret();
  if (!secret) return false;

  // Regla central (auditoría dic-2026): lo premium no se indexa, y si ya
  // estaba indexado se retira. Está aquí y no en cada llamador para que
  // ninguna ruta pueda olvidarla.
  const action: "upsert" | "delete" =
    requestedAction === "upsert" && payload.esPremium ? "delete" : requestedAction;

  const syncToken = createHmac("sha256", secret).update(SYNC_MESSAGE).digest("hex");
  const fuente = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/publicaciones/${payload.slug}`;

  const body = {
    action,
    slug: payload.slug,
    titulo: payload.titulo,
    contenido: quitarImagenesMarkdown(payload.contenido),
    etiquetas: payload.etiquetas?.join(" "),
    categoria: payload.categoria,
    fuente,
  };

  try {
    const res = await fetchConTimeout(`${WORKER_URL}/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sync-Token": syncToken,
      },
      body: JSON.stringify(body),
    }, timeoutMs);
    if (!res.ok) console.error("[d1sync] El Worker respondió", res.status, "para", payload.slug);
    return res.ok;
  } catch {
    console.error("[d1sync] No se pudo sincronizar a D1:", payload.slug, action);
    return false;
  }
}
