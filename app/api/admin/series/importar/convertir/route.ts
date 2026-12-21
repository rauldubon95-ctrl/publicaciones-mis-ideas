import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { ErrorDocx, docxAMarkdown } from "@/lib/docxAMarkdown";
import { analizarCapitulo } from "@/lib/importarSerie";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

// Las funciones de Vercel aceptan cuerpos de hasta 4,5 MB; se deja margen. Un capítulo
// de Word normal pesa decenas de KB: esto solo atrapa archivos con imágenes enormes.
const MAX_BYTES = 4 * 1024 * 1024;

// POST (multipart, campo «archivo»): convierte UN .docx y devuelve su análisis
// (rótulo, título, resumen propuesto, texto…). No guarda nada. La pantalla llama a esta
// ruta una vez por archivo, así que ninguna petición se acerca a los límites.
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || !archivo.name.toLowerCase().endsWith(".docx")) {
    return NextResponse.json({ error: "Se requiere un archivo .docx." }, { status: 400 });
  }
  if (archivo.size === 0) return NextResponse.json({ error: "El archivo está vacío." }, { status: 400 });
  if (archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "El archivo pesa más de 4 MB. Reduce o quita las imágenes del Word." }, { status: 400 });
  }

  const bytes = Buffer.from(await archivo.arrayBuffer());
  // DOCX = ZIP = PK\x03\x04
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return NextResponse.json({ error: "Archivo inválido: no es un .docx real." }, { status: 400 });
  }

  try {
    const { markdown, avisos } = await docxAMarkdown(bytes);
    const capitulo = analizarCapitulo(archivo.name, markdown);
    capitulo.avisos.unshift(...avisos);
    return NextResponse.json({ capitulo });
  } catch (err) {
    if (err instanceof ErrorDocx) return NextResponse.json({ error: err.message }, { status: 422 });
    console.error("[api/admin/series/importar/convertir]", err);
    return NextResponse.json({ error: "No se pudo convertir el archivo." }, { status: 500 });
  }
}
