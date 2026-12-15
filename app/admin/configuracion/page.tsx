import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { estadoConfiguracion } from "@/lib/configEstado";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Configuración | Admin", robots: { index: false, follow: false } };

export default async function ConfiguracionAdminPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const variables = estadoConfiguracion();
  const faltanRequeridas = variables.filter((v) => v.requerida && !v.presente);
  const faltanOpcionales = variables.filter((v) => !v.requerida && !v.presente);

  const grupos = new Map<string, typeof variables>();
  for (const v of variables) {
    grupos.set(v.grupo, [...(grupos.get(v.grupo) ?? []), v]);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="text-sm text-zinc-500 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Configuración</span>
      </nav>
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Configuración del servidor</h1>
      <p className="text-sm text-zinc-600 mb-6 max-w-2xl">
        Aquí solo se ve si cada variable de entorno <strong>existe</strong> en este despliegue. Nunca se
        muestra su valor. Se cambian en Vercel, en Settings → Environment Variables.
      </p>

      <div
        role="status"
        className={`rounded-lg border px-4 py-3 text-sm mb-8 ${
          faltanRequeridas.length === 0
            ? "border-green-200 bg-green-50 text-green-800"
            : "border-red-200 bg-red-50 text-red-800"
        }`}
      >
        {faltanRequeridas.length === 0 ? (
          <p>Todas las variables requeridas están presentes.</p>
        ) : (
          <p>
            Faltan {faltanRequeridas.length} variable{faltanRequeridas.length !== 1 ? "s" : ""} requerida
            {faltanRequeridas.length !== 1 ? "s" : ""}: <strong>{faltanRequeridas.map((v) => v.nombre).join(", ")}</strong>.
          </p>
        )}
        {faltanOpcionales.length > 0 && (
          <p className="mt-1 opacity-80">
            Opcionales sin configurar: {faltanOpcionales.map((v) => v.nombre).join(", ")}.
          </p>
        )}
      </div>

      <div className="space-y-6">
        {[...grupos.entries()].map(([grupo, items]) => (
          <section key={grupo} aria-labelledby={`g-${grupo}`}>
            <h2 id={`g-${grupo}`} className="text-sm font-semibold text-zinc-700 mb-2">{grupo}</h2>
            <ul className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg bg-white">
              {items.map((v) => (
                <li key={v.nombre} className="flex items-start gap-3 px-4 py-2.5">
                  <span
                    aria-label={v.presente ? "Presente" : v.requerida ? "Falta (requerida)" : "Falta (opcional)"}
                    className={`mt-0.5 text-sm font-semibold ${
                      v.presente ? "text-green-600" : v.requerida ? "text-red-600" : "text-amber-600"
                    }`}
                  >
                    {v.presente ? "✔" : "✘"}
                  </span>
                  <div className="min-w-0">
                    <code className="text-sm text-zinc-800">{v.nombre}</code>
                    {!v.requerida && <span className="ml-2 text-xs text-zinc-400">opcional</span>}
                    {v.nota && <p className="text-xs text-zinc-500 mt-0.5">{v.nota}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
