import { canonicalUrl } from "@/lib/seo";

// Las portadas de los libros comparten almacén con los PDF, y ese almacén es privado: se muestran
// a través de /portadas/[archivo], que solo entrega imágenes de esa carpeta. En la base se sigue
// guardando la dirección original, que identifica al archivo.
export function urlPortada<T extends string | null | undefined>(url: T): T | string {
  const archivo = url?.match(/\/storage\/v1\/object\/public\/libros\/portadas\/([\w.-]+)$/)?.[1];
  return archivo ? `/portadas/${archivo}` : url;
}

/** Para redes sociales y datos estructurados, que necesitan la dirección completa. */
export function portadaAbsoluta(url: string | null): string | null {
  const ruta = urlPortada(url);
  return ruta?.startsWith("/") ? canonicalUrl(ruta) : ruta;
}
