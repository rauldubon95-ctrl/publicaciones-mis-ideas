import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { ErrorDocx, docxAMarkdown } from "@/lib/docxAMarkdown";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const file = formData.get("archivo") as File | null;
  const isDocx = file?.name.toLowerCase().endsWith(".docx");
  const isMd = file?.name.toLowerCase().endsWith(".md");

  if (!file || (!isDocx && !isMd)) {
    return NextResponse.json({ error: "Se requiere un archivo .docx o .md" }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "El archivo no puede superar 10 MB" }, { status: 400 });
  }

  // Archivos Markdown: leer directamente como texto
  if (isMd) {
    const markdown = await file.text();
    const titulo = file.name.replace(/\.md$/i, "").replace(/[-_]/g, " ");
    return NextResponse.json({ contenido: markdown, titulo });
  }

  // Archivos Word: verificar magic bytes (DOCX = ZIP = PK\x03\x04) antes de procesar
  const rawBuffer = await file.arrayBuffer();
  const magic = new Uint8Array(rawBuffer, 0, 4);
  if (magic[0] !== 0x50 || magic[1] !== 0x4B || magic[2] !== 0x03 || magic[3] !== 0x04) {
    return NextResponse.json({ error: "Archivo inválido — no es un .docx real" }, { status: 400 });
  }
  const buffer = Buffer.from(rawBuffer);

  // La conversión (imágenes a Storage, tablas, notas al pie, reparación de llamadas a
  // nota dañadas) vive en lib/docxAMarkdown.ts y la comparte el importador de series.
  try {
    const { markdown, avisos } = await docxAMarkdown(buffer);
    const titulo = file.name.replace(/\.docx$/i, "").replace(/[-_]/g, " ");
    return NextResponse.json({ contenido: markdown, titulo, avisos });
  } catch (err) {
    if (err instanceof ErrorDocx) return NextResponse.json({ error: err.message }, { status: 422 });
    console.error("[upload-docx]", err);
    return NextResponse.json({ error: "No se pudo convertir el archivo." }, { status: 500 });
  }
}
