import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import {
  ErrorSeries,
  actualizarSerie,
  eliminarSerie,
  invalidarCacheSeries,
  parsearDatosSerie,
} from "@/lib/seriesAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

function responderError(err: unknown) {
  if (err instanceof ErrorSeries) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error("[api/admin/series/[id]]", err);
  return NextResponse.json({ error: "Error interno" }, { status: 500 });
}

// PUT: edita título, descripción, unidad o visibilidad. La URL (slug) no cambia
// nunca, para no romper enlaces ya compartidos.
export async function PUT(req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const datos = parsearDatosSerie(body, true);
    if (Object.keys(datos).length === 0) throw new ErrorSeries("No hay nada que cambiar.");
    await actualizarSerie(id, datos);
    invalidarCacheSeries();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return responderError(err);
  }
}

// DELETE: borra la serie; sus textos quedan independientes (no se borra ninguno).
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const { id } = await params;
    const r = await eliminarSerie(id);
    invalidarCacheSeries();
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return responderError(err);
  }
}
