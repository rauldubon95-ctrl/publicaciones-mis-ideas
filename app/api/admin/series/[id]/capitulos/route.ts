import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { ErrorSeries, invalidarCacheSeries, reemplazarCapitulos } from "@/lib/seriesAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// PUT: { capitulos: [{ id, etiqueta?, seccion? }, …] } — lista COMPLETA y en
// orden. Sirve para sumar, quitar, reordenar y rotular. Quien estaba y ya no
// aparece queda independiente; quien venía de otra serie se mueve a esta.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { capitulos?: unknown } | null;
    await reemplazarCapitulos(id, body?.capitulos);
    invalidarCacheSeries();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorSeries) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[api/admin/series/[id]/capitulos]", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
