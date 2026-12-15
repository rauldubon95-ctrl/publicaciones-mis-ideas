import { createHmac } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { d1SyncSecret } from "@/lib/secrets";
import { fetchConTimeout } from "@/lib/timeout";
import { workerUrl } from "@/lib/workerUrl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Proxy admin → Worker /aportes (lista, exportación, marcar revisado, borrar).
// Los aportes son textos que las personas aceptaron compartir para mejorar el
// asistente: se leen solo aquí, con sesión de administrador verificada.

async function llamar(path: string, init: RequestInit) {
  const secret = d1SyncSecret();
  const base = workerUrl();
  if (!secret) return NextResponse.json({ error: "D1_SYNC_SECRET no está configurado" }, { status: 500 });
  if (!base) return NextResponse.json({ error: "WORKER_URL no está configurada en el servidor" }, { status: 503 });

  const token = createHmac("sha256", secret).update("aportes-v1").digest("hex");
  try {
    const res = await fetchConTimeout(
      `${base}${path}`,
      { ...init, headers: { ...(init.headers ?? {}), "X-Sync-Token": token, "Content-Type": "application/json" }, cache: "no-store" },
      15_000
    );
    const data = await res.json().catch(() => null);
    if (data === null) return NextResponse.json({ error: "Respuesta inválida del Worker" }, { status: 502 });
    return { res, data };
  } catch {
    return NextResponse.json({ error: "No se pudo conectar al Worker de IA" }, { status: 503 });
  }
}

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const p = req.nextUrl.searchParams;
  const q = new URLSearchParams();
  for (const k of ["limite", "antes", "pendientes", "exportar"]) {
    const v = p.get(k);
    if (v !== null && /^[0-9a-z]{1,10}$/i.test(v)) q.set(k, v);
  }

  const r = await llamar(`/aportes?${q.toString()}`, { method: "GET" });
  if (r instanceof NextResponse) return r;

  const headers: Record<string, string> = {};
  if (p.get("descarga") === "1") {
    const dia = new Date().toISOString().slice(0, 10);
    headers["Content-Disposition"] = `attachment; filename="aportes-asistente-${dia}.json"`;
  }
  return NextResponse.json(r.data, { status: r.res.status, headers });
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  let body: { accion?: unknown; id?: unknown; revisado?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if ((body.accion !== "borrar" && body.accion !== "revisado") || typeof body.id !== "number" || !Number.isInteger(body.id)) {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const r = await llamar("/aportes", {
    method: "POST",
    body: JSON.stringify({ accion: body.accion, id: body.id, revisado: body.revisado }),
  });
  if (r instanceof NextResponse) return r;
  return NextResponse.json(r.data, { status: r.res.status });
}
