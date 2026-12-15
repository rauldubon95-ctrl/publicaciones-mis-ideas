import { createHmac, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { sessionSecret } from "@/lib/secrets";
import { fetchConTimeout } from "@/lib/timeout";
import { workerUrl } from "@/lib/workerUrl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Proxy admin → Worker /embed.
// Genera un token con expiración en el MISMO formato que /api/asistente/token
// ({hmac}.{jti}.{exp}) y lo envía como X-Premium-Token. Si el chat como admin
// funciona, este endpoint funciona por la misma ruta de auth.
export async function POST() {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const secret = sessionSecret();
  if (!secret) {
    return NextResponse.json({ error: "SESSION_SIGNING_SECRET no configurado" }, { status: 500 });
  }

  const base = workerUrl();
  if (!base) {
    return NextResponse.json({ error: "WORKER_URL no está configurada en el servidor" }, { status: 503 });
  }

  // Token con expiración (jti + exp), igual que el chat.
  const jti = randomUUID();
  const exp = Date.now() + 60 * 60 * 1000; // 1 hora
  const hmac = createHmac("sha256", secret).update(`premium-bypass-v1:${jti}:${exp}`).digest("hex");
  const token = `${hmac}.${jti}.${exp}`;

  try {
    const res = await fetchConTimeout(
      `${base}/embed`,
      {
        method: "POST",
        headers: { "X-Premium-Token": token, "Content-Type": "application/json" },
        body: "{}",
      },
      45_000
    );

    const bodyText = await res.text();

    if (!res.ok) {
      return NextResponse.json(
        {
          error: "Worker rechazó la petición",
          workerStatus: res.status,
          workerBody: bodyText.slice(0, 500),
          // Diagnóstico sin material criptográfico: nunca devolver fragmentos de
          // firmas ni la longitud del secreto, ni siquiera a un administrador.
          diagnostico: { workerUrlConfigurada: true },
        },
        { status: res.status }
      );
    }

    try {
      return NextResponse.json(JSON.parse(bodyText), { status: 200 });
    } catch {
      return NextResponse.json({ error: "Worker respondió con body no-JSON", workerBody: bodyText.slice(0, 500) }, { status: 502 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: "Fallo al contactar Worker", detalle: err instanceof Error ? err.message : String(err) },
      { status: 502 }
    );
  }
}
