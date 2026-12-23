import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tieneAccesoRecurso } from "@/lib/accesoRecurso";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { adaptarRecurso, politicaRecurso } from "@/lib/adaptarRecurso";

export const dynamic = "force-dynamic";

// Sirve el HTML del recurso con aislamiento por cabecera.
//
// El contenido es HTML con scripts propios (material interactivo), y se sirve desde
// el MISMO origen que el sitio. Para que esos scripts no puedan tocar el sitio
// (cookies, APIs, el documento padre), la respuesta lleva la directiva CSP `sandbox`
// SIN `allow-same-origin`: el documento recibe un origen opaco. Al ir en la cabecera
// protege también cuando alguien abre esta URL directamente (fuera del iframe).
// Se permiten scripts y formularios, abrir en otra pestaña las fuentes que cita el recurso
// (`allow-popups`; con `-to-escape-sandbox`, porque si no la página abierta heredaría el aislamiento)
// y descargar lo que el propio recurso genera. No se permite navegar la página superior.
// El `<iframe>` de app/recursos/[slug]/page.tsx lleva los mismos permisos: vale lo que permitan los dos.
// Efecto conocido: sin origen propio, `localStorage` no está disponible
// dentro del recurso (los que lo usan lo envuelven en try/catch y siguen funcionando).
// Si el recurso es premium, solo lo entregamos a admins o a quien tenga la cookie de acceso.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recurso = await prisma.recursoHtml.findUnique({
    where: { slug },
    select: { id: true, contenido: true, titulo: true, esPremium: true, publicado: true },
  });

  // Un borrador solo lo ve quien administra (así se prueba el juego antes de venderlo).
  if (!recurso || (!recurso.publicado && !(await isAdminAuthorized()))) {
    return new NextResponse("No encontrado", { status: 404 });
  }

  if (recurso.esPremium) {
    const [admin, acceso] = await Promise.all([
      isAdminAuthorized(),
      tieneAccesoRecurso(recurso.id),
    ]);
    if (!admin && !acceso) {
      return new NextResponse("Pago requerido", { status: 402 });
    }
  }

  return new NextResponse(adaptarRecurso(recurso.contenido), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Aislado y sin terceros; no se puede incrustar fuera del sitio. Detalle en lib/adaptarRecurso.ts.
      "Content-Security-Policy": politicaRecurso(req.nextUrl.origin),
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
