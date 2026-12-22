import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { crearRespaldo, esParte } from "@/lib/respaldo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// El tiempo corre mientras quien descarga recibe el archivo: con una conexión lenta, un minuto no alcanza.
export const maxDuration = 300;

// Descarga un respaldo (?parte=datos|libros|comics|tableros). Contiene datos personales:
// solo con sesión de administración y sin que nada lo guarde por el camino.
export async function GET(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const parte = req.nextUrl.searchParams.get("parte");
  if (!esParte(parte)) return NextResponse.json({ error: "Parte desconocida." }, { status: 400 });

  try {
    const { nombre, flujo } = await crearRespaldo(parte);
    return new NextResponse(flujo, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error("[respaldo]", parte, e instanceof Error ? e.message : e);
    return new NextResponse("No se pudo crear el respaldo. Intenta de nuevo en unos minutos.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
