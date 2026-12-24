import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";
import { toSlug } from "@/lib/utils";
import { validarFicha, type Ficha } from "@/lib/infografias";

export const dynamic = "force-dynamic";

const MAX_FICHAS = 120;
/** Cuántas fichas en conflicto se nombran en el aviso; las demás solo se cuentan. */
const MAX_NOMBRADAS = 5;

/** Para emparejar cada imagen con su ficha. */
export async function GET() {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();
  return NextResponse.json(await prisma.comic.findMany({ where: { tipo: "infografia" }, select: { id: true, numero: true } }));
}

// Carga en bloque los textos de las infografías. O entran todas o ninguna. Volver a cargar el archivo
// actualiza los textos; no toca las imágenes, ni la pausa, ni la fecha de las fichas que no traen una.
// El número empareja cada imagen con su ficha: no puede quedar en dos (decisión 44).
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthorized())) return unauthorizedResponse();

  const body = (await req.json().catch(() => null)) as { fichas?: unknown } | null;
  if (!Array.isArray(body?.fichas) || body.fichas.length === 0 || body.fichas.length > MAX_FICHAS) {
    return NextResponse.json({ error: `El archivo debe traer entre 1 y ${MAX_FICHAS} fichas.` }, { status: 400 });
  }

  const fichas = new Map<string, Ficha>();
  const porNumero = new Map<number, string>();
  for (const [i, cruda] of body.fichas.entries()) {
    const f = validarFicha(cruda);
    if ("error" in f) return NextResponse.json({ error: `Ficha ${i + 1}: revise «${f.error}».` }, { status: 400 });
    const slug = toSlug(f.titulo);
    if (fichas.has(slug)) return NextResponse.json({ error: `Título repetido: «${f.titulo}».` }, { status: 400 });
    const otra = porNumero.get(f.numero);
    if (otra) return NextResponse.json({ error: `El número ${f.numero} está repetido en el archivo: «${otra}» y «${f.titulo}». No se guardó nada.` }, { status: 409 });
    fichas.set(slug, f);
    porNumero.set(f.numero, f.titulo);
  }

  const existentes = await prisma.comic.findMany({ where: { slug: { in: [...fichas.keys()] } }, select: { slug: true, titulo: true, tipo: true } });
  const ajeno = existentes.find((c) => c.tipo !== "infografia");
  if (ajeno) return NextResponse.json({ error: `Ya hay un cómic con el título «${ajeno.titulo}».` }, { status: 409 });

  // Las fichas que vienen en el archivo quedan fuera: toman el número que trae, y así pueden intercambiarlo.
  const ocupados = await prisma.comic.findMany({
    where: { tipo: "infografia", numero: { in: [...porNumero.keys()] }, slug: { notIn: [...fichas.keys()] } },
    orderBy: { numero: "asc" },
    select: { numero: true, titulo: true },
  });
  if (ocupados.length > 0) {
    const nombradas = ocupados.slice(0, MAX_NOMBRADAS).map((c) => `${c.numero} («${c.titulo}»)`).join(", ");
    const resto = ocupados.length > MAX_NOMBRADAS ? ` y ${ocupados.length - MAX_NOMBRADAS} más` : "";
    return NextResponse.json({
      error: `No se guardó nada. Números que ya usa otra infografía: ${nombradas}${resto}. Ponga números libres en el archivo; si solo quería corregir un título, hágalo en «Editar».`,
    }, { status: 409 });
  }

  await prisma.$transaction(
    [...fichas].map(([slug, f]) =>
      prisma.comic.upsert({ where: { slug }, update: f, create: { ...f, slug, tipo: "infografia", publicado: true }, select: { id: true } })
    )
  );
  revalidateTag("comics", { expire: 0 });
  return NextResponse.json({ creadas: fichas.size - existentes.length, actualizadas: existentes.length });
}
