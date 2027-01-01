import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cancelar suscripción",
  robots: { index: false },
};

// Abrir el enlace del correo no da de baja: algunos antivirus abren solos todos los enlaces de un mensaje.
export default async function SuscribirCancelarPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <div className="max-w-lg mx-auto px-4 py-24 text-center">
      <h1 className="text-2xl font-serif font-semibold text-zinc-900 mb-3">
        ¿Cancelar tu suscripción?
      </h1>
      <p className="text-zinc-500 text-base leading-relaxed mb-8">
        Dejarás de recibir un correo cada vez que publique algo nuevo.
      </p>
      <form method="post" action="/api/subscribe/unsubscribe" className="flex flex-wrap items-center justify-center gap-3">
        <input type="hidden" name="token" value={typeof token === "string" ? token : ""} />
        <button type="submit" className="btn-primary">Cancelar suscripción</button>
        <Link href="/" className="btn-secondary">Seguir suscrito</Link>
      </form>
    </div>
  );
}
