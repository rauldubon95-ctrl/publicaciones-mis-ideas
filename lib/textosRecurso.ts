// Límites de los textos de un recurso. Los usan la pantalla y el servidor.
export const MAXIMO_TITULO = 200;
export const MAXIMO_DESCRIPCION = 5000;

export function revisarTextos(titulo: string, descripcion: string): { error: string; campo: "titulo" | "descripcion" } | null {
  if (!titulo.trim()) return { error: "Escriba el título.", campo: "titulo" };
  if (titulo.trim().length > MAXIMO_TITULO) return { error: `El título pasa de ${MAXIMO_TITULO} caracteres.`, campo: "titulo" };
  if (!descripcion.trim()) return { error: "Escriba la descripción.", campo: "descripcion" };
  if (descripcion.trim().length > MAXIMO_DESCRIPCION) return { error: `La descripción pasa de ${MAXIMO_DESCRIPCION} caracteres.`, campo: "descripcion" };
  return null;
}
