// lib/subirPaginaComic.ts — se usa en el navegador
// Sube una imagen (o PDF) directo a Supabase con una dirección firmada y la registra como página del cómic.

import type { ClaseImagen } from "@/lib/infografias";

export async function subirPaginaComic(comicId: string, archivo: File, opciones: { caption?: string; reemplazar?: boolean } = {}) {
  const pedir = async (ruta: string, cuerpo: unknown, fallo: string) => {
    const r = await fetch(`/api/admin/comics/${comicId}/${ruta}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(datos.error ?? fallo);
    return datos;
  };

  const { signedUrl, publicUrl } = await pedir("presigned-url", { nombre: archivo.name, tipo: archivo.type }, "No se pudo preparar la subida");
  const subida = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": archivo.type }, body: archivo });
  if (!subida.ok) throw new Error("Error al subir el archivo");
  return pedir("paginas", { imageUrl: publicUrl, ...opciones }, "Error al guardar la página");
}

export const AVISO_FORMATO = "no tiene el formato de una infografía (1080 × 1920) ni el de un boletín (más largo)";

/** Distingue por la proporción: 1080 × 1920 es la infografía; mucho más alta que ancha, su boletín. */
export async function claseDeImagen(archivo: File): Promise<ClaseImagen | null> {
  const img = await createImageBitmap(archivo).catch(() => null);
  if (!img) return null;
  const proporcion = img.height / img.width;
  img.close();
  if (proporcion > 1.2 && proporcion < 2) return "infografia";
  return proporcion >= 2 && proporcion < 6 ? "boletin" : null;
}
