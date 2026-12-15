import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import {
  ErrorSeries,
  articulosSinSerie,
  crearSerie,
  invalidarCacheSeries,
  listarSeriesAdmin,
  parsearDatosSerie,
  reordenarSeries,
} from "@/lib/seriesAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function responderError(err: unknown) {
  if (err instanceof ErrorSeries) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error("[api/admin/series]", err);
  return NextResponse.json({ error: "Error interno" }, { status: 500 });
}

// GET: todas las series (también ocultas y con borradores) + textos sin serie.
export async function GET() {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const [series, sinSerie] = await Promise.all([listarSeriesAdmin(), articulosSinSerie()]);
    return NextResponse.json({ series, sinSerie });
  } catch (err) {
    return responderError(err);
  }
}

// POST: crea una serie vacía. Los textos se suman después, a decisión del autor.
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const body = await req.json().catch(() => null);
    const datos = parsearDatosSerie(body);
    const creada = await crearSerie({
      titulo: datos.titulo!,
      descripcion: datos.descripcion,
      unidad: datos.unidad!,
    });
    invalidarCacheSeries();
    return NextResponse.json(creada, { status: 201 });
  } catch (err) {
    return responderError(err);
  }
}

// PUT: { orden: string[] } — orden de las series en /series y en la portada.
export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  try {
    const body = (await req.json().catch(() => null)) as { orden?: unknown } | null;
    await reordenarSeries(body?.orden);
    invalidarCacheSeries();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return responderError(err);
  }
}
