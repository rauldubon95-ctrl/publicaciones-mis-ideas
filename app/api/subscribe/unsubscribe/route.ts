import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://rauldubon.org";

// Los correos enviados antes de enero de 2027 enlazan aquí: se les lleva a la página con el botón.
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";
  return NextResponse.redirect(`${BASE_URL}/suscribir/cancelar?token=${encodeURIComponent(token)}`);
}

// El botón de /suscribir/cancelar. La respuesta es la misma exista o no el token.
export async function POST(req: NextRequest) {
  const token = (await req.formData().catch(() => null))?.get("token");
  if (typeof token === "string" && token) {
    await prisma.subscription.updateMany({
      where: { token: token.replaceAll("\0", ""), status: { not: "UNSUBSCRIBED" } },
      data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() },
    });
  }
  return NextResponse.redirect(`${BASE_URL}/suscribir/cancelado`, 303);
}
