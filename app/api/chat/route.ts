import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { fetchConTimeout } from "@/lib/timeout";
import { checkRateLimitDb, getIp, registrarEvento } from "@/lib/security";
import { workerUrl } from "@/lib/workerUrl";
import { d1SyncSecret } from "@/lib/secrets";
import { leerCuerpo } from "@/lib/cuerpo";

// Proxy server-side al Worker de IA. El frontend llama a /api/chat en vez de
// contactar al Worker directamente, evitando exponer la URL del Worker en el
// JavaScript del cliente.

// Contextos válidos que el Worker acepta (whitelist idéntica a la del Worker).
const CONTEXTOS_VALIDOS = new Set([
  "general",
  "home",
  "publicacion",
  "libro",
  "donacion",
]);

// Consultas gratuitas por visitante cada 24 horas.
const CONSULTAS_POR_DIA = 5;

export async function POST(req: NextRequest) {
  const ip = getIp(req);

  // Sin WORKER_URL no hay a quién enviar la pregunta: se avisa con claridad.
  const base = workerUrl();
  if (!base) {
    console.error("[chat-proxy] WORKER_URL no está configurada");
    return NextResponse.json(
      { error: "El asistente no está disponible por ahora." },
      { status: 503 }
    );
  }

  // Rate limit: 30 peticiones por minuto por IP (fail-close — crítico para IA).
  const rl = await checkRateLimitDb(ip, "/api/chat", {
    maxIntentos: 30,
    ventanaMs: 60_000,
    failBehavior: "close",
  });
  if (!rl.permitido) {
    await registrarEvento("RATE_LIMIT", ip, "/api/chat");
    return NextResponse.json(
      { error: "Demasiadas solicitudes. Inténtalo en un momento.", mensaje: "Límite temporal alcanzado." },
      { status: 429 }
    );
  }

  // Parsear y validar el body.
  const body = await leerCuerpo(req);
  if (!body) {
    return NextResponse.json(
      { error: "Cuerpo de la solicitud inválido." },
      { status: 400 }
    );
  }

  if (typeof body.pregunta !== "string") {
    return NextResponse.json(
      { error: "El campo 'pregunta' es obligatorio y debe ser texto." },
      { status: 400 }
    );
  }

  const pregunta = body.pregunta.trim();
  if (!pregunta || pregunta.length > 2000) {
    return NextResponse.json(
      { error: "La pregunta debe tener entre 1 y 2000 caracteres." },
      { status: 400 }
    );
  }

  // Construir el payload para el Worker: solo los campos esperados.
  const workerBody: Record<string, unknown> = { pregunta };

  const rawContexto = body.contexto;
  if (typeof rawContexto === "string" && CONTEXTOS_VALIDOS.has(rawContexto)) {
    workerBody.contexto = rawContexto;
  }

  // Construir headers para el Worker.
  const workerHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };

  // Con el token del autor decide el Worker, que es quien lo valida. Para los demás, las consultas del día se
  // cuentan aquí: el Worker solo ve la dirección de Vercel, igual para todos, y el aviso de privacidad promete
  // no enviarle la del visitante. La firma le dice que la pregunta ya pasó por este límite.
  const premiumToken = req.headers.get("X-Premium-Token");
  let restantes: number | undefined;
  if (premiumToken) {
    workerHeaders["X-Premium-Token"] = premiumToken;
  } else {
    const dia = await checkRateLimitDb(ip, "/api/chat:dia", {
      maxIntentos: CONSULTAS_POR_DIA,
      ventanaMs: 24 * 60 * 60 * 1000,
      failBehavior: "close",
    });
    if (dia.dbError) {
      return NextResponse.json({ error: "El asistente no está disponible por ahora." }, { status: 503 });
    }
    if (!dia.permitido) {
      return NextResponse.json(
        {
          error: "Límite diario alcanzado",
          mensaje: `Has usado tus ${CONSULTAS_POR_DIA} consultas gratuitas de hoy. Vuelve mañana.`,
          restantes: 0,
          esPremium: false,
        },
        { status: 429 }
      );
    }
    restantes = CONSULTAS_POR_DIA - dia.contador;
    const secreto = d1SyncSecret();
    if (secreto) workerHeaders["X-Sitio"] = createHmac("sha256", secreto).update("chat-sitio-v1").digest("hex");
  }

  try {
    const workerRes = await fetchConTimeout(
      base,
      {
        method: "POST",
        headers: workerHeaders,
        body: JSON.stringify(workerBody),
      },
      15_000
    );

    const data = await workerRes.json();

    // Devolver la respuesta del Worker con el mismo status code.
    const conCuenta = workerRes.ok && restantes !== undefined ? { ...data, restantes } : data;
    return NextResponse.json(conCuenta, { status: workerRes.status });
  } catch (err) {
    console.error("[chat-proxy] Error conectando al Worker:", err);
    return NextResponse.json(
      { error: "No se pudo conectar con el asistente de IA." },
      { status: 503 }
    );
  }
}
