import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { RETENCION_APORTES_DIAS } from "@/lib/privacidadConfig";
import AportesAdminPanel from "@/components/AportesAdminPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Aportes del asistente | Admin", robots: { index: false, follow: false } };

export default async function AportesAdminPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="text-sm text-zinc-500 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Aportes del asistente</span>
      </nav>
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Aportes del asistente</h1>
      <p className="text-sm text-zinc-600 mb-3 max-w-2xl">
        Son preguntas y respuestas que las personas <strong>aceptaron expresamente</strong> compartir para mejorar
        el asistente. No llevan nombre, correo ni IP, y se borran solas a los {RETENCION_APORTES_DIAS} días.
      </p>
      <ul className="text-sm text-zinc-600 mb-8 max-w-2xl list-disc pl-5 space-y-1">
        <li>Úsalos para revisar a mano: mejorar instrucciones, recuperación o el banco de pruebas. No se entrenan modelos con ellos.</li>
        <li>No los copies a otros sistemas ni los compartas: la persona solo aceptó este uso.</li>
        <li>Si algún aporte contiene datos personales que se escaparon de la limpieza automática, bórralo aquí mismo.</li>
      </ul>
      <AportesAdminPanel retencionDias={RETENCION_APORTES_DIAS} />
    </div>
  );
}
