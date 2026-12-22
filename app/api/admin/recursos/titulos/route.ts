import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { revisarTextos } from "@/lib/textosRecurso";

export const dynamic = "force-dynamic";

// Guarda de una vez los títulos y descripciones revisados en /admin/recursos/titulos.
// Solo escribe esos dos campos: ni el slug, ni el contenido, ni el precio. O se guardan todos o ninguno.
export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const cambios: unknown = body?.cambios;
  if (!Array.isArray(cambios) || cambios.length === 0 || cambios.length > 500) {
    return NextResponse.json({ error: "No hay cambios que guardar." }, { status: 400 });
  }

  const datos: { id: string; titulo: string; descripcion: string }[] = [];
  for (const c of cambios) {
    const { id, titulo, descripcion } = (c ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !/^[a-z0-9-]{1,50}$/i.test(id) || typeof titulo !== "string" || typeof descripcion !== "string") {
      return NextResponse.json({ error: "Los datos llegaron incompletos. Recargue la página e intente de nuevo." }, { status: 400 });
    }
    const falla = revisarTextos(titulo, descripcion);
    if (falla) return NextResponse.json({ ...falla, id }, { status: 400 });
    datos.push({ id, titulo: titulo.trim(), descripcion: descripcion.trim() });
  }

  const ids = [...new Set(datos.map((d) => d.id))];
  if (ids.length !== datos.length || (await prisma.recursoHtml.count({ where: { id: { in: ids } } })) !== ids.length) {
    return NextResponse.json({ error: "Alguno de los recursos ya no existe. Recargue la página; no se guardó nada." }, { status: 409 });
  }

  await prisma.$transaction(
    datos.map(({ id, titulo, descripcion }) =>
      prisma.recursoHtml.update({ where: { id }, data: { titulo, descripcion }, select: { id: true } })
    )
  );
  revalidateTag("recursos", { expire: 0 });
  return NextResponse.json({ guardados: datos.length });
}
