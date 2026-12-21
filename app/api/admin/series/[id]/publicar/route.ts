import { after, NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { ErrorSeries, invalidarCacheSeries, publicarBorradores } from "@/lib/seriesAdmin";
import { syncPublicacionToD1 } from "@/lib/d1Sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

// POST — publica de una vez todos los borradores de la serie. NO avisa a los
// suscriptores (eso lo decide el autor con «Avisar a suscriptores»: un solo correo para
// toda la serie, no uno por capítulo). Sincroniza cada texto con el asistente en segundo
// plano, salvo los de pago (syncPublicacionToD1 los retira del corpus).
export async function POST(_req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;
  // CUID, no UUID (regla 11); «_» por las series sembradas («seed_…»).
  if (!/^[a-z0-9_-]{1,50}$/i.test(id)) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  }

  try {
    const publicados = await publicarBorradores(id);
    invalidarCacheSeries();

    if (publicados.length > 0) {
      after(async () => {
        // De a pocos, para no saturar al Worker; un fallo aquí nunca afecta a lo ya publicado.
        for (let i = 0; i < publicados.length; i += 4) {
          await Promise.allSettled(
            publicados.slice(i, i + 4).map((p) =>
              syncPublicacionToD1(
                { slug: p.slug, titulo: p.titulo, contenido: p.contenido, resumen: p.resumen, esPremium: p.esPremium },
                "upsert"
              )
            )
          );
        }
      });
    }
    return NextResponse.json({ ok: true, publicados: publicados.length });
  } catch (err) {
    if (err instanceof ErrorSeries) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[api/admin/series/[id]/publicar]", err);
    return NextResponse.json({ error: "No se pudo publicar." }, { status: 500 });
  }
}
