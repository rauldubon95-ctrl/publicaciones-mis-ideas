// lib/subirPaginaComic.ts — se usa en el navegador
// Sube una imagen (o PDF) directo a Supabase con una dirección firmada y la registra como página del cómic.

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
