// Lee el JSON que llega a una ruta pública. Devuelve `null` si no es un objeto (un `null`, una lista o
// un número son JSON válido, pero no un formulario) y limpia lo que PostgreSQL no admite en un texto: el
// carácter nulo y los caracteres Unicode a medias. Los campos siguen siendo `unknown`: cada ruta comprueba el tipo de los suyos.
export async function leerCuerpo(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const dato: unknown = JSON.parse(await req.text(), (_, v) => (typeof v === "string" ? v.replaceAll("\0", "").toWellFormed() : v));
    return dato !== null && typeof dato === "object" && !Array.isArray(dato) ? (dato as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
