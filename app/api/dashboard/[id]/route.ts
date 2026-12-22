import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { tieneAccesoDashboard } from "@/lib/accesoDashboard";
import { enlaceTemporal, BUCKET_DATOS } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

// El visor de Office descarga el archivo al abrirse; una hora sobra y el enlace no sirve después.
const VIGENCIA_VISOR_S = 60 * 60;

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;

  const tablero = await prisma.tablero.findFirst({
    where: { OR: [{ id }, { slug: id }], publicado: true },
  });

  if (!tablero) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  const esPremium = tablero.esPremium && (tablero.precioCentavos ?? 0) > 0;

  if (esPremium) {
    const [admin, acceso] = await Promise.all([
      isAdminAuthorized(),
      tieneAccesoDashboard(tablero.id),
    ]);
    if (!admin && !acceso) {
      // Devolvemos solo metadata pública — sin archivoUrl ni preview — para
      // que el cliente sepa que debe mostrar el muro.
      return NextResponse.json({
        id: tablero.id,
        titulo: tablero.titulo,
        slug: tablero.slug,
        descripcion: tablero.descripcion,
        categoria: tablero.categoria,
        creadoAt: tablero.creadoAt,
        esPremium: true,
        precioCentavos: tablero.precioCentavos,
        resumenPublico: tablero.resumenPublico,
        requiereAcceso: true,
        esAdmin: admin,
      });
    }

    return NextResponse.json({ ...tablero, archivoUrl: await enlaceVisor(tablero.archivoUrl), esAdmin: admin });
  }

  return NextResponse.json({ ...tablero, archivoUrl: await enlaceVisor(tablero.archivoUrl) });
}

const enlaceVisor = (url: string) => enlaceTemporal(BUCKET_DATOS, url, VIGENCIA_VISOR_S).catch(() => null);
