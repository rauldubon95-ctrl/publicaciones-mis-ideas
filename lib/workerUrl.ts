// URL base del Worker de IA.
//
// Sale ÚNICAMENTE de la variable de entorno `WORKER_URL` (en Vercel). No hay URL
// de respaldo en el código: así el repositorio público no lleva ningún
// identificador de la infraestructura. Si la variable falta o es inválida, esta
// función devuelve `null` y cada llamador degrada con un aviso claro (el chat
// responde «no disponible», la sincronización devuelve false, el chequeo de
// salud marca el Worker como caído) en lugar de romperse a ciegas.
export function workerUrl(): string | null {
  const raw = process.env.WORKER_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const esLocal = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && esLocal)) return null;
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}
