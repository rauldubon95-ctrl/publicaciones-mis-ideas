import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { MAXIMO_ARCHIVO_JUEGO, SLUG_JUEGO_COMPLETO, TITULO_JUEGO_COMPLETO } from "@/lib/juego";
import { descripcionEdicionCompleta, leerPrecioUSD, validarEdicionCompleta } from "@/lib/juegoCompleto";

export const dynamic = "force-dynamic";

const rechazar = (error: string, campo: "archivo" | "precio", status = 400) =>
  NextResponse.json({ error, campo }, { status });

// Publica o actualiza la edición completa. Del formulario solo salen el archivo y el precio: el título, el
// slug, «de pago» y «publicado» los pone el servidor, para que no pueda quedar gratis por un descuido.
// Al actualizar se puede omitir el archivo (cambia solo el precio).
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const datos = await req.formData().catch(() => null);
  if (!datos) return rechazar("No llegó el archivo. Intente de nuevo.", "archivo");

  const precioCentavos = leerPrecioUSD(datos.get("precio"));
  if (precioCentavos === null) {
    return rechazar("Escriba un precio en dólares entre 1.00 y 999.99. Por ejemplo: 5.00", "precio");
  }

  const actual = await prisma.recursoHtml.findUnique({
    where: { slug: SLUG_JUEGO_COMPLETO },
    select: { contenido: true },
  });

  const archivo = datos.get("archivo");
  const hayArchivo = archivo instanceof File && archivo.size > 0;
  if (!hayArchivo && !actual) return rechazar("Elija el archivo de la edición completa.", "archivo");
  if (hayArchivo && archivo.size > MAXIMO_ARCHIVO_JUEGO) {
    return rechazar("El archivo pesa más de 4 MB, el máximo que se puede subir aquí.", "archivo", 413);
  }

  // Sin archivo nuevo también se valida el guardado: pudo subirse antes por otra pantalla.
  const contenido = hayArchivo ? await archivo.text() : actual!.contenido;
  const revision = validarEdicionCompleta(contenido);
  if (!revision.ok) return rechazar(revision.error, "archivo");

  const fijo = { contenido, publicado: true, esPremium: true, precioCentavos };
  await prisma.recursoHtml.upsert({
    where: { slug: SLUG_JUEGO_COMPLETO },
    // Título y descripción solo al crear: si después se editan en Recursos, actualizar no los pisa.
    create: {
      ...fijo,
      slug: SLUG_JUEGO_COMPLETO,
      titulo: TITULO_JUEGO_COMPLETO,
      descripcion: descripcionEdicionCompleta(revision.contenido),
    },
    update: fijo,
  });
  revalidateTag("recursos", { expire: 0 });

  return NextResponse.json({ ok: true, nueva: !actual, archivoNuevo: hayArchivo, precioCentavos, contenido: revision.contenido });
}
