import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import JuegoForm from "@/components/JuegoForm";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { SLUG_JUEGO_COMPLETO } from "@/lib/juego";
import { validarEdicionCompleta } from "@/lib/juegoCompleto";
import { prisma } from "@/lib/prisma";
import { formatFecha } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Juego | Admin" };

export default async function AdminJuegoPage() {
  // El proxy solo comprueba la firma de la cookie; aquí se confirma que la sesión no esté revocada.
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const completa = await prisma.recursoHtml.findUnique({
    where: { slug: SLUG_JUEGO_COMPLETO },
    select: { contenido: true, publicado: true, esPremium: true, precioCentavos: true, actualizadoAt: true },
  });
  const revision = completa ? validarEdicionCompleta(completa.contenido) : null;
  const enVenta = !!completa && completa.publicado && completa.esPremium && (completa.precioCentavos ?? 0) >= 100;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <div className="flex items-start justify-between gap-4 mb-8 border-b border-zinc-200 pb-8">
        <div>
          <h1 className="text-3xl font-serif font-semibold text-zinc-900">Juego</h1>
          <p className="text-zinc-500 text-sm mt-1">Probar, publicar o actualizar la edición completa</p>
        </div>
        <Link href="/admin" className="btn-secondary shrink-0">← Admin</Link>
      </div>

      <section aria-label="Estado actual" className="mb-8 text-sm leading-relaxed">
        {!completa ? (
          <p className="text-zinc-600">
            La edición completa todavía no está subida. La página <Link href="/juego" className="underline underline-offset-2">/juego</Link> solo ofrece la gratuita.
          </p>
        ) : enVenta && revision?.ok ? (
          <p className="text-zinc-600">
            <strong className="text-zinc-900">En venta por ${(completa.precioCentavos! / 100).toFixed(2)} USD.</strong>{" "}
            {revision.contenido.lugares} lugares, {revision.contenido.fichas} fichas y {revision.contenido.casos} casos.
            Último cambio: {formatFecha(completa.actualizadoAt)}.{" "}
            <Link href="/juego" className="underline underline-offset-2">Ver la página del juego</Link>
          </p>
        ) : revision?.ok && !completa.publicado && completa.esPremium ? (
          <p className="text-zinc-600">
            <strong className="text-zinc-900">En prueba: solo usted puede jugarla.</strong>{" "}
            {revision.contenido.lugares} lugares, {revision.contenido.fichas} fichas y {revision.contenido.casos} casos.
            Último cambio: {formatFecha(completa.actualizadoAt)}.{" "}
            <Link href="/juego" className="underline underline-offset-2">Jugar en la página del juego</Link>
          </p>
        ) : (
          <p className="border border-amber-200 bg-amber-50 text-amber-900 rounded-sm px-4 py-3">
            {revision && !revision.ok
              ? "Lo que está guardado no es la edición completa. Suba el archivo correcto."
              : !completa.publicado
                ? "La edición completa está guardada como borrador: nadie puede comprarla. Al guardar aquí se publica."
                : "La edición completa no tiene precio y cualquiera puede abrirla gratis. Escriba el precio y guarde."}
          </p>
        )}
      </section>

      <JuegoForm existe={!!completa && !!revision?.ok} enVenta={!!completa?.publicado} precioCentavos={completa?.precioCentavos ?? null} />
    </div>
  );
}
