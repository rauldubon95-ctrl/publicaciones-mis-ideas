import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { toSlug } from "@/lib/utils";
import { syncPublicacionToD1 } from "@/lib/d1Sync";
import { ErrorSeries, aplicarAsignacion, invalidarCacheSeries, parsearAsignacion } from "@/lib/seriesAdmin";
import { programarAvisoNuevaPublicacion } from "@/lib/notificaciones";

// El aviso a suscriptores puede tardar unos segundos (se envía después de responder).
export const maxDuration = 60;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  const {
    titulo,
    slug,
    resumen,
    contenido,
    publicado,
    categoriaId,
    etiquetas,
    esPremium,
    precioCentavos,
    resumenPublico,
    notificar,
  } = body as Record<string, unknown>;

  if (
    typeof titulo !== "string" || titulo.trim().length === 0 || titulo.length > 200 ||
    typeof slug !== "string" || slug.trim().length === 0 || slug.length > 200 ||
    typeof resumen !== "string" || resumen.trim().length === 0 || resumen.length > 600 ||
    typeof contenido !== "string" || contenido.trim().length === 0 || contenido.length > 100000
  ) {
    return NextResponse.json({ error: "Campos inválidos o demasiado largos" }, { status: 400 });
  }
  if (etiquetas !== undefined && !Array.isArray(etiquetas)) {
    return NextResponse.json({ error: "Etiquetas debe ser un array" }, { status: 400 });
  }

  // Validación de premium
  const esPremiumBool = !!esPremium;
  let precioValidado: number | null = null;
  if (esPremiumBool) {
    if (typeof precioCentavos !== "number" || precioCentavos < 100 || precioCentavos > 1_000_000) {
      return NextResponse.json(
        { error: "El precio debe estar entre $1.00 y $10,000.00." },
        { status: 422 }
      );
    }
    precioValidado = Math.round(precioCentavos);
  }
  const resumenPublicoFinal =
    esPremiumBool && typeof resumenPublico === "string"
      ? resumenPublico.slice(0, 1500)
      : null;

  // Serie: undefined = el formulario no la tocó; null = independiente.
  // Se valida ANTES de guardar el texto para no dejar el guardado a medias.
  let asignacionSerie;
  try {
    asignacionSerie = parsearAsignacion((body as Record<string, unknown>).serie);
  } catch (err) {
    if (err instanceof ErrorSeries) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }

  const existente = await prisma.publicacion.findUnique({ where: { id } });
  if (!existente) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const slugNormalizado = toSlug(slug);

  if (slugNormalizado !== existente.slug) {
    const conflicto = await prisma.publicacion.findUnique({ where: { slug: slugNormalizado } });
    if (conflicto) {
      return NextResponse.json({ error: "Ya existe una publicación con ese slug" }, { status: 409 });
    }
  }

  await prisma.publicacionEtiqueta.deleteMany({ where: { publicacionId: id } });

  const nuevasEtiquetas = etiquetas?.length
    ? await Promise.all(
        (etiquetas as string[]).map(async (nombre: string) => {
          const etSlug = toSlug(nombre);
          const etiqueta = await prisma.etiqueta.upsert({
            where: { slug: etSlug },
            update: {},
            create: { nombre, slug: etSlug },
          });
          return { etiquetaId: etiqueta.id };
        })
      )
    : [];

  const publicacion = await prisma.publicacion.update({
    where: { id },
    data: {
      titulo,
      slug: slugNormalizado,
      resumen,
      contenido,
      publicado: !!publicado,
      publicadoAt: publicado && !existente.publicadoAt ? new Date() : existente.publicadoAt,
      categoriaId: categoriaId || null,
      esPremium: esPremiumBool,
      precioCentavos: precioValidado,
      resumenPublico: resumenPublicoFinal,
      etiquetas: { create: nuevasEtiquetas },
    },
  });

  // Aviso a suscriptores: solo cuando un texto se publica POR PRIMERA VEZ (nunca
  // estuvo publicado: publicadoAt vacío). Editar un texto ya publicado no avisa;
  // para eso está el botón manual. `notificar: false` lo omite.
  if (publicacion.publicado && !existente.publicado && !existente.publicadoAt && notificar !== false) {
    programarAvisoNuevaPublicacion(publicacion.id);
  }

  // La decisión de serie se aplica con el texto ya guardado (usa el id, así
  // que cambiar el slug no rompe la pertenencia a la serie).
  let avisoSerie: string | null = null;
  if (asignacionSerie !== undefined) {
    try {
      await aplicarAsignacion(id, asignacionSerie);
    } catch (err) {
      if (!(err instanceof ErrorSeries)) throw err;
      avisoSerie = err.message;
    }
  }
  // Portada y listas cacheadas (5 min) se refrescan al instante.
  invalidarCacheSeries();

  // Si cambió el slug, el documento con el slug viejo se quedaría para siempre
  // en el corpus del asistente: se retira.
  if (existente.slug !== publicacion.slug) {
    syncPublicacionToD1(
      { slug: existente.slug, titulo: existente.titulo, contenido: "" },
      "delete"
    ).catch(() => {});
  }

  // Sync a D1 en background — no bloquea la respuesta al admin
  const syncAction = publicacion.publicado ? "upsert" : "delete";
  syncPublicacionToD1(
    {
      slug: publicacion.slug,
      titulo: publicacion.titulo,
      contenido: publicacion.contenido,
      resumen: publicacion.resumen,
      etiquetas: etiquetas as string[] | undefined,
      esPremium: publicacion.esPremium,
    },
    syncAction
  ).catch(() => {});

  if (avisoSerie) {
    return NextResponse.json(
      { error: `El texto se guardó, pero no se pudo asignar la serie: ${avisoSerie}` },
      { status: 409 }
    );
  }
  return NextResponse.json(publicacion);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  const { id } = await params;

  // Se lee antes de borrar para poder retirar también el documento del corpus
  // del asistente (antes quedaba en D1 un artículo ya inexistente en el sitio).
  const previa = await prisma.publicacion.findUnique({
    where: { id },
    select: { slug: true, titulo: true },
  });

  await prisma.publicacion.delete({ where: { id } });

  if (previa) {
    syncPublicacionToD1(
      { slug: previa.slug, titulo: previa.titulo, contenido: "" },
      "delete"
    ).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
