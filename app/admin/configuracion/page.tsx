import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { estadoConfiguracion, variablesSinUso } from "@/lib/configEstado";
import { REMITENTE } from "@/lib/contacto";
import { chequearDependencias, type EstadoDependencia } from "@/lib/healthChecks";
import { estadoTablas, estadoWebhookPaypal } from "@/lib/estadoSistema";
import { AREAS } from "@/lib/tablasInfo";
import { PARTES } from "@/lib/respaldo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estado del sitio | Admin", robots: { index: false, follow: false } };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type Nivel = "ok" | "aviso" | "mal";

const COLOR: Record<Nivel, string> = {
  ok: "border-green-200 bg-green-50 text-green-800",
  aviso: "border-amber-200 bg-amber-50 text-amber-800",
  mal: "border-red-200 bg-red-50 text-red-800",
};
const PUNTO: Record<Nivel, string> = { ok: "bg-green-500", aviso: "bg-amber-500", mal: "bg-red-500" };

interface Servicio {
  nombre: string;
  que: string;
  nivel: Nivel;
  detalle: string;
}

function servicioDesdeChequeo(nombre: string, que: string, e: EstadoDependencia): Servicio {
  return e.ok
    ? { nombre, que, nivel: "ok", detalle: `Responde (${e.latencyMs} ms).` }
    : { nombre, que, nivel: "mal", detalle: `No responde: ${e.error ?? "sin detalle"}.` };
}

export default async function ConfiguracionAdminPage() {
  if (!(await isAdminAuthorized())) redirect("/admin/login");

  const variables = estadoConfiguracion();
  const sinUso = variablesSinUso();
  const [salud, tablas, paypal] = await Promise.all([
    chequearDependencias(),
    estadoTablas().catch(() => []),
    estadoWebhookPaypal().catch(() => null),
  ]);

  const presente = (nombre: string) => variables.find((v) => v.nombre === nombre)?.presente ?? false;

  const servicios: Servicio[] = [
    servicioDesdeChequeo("Base de datos", "Donde viven tus textos, suscriptores y ventas (Supabase).", salud.db),
    servicioDesdeChequeo("Archivos", "Portadas, PDFs y cómics (Supabase Storage).", salud.storage),
    servicioDesdeChequeo("Asistente de IA", "El asistente que responde sobre tus textos (Cloudflare).", salud.worker),
    {
      nombre: "Correo",
      que: "Confirmaciones, enlaces de compra y avisos a suscriptores (Resend).",
      nivel: presente("RESEND_API_KEY") ? "ok" : "mal",
      detalle:
        presente("RESEND_API_KEY")
          ? `Configurado. Quien recibe tus correos ve: ${REMITENTE}. No se prueba desde aquí para no enviar correos de verdad.`
          : "Falta la llave: no sale ningún correo.",
    },
    {
      nombre: "Pagos",
      que: "Cobro de libros, artículos y donaciones (PayPal).",
      nivel:
        presente("PAYPAL_CLIENT_ID") && presente("PAYPAL_CLIENT_SECRET") && presente("PAYPAL_ENV") ? "ok" : "mal",
      detalle:
        presente("PAYPAL_CLIENT_ID") && presente("PAYPAL_CLIENT_SECRET") && presente("PAYPAL_ENV")
          ? "Configurado. No se prueba desde aquí para no crear cobros."
          : "Faltan datos de PayPal: no se puede cobrar.",
    },
  ];

  // PayPal debería avisar por su cuenta de cada pago. Si hay pagos pero ningún aviso, es sospechoso.
  const paypalSinAvisos = paypal !== null && paypal.pagosCompletados90d > 0 && paypal.avisosRecibidos === 0;
  if (paypal) {
    servicios.push({
      nombre: "Avisos automáticos de PayPal",
      que: "PayPal le avisa al sitio, por su cuenta, cuando un pago se completa (webhook).",
      nivel: paypalSinAvisos ? "aviso" : "ok",
      detalle: paypalSinAvisos
        ? `Hay ${paypal.pagosCompletados90d} pago${paypal.pagosCompletados90d === 1 ? "" : "s"} completado${paypal.pagosCompletados90d === 1 ? "" : "s"} en 90 días, pero PayPal nunca le ha avisado al sitio. Los pagos se cierran solo si el comprador vuelve a tu página. Revisa en tu cuenta de PayPal (sección de desarrolladores → Webhooks) que la dirección de tu sitio esté registrada.`
        : paypal.avisosRecibidos > 0
          ? `Han llegado ${paypal.avisosRecibidos} aviso${paypal.avisosRecibidos === 1 ? "" : "s"} de PayPal.`
          : "Todavía no hay pagos en los últimos 90 días, así que no hay nada que comprobar.",
    });
  }

  const faltanRequeridas = variables.filter((v) => v.requerida && !v.presente);
  const faltanOpcionales = variables.filter((v) => !v.requerida && !v.presente);
  const problemas = servicios.filter((s) => s.nivel === "mal").length;
  const avisos = servicios.filter((s) => s.nivel === "aviso").length + faltanRequeridas.length;
  const nivelGeneral: Nivel = problemas > 0 || faltanRequeridas.length > 0 ? "mal" : avisos > 0 ? "aviso" : "ok";

  const grupos = new Map<string, typeof variables>();
  for (const v of variables) grupos.set(v.grupo, [...(grupos.get(v.grupo) ?? []), v]);

  const totalBytes = tablas.reduce((s, t) => s + t.bytes, 0);
  const sinDescribir = tablas.filter((t) => !t.info);
  const tablasPorArea = AREAS.map((area) => ({
    area,
    filas: tablas.filter((t) => t.info?.area === area),
  })).filter((g) => g.filas.length > 0);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <nav aria-label="Ruta" className="text-sm text-zinc-500 mb-6 flex items-center gap-1">
        <Link href="/admin" className="hover:text-zinc-700">Admin</Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-700">Estado del sitio</span>
      </nav>
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Estado del sitio</h1>
      <p className="text-sm text-zinc-600 mb-6 max-w-2xl">
        Una revisión rápida de las piezas que hacen funcionar tu sitio: si están conectadas, qué falta por completar y
        qué guarda tu base de datos. No es algo que tengas que tocar a diario; sirve para saber <strong>qué falla y por qué</strong>.
        Aquí nunca se muestran contraseñas ni claves, solo si existen.
      </p>

      <div role="status" className={`rounded-lg border px-4 py-3 text-sm mb-8 ${COLOR[nivelGeneral]}`}>
        {nivelGeneral === "ok" && <p className="font-medium">Todo en orden: los servicios responden y no falta nada requerido.</p>}
        {nivelGeneral === "aviso" && <p className="font-medium">Funciona, pero hay algo que conviene revisar (abajo).</p>}
        {nivelGeneral === "mal" && (
          <p className="font-medium">
            Hay algo que no funciona: {problemas > 0 ? `${problemas} servicio${problemas === 1 ? "" : "s"} sin responder` : ""}
            {problemas > 0 && faltanRequeridas.length > 0 ? " y " : ""}
            {faltanRequeridas.length > 0
              ? `${faltanRequeridas.length} dato${faltanRequeridas.length === 1 ? "" : "s"} requerido${faltanRequeridas.length === 1 ? "" : "s"} sin configurar`
              : ""}
            .
          </p>
        )}
      </div>

      {/* 1. Servicios */}
      <section aria-labelledby="h-servicios" className="mb-10">
        <h2 id="h-servicios" className="text-sm font-semibold text-zinc-700 mb-1">1. Servicios conectados</h2>
        <p className="text-xs text-zinc-500 mb-3">
          Se comprueban ahora mismo, al abrir esta pantalla. Si uno falla, esa parte del sitio no funciona.
        </p>
        <ul className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg bg-white">
          {servicios.map((s) => (
            <li key={s.nombre} className="flex items-start gap-3 px-4 py-3">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[s.nivel]}`} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-800">{s.nombre}</p>
                <p className="text-xs text-zinc-500">{s.que}</p>
                <p className={`text-xs mt-1 ${s.nivel === "ok" ? "text-zinc-500" : s.nivel === "aviso" ? "text-amber-700" : "text-red-700"}`}>
                  {s.detalle}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Qué falta */}
      <section aria-labelledby="h-faltan" className="mb-10">
        <h2 id="h-faltan" className="text-sm font-semibold text-zinc-700 mb-1">2. Qué falta por completar</h2>
        {faltanRequeridas.length === 0 ? (
          <p className="text-sm text-zinc-600 border border-zinc-200 rounded-lg bg-white px-4 py-3">
            Nada: todo lo necesario está puesto.
          </p>
        ) : (
          <>
            <ul className="space-y-3">
              {faltanRequeridas.map((v) => (
                <li
                  key={v.nombre}
                  className={`rounded-lg border px-4 py-3 ${COLOR.mal}`}
                >
                  <p className="text-sm font-medium">
                    {v.etiqueta} <span className="text-xs font-normal opacity-70">· obligatorio</span>
                  </p>
                  <p className="text-xs mt-1">{v.paraQue}</p>
                  <p className="text-xs mt-1 opacity-80">Si falta: {v.siFalta}</p>
                  <p className="text-xs mt-1 opacity-70">
                    Nombre en Vercel: <code>{v.nombre}</code>
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-600">
              <p className="font-medium text-zinc-700 mb-1">Cómo se agrega un dato que falta</p>
              <ol className="list-decimal pl-4 space-y-0.5">
                <li>Entra a vercel.com, abre el proyecto de tu sitio y ve a <em>Settings → Environment Variables</em>.</li>
                <li>Escribe el nombre exacto (el que aparece arriba como «Nombre en Vercel») y su valor, y guarda.</li>
                <li>Vuelve a desplegar el sitio (<em>Deployments → Redeploy</em>): los datos nuevos se leen en el siguiente despliegue. Elige el más reciente que diga <em>Ready</em>, no uno <em>Canceled</em>.</li>
              </ol>
              <p className="mt-2 text-zinc-400">Los nombres exactos de los menús de Vercel pueden cambiar con el tiempo.</p>
            </div>
          </>
        )}
        {faltanOpcionales.length > 0 && (
          <details className="mt-3 text-sm text-zinc-600">
            <summary className="cursor-pointer select-none">
              Datos opcionales que no has puesto ({faltanOpcionales.length}): el sitio funciona sin ellos
            </summary>
            <ul className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
              {faltanOpcionales.map((v) => (
                <li key={v.nombre} className="px-4 py-3 text-xs">
                  <p className="text-sm font-medium text-zinc-800">{v.etiqueta}</p>
                  <p className="mt-1">{v.paraQue}</p>
                  <p className="mt-1">Sin él: {v.siFalta}</p>
                  <code className="mt-1 block text-zinc-500">{v.nombre}</code>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* 3. Detalle de configuración */}
      <section aria-labelledby="h-detalle" className="mb-10">
        <details>
          <summary id="h-detalle" className="text-sm font-semibold text-zinc-700 cursor-pointer select-none">
            3. Lista completa de datos de configuración ({variables.length})
          </summary>
          <div className="space-y-6 mt-3">
            {[...grupos.entries()].map(([grupo, items]) => (
              <div key={grupo}>
                <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">{grupo}</h3>
                <ul className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg bg-white">
                  {items.map((v) => (
                    <li key={v.nombre} className="flex items-start gap-3 px-4 py-2.5">
                      <span
                        aria-label={v.presente ? "Presente" : v.requerida ? "Falta (obligatorio)" : "Falta (opcional)"}
                        className={`mt-0.5 text-sm font-semibold ${
                          v.presente ? "text-green-600" : v.requerida ? "text-red-600" : "text-amber-600"
                        }`}
                      >
                        {v.presente ? "✔" : "✘"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-800">
                          {v.etiqueta}
                          {!v.requerida && <span className="ml-2 text-xs text-zinc-400">opcional</span>}
                        </p>
                        <p className="text-xs text-zinc-500">{v.paraQue}</p>
                        {v.nota && <p className="text-xs text-zinc-400 mt-0.5">{v.nota}</p>}
                        <code className="text-[11px] text-zinc-400">{v.nombre}</code>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
        <details className="mt-3">
          <summary className="text-sm font-semibold text-zinc-700 cursor-pointer select-none">
            Datos que están en Vercel y el sitio no usa ({sinUso.length})
          </summary>
          {sinUso.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Ninguno: todo lo que hay se usa.</p>
          ) : (
            <>
              <p className="mt-2 text-xs text-zinc-500">
                Solo se ven los nombres. El código no lee ninguno de estos. Los que empiezan por <code>POSTGRES</code> o{" "}
                <code>SUPABASE</code> suele ponerlos la integración de Supabase: si es así, se quitan desde la integración, no uno por uno.
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {sinUso.map((n) => (
                  <li key={n} className="rounded border border-zinc-200 bg-white px-2 py-1"><code className="text-xs break-all text-zinc-700">{n}</code></li>
                ))}
              </ul>
            </>
          )}
        </details>
      </section>

      {/* 4. Base de datos */}
      <section aria-labelledby="h-tablas" className="mb-10">
        <h2 id="h-tablas" className="text-sm font-semibold text-zinc-700 mb-1">4. Qué guarda tu base de datos</h2>
        {tablas.length === 0 ? (
          <p className="text-sm text-zinc-500">No se pudo leer la lista de tablas.</p>
        ) : (
          <>
            <p className="text-xs text-zinc-500 mb-3">
              {tablas.length} tablas · {formatBytes(totalBytes)} en total. «Filas» es una cifra aproximada; «vacía» quiere
              decir que la función existe pero todavía no ha guardado nada. Las marcadas con{" "}
              <span className="text-violet-700">datos personales</span> tienen plazos de conservación (ver el aviso de privacidad).
            </p>
            {sinDescribir.length > 0 && (
              <p className="mb-3 text-xs text-amber-800 border border-amber-200 bg-amber-50 rounded-lg px-3 py-2">
                Hay tablas sin describir en <code>lib/tablasInfo.ts</code>: {sinDescribir.map((t) => t.tabla).join(", ")}.
              </p>
            )}
            <div className="space-y-5">
              {tablasPorArea.map(({ area, filas }) => (
                <div key={area}>
                  <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">{area}</h3>
                  <ul className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg bg-white">
                    {filas.map((t) => (
                      <li key={t.tabla} className="flex items-start gap-3 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-zinc-800">
                            <code>{t.tabla}</code>
                            {t.info?.personales && <span className="ml-2 text-xs text-violet-700">datos personales</span>}
                          </p>
                          <p className="text-xs text-zinc-500">{t.info?.descripcion}</p>
                        </div>
                        <div className="shrink-0 text-right text-xs tabular-nums text-zinc-500">
                          <p>{t.filas === 0 ? <span className="text-amber-700">vacía</span> : `≈ ${t.filas.toLocaleString("es")} filas`}</p>
                          <p className="text-zinc-400">{formatBytes(t.bytes)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* 5. Respaldo */}
      <section aria-labelledby="h-respaldo" className="mb-4">
        <h2 id="h-respaldo" className="text-sm font-semibold text-zinc-700 mb-1">5. Descargar un respaldo</h2>
        <p className="text-xs text-zinc-500 mb-3 max-w-2xl">
          Una copia de lo que hay ahora mismo en el sitio. Conviene descargar «Textos y datos» una vez al mes, y los
          archivos cuando agregues libros, cómics o tableros. Los libros y los cómics pesan más: pueden tardar unos minutos.
        </p>
        <ul className="flex flex-wrap gap-2">
          {Object.entries(PARTES).map(([parte, { etiqueta }]) => (
            <li key={parte}>
              {/* <a> y no <Link>: Link la pediría por adelantado y generaría el respaldo sin que nadie lo pida. */}
              <a href={`/api/admin/respaldo?parte=${parte}`} download className="btn-secondary text-sm">
                {etiqueta}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-amber-800 border border-amber-200 bg-amber-50 rounded-lg px-3 py-2 max-w-2xl">
          «Textos y datos» contiene correos de suscriptores y compradores. Guárdalo en un lugar privado y no lo subas a GitHub.
        </p>
      </section>
    </div>
  );
}
