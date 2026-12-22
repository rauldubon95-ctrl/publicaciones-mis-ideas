import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tieneAccesoRecurso } from "@/lib/accesoRecurso";
import { isAdminAuthorized } from "@/lib/adminAuth";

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
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recurso = await prisma.recursoHtml.findUnique({
    where: { slug, publicado: true },
    select: { id: true, contenido: true, titulo: true, esPremium: true },
  });

  if (!recurso) {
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

  return new NextResponse(recurso.contenido, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // `sandbox` (origen opaco) + solo recursos propios/inline; no se puede incrustar fuera del sitio.
      "Content-Security-Policy":
        "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads; default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self';",
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
