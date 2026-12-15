import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { syncPublicacionToD1 } from "@/lib/d1Sync";

// La sincronización masiva puede tardar (ahora cada artículo también se fragmenta).
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const CONCURRENCIA = 4;
const TIMEOUT_POR_ARTICULO_MS = 25_000;

export async function POST(_req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const publicaciones = await prisma.publicacion.findMany({
    where: { publicado: true },
    include: {
      etiquetas: { include: { etiqueta: true } },
      categoria: true,
    },
  });

  const resultados: { slug: string; ok: boolean; error?: string; retirado?: boolean }[] = [];

  // De a CONCURRENCIA artículos a la vez: el Worker aguanta bien las llamadas en paralelo
  // y así los 60 artículos caben en la duración máxima de la función.
  for (let i = 0; i < publicaciones.length; i += CONCURRENCIA) {
    const grupo = publicaciones.slice(i, i + CONCURRENCIA);
    const salidas = await Promise.all(
      grupo.map(async (pub) => {
        try {
          // Los artículos de pago no se indexan; si estaban, syncPublicacionToD1
          // los retira de D1 (esta es la forma de purgar lo ya indexado).
          const ok = await syncPublicacionToD1(
            {
              slug: pub.slug,
              titulo: pub.titulo,
              contenido: pub.contenido,
              resumen: pub.resumen ?? undefined,
              etiquetas: pub.etiquetas.map((e) => e.etiqueta.nombre),
              categoria: pub.categoria?.nombre ?? undefined,
              esPremium: pub.esPremium,
            },
            "upsert",
            TIMEOUT_POR_ARTICULO_MS
          );
          return ok
            ? { slug: pub.slug, ok: true, ...(pub.esPremium ? { retirado: true } : {}) }
            : { slug: pub.slug, ok: false, error: "El Worker no confirmó la sincronización" };
        } catch (err) {
          return { slug: pub.slug, ok: false, error: String(err) };
        }
      })
    );
    resultados.push(...salidas);
  }

  const exitosos = resultados.filter((r) => r.ok).length;
  const fallidos = resultados.filter((r) => !r.ok).length;

  return NextResponse.json({
    total: publicaciones.length,
    exitosos,
    fallidos,
    resultados,
  });
}
