import { NextRequest, NextResponse } from "next/server";
import { fetchConTimeout } from "@/lib/timeout";
import { checkRateLimitDb, getIp, registrarEvento } from "@/lib/security";
import { workerUrl } from "@/lib/workerUrl";
import { AVISO_VERSION, LIMITES_APORTE } from "@/lib/privacidadConfig";

export const dynamic = "force-dynamic";

// Proxy a la retroalimentación del asistente. Tres acciones:
//
//  · valorar → suma un contador anónimo (útil / no útil). No viaja texto.
//  · aporte  → guarda pregunta + respuesta (+ comentario) SOLO si la persona dio
//              su consentimiento expreso. Sin `acepto === true` no se reenvía nada.
//  · borrar  → la persona borra su aporte con el código que recibió.
//
// Nunca se reenvía la IP, las cookies ni cabeceras del visitante al Worker, y no
// se escribe en ningún registro el contenido de las peticiones.

const CONTEXTOS = new Set(["general", "home", "publicacion", "libro", "donacion"]);

function texto(v: unknown, max: number): string | null {
  return typeof v === "string" && v.length <= max * 2 ? v : null;
}

export async function POST(req: NextRequest) {
  const ip = getIp(req);

  const base = workerUrl();
  if (!base) {
    return NextResponse.json({ error: "El asistente no está disponible por ahora." }, { status: 503 });
  }

  const rl = await checkRateLimitDb(ip, "/api/chat/feedback", {
    maxIntentos: 20,
    ventanaMs: 10 * 60_000,
    failBehavior: "close",
  });
  if (!rl.permitido) {
    await registrarEvento("RATE_LIMIT", ip, "/api/chat/feedback");
    return NextResponse.json({ error: "Demasiadas solicitudes. Inténtalo en unos minutos." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    const crudo = await req.json();
    if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) throw new Error("forma");
    body = crudo as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  let ruta: string;
  let payload: Record<string, unknown>;

  switch (body.accion) {
    case "valorar": {
      if (body.valor !== "util" && body.valor !== "no_util") {
        return NextResponse.json({ error: "Valoración inválida." }, { status: 400 });
      }
      ruta = "/feedback";
      payload = { valor: body.valor };
      break;
    }

    case "aporte": {
      // El consentimiento tiene que ser EXPRESO y estar referido al aviso vigente.
      if (body.acepto !== true) {
        return NextResponse.json(
          { error: "Para guardar tu aporte necesito tu consentimiento expreso." },
          { status: 400 }
        );
      }
      if (body.avisoVersion !== AVISO_VERSION) {
        return NextResponse.json(
          { error: "El aviso de privacidad cambió. Recarga la página y vuelve a intentarlo." },
          { status: 409 }
        );
      }
      if (body.valor !== "util" && body.valor !== "no_util") {
        return NextResponse.json({ error: "Valoración inválida." }, { status: 400 });
      }
      const pregunta = texto(body.pregunta, LIMITES_APORTE.pregunta);
      const respuesta = texto(body.respuesta, LIMITES_APORTE.respuesta);
      const comentario = body.comentario === undefined ? "" : texto(body.comentario, LIMITES_APORTE.comentario);
      if (pregunta === null || respuesta === null || comentario === null) {
        return NextResponse.json({ error: "Alguno de los textos es demasiado largo." }, { status: 400 });
      }
      ruta = "/feedback/aporte";
      payload = {
        acepto: true,
        avisoVersion: AVISO_VERSION,
        valor: body.valor,
        contexto: typeof body.contexto === "string" && CONTEXTOS.has(body.contexto) ? body.contexto : "general",
        pregunta,
        respuesta,
        comentario,
      };
      break;
    }

    case "borrar": {
      const codigo = texto(body.codigo, 20);
      if (!codigo) return NextResponse.json({ error: "Escribe el código de tu aporte." }, { status: 400 });
      ruta = "/feedback/borrar";
      payload = { codigo };
      break;
    }

    default:
      return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
  }

  try {
    const res = await fetchConTimeout(
      `${base}${ruta}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) },
      10_000
    );
    const data = await res.json().catch(() => ({ error: "Respuesta inválida del servicio." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    console.error("[chat-feedback] No se pudo contactar al Worker");
    return NextResponse.json({ error: "No se pudo conectar con el servicio." }, { status: 503 });
  }
}
