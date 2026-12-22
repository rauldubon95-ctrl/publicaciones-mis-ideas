import { NextRequest, NextResponse } from "next/server";
import { descargarDesdeBucket, BUCKET_LIBROS } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIPOS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

// Solo imágenes de la carpeta `portadas`, con el nombre exacto que genera la subida. Los PDF del
// mismo almacén nunca salen por aquí: la ruta queda fija y el tipo se decide por la extensión.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  const tipo = /^\d+-[a-zA-Z0-9.\-_]{1,120}$/.test(archivo) && TIPOS[archivo.split(".").pop()!.toLowerCase()];
  if (!tipo) return new NextResponse("No encontrado", { status: 404 });

  const blob = await descargarDesdeBucket(BUCKET_LIBROS, `portadas/${archivo}`);
  if (!blob) return new NextResponse("No encontrado", { status: 404 });

  return new NextResponse(blob.stream(), {
    headers: {
      "Content-Type": tipo,
      "Content-Length": String(blob.size),
      // El nombre lleva la fecha de subida: una portada nueva tiene otra dirección.
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
