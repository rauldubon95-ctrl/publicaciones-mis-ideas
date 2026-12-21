import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { ErrorSeries, importarCapitulos, invalidarCacheSeries, parsearImportacion } from "@/lib/seriesAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// POST — crea la serie (si es nueva) y sus textos COMO BORRADORES, ya ordenados y con sus
// rótulos y secciones. No publica, no avisa a los suscriptores y no toca el asistente:
// publicar es un paso aparte (POST /api/admin/series/[id]/publicar) y avisar, otro
// (POST /api/admin/series/[id]/avisar).
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const body = await req.json().catch(() => null);
    const datos = parsearImportacion(body);
    const resultado = await importarCapitulos(datos);
    invalidarCacheSeries();
    return NextResponse.json(resultado, { status: 201 });
  } catch (err) {
    if (err instanceof ErrorSeries) {
      return NextResponse.json({ error: err.message, ...(err.detalle ? { detalle: err.detalle } : {}) }, { status: err.status });
    }
    console.error("[api/admin/series/importar]", err);
    return NextResponse.json({ error: "No se pudo importar la serie." }, { status: 500 });
  }
}
