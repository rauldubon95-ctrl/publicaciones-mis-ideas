"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Cell,
} from "recharts";

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface Resumen {
  totalVistas: number; vistasEstesMes: number;
  /** Textos, libros, recursos y Excel. Solo las pedidas desde un enlace del sitio, salvo `sinConfirmarEsteMes`. */
  descargas: { total: number; esteMes: number; sinConfirmarEsteMes: number };
  totalPublicaciones: number; publicacionesPublicadas: number;
  totalComentarios: number; vistasUltimos7: number;
  totalVistasComics: number; totalVistasRecursos: number;
  /** Últimos 30 días. `medidas` deja fuera las visitas anteriores a la medición. */
  lectura: { medidas: number; conActividad: number };
}
interface DatoDia      { dia: string; total: number }
interface DatoMes      { mes: string; total: number }
interface TopArticulo  { titulo: string; slug: string; vistas: number; descargas: number }
interface Descargado {
  tipo: "texto" | "libro" | "recurso" | "tablero"; titulo: string; ruta: string;
  desdeEnlace: number; directas: number; sinClasificar: number; ultima: string;
}
interface DatoPais     { pais: string; total: number; medidas?: number; conActividad?: number }
interface DatoDispositivo { dispositivo: string; total: number }

interface SupabaseStats {
  dbBytes: number;
  storageBytes: number;
  storageArchivos: number;
  bucketExiste: boolean;
  limites: { dbBytes: number; storageBytes: number; bandwidthBytes: number };
}

interface Metricas {
  resumen: Resumen;
  graficos: { vistasPorDia: DatoDia[]; descargasPorDia: DatoDia[]; visitasPorMes: DatoMes[] };
  tablas: { descargasPorContenido: Descargado[]; topArticulos: TopArticulo[]; vistasPorPais: DatoPais[]; descargasPorPais: DatoPais[]; vistasPorDispositivo: DatoDispositivo[] };
  supabase: SupabaseStats;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const BANDERAS: Record<string, string> = {
  US:"🇺🇸", MX:"🇲🇽", CO:"🇨🇴", AR:"🇦🇷", ES:"🇪🇸", CL:"🇨🇱", PE:"🇵🇪",
  VE:"🇻🇪", EC:"🇪🇨", BO:"🇧🇴", UY:"🇺🇾", PY:"🇵🇾", CR:"🇨🇷", DO:"🇩🇴",
  GT:"🇬🇹", HN:"🇭🇳", SV:"🇸🇻", NI:"🇳🇮", PA:"🇵🇦", BR:"🇧🇷", DE:"🇩🇪",
  FR:"🇫🇷", GB:"🇬🇧", IT:"🇮🇹", CA:"🇨🇦", AU:"🇦🇺",
};

const NOMBRES_PAISES: Record<string, string> = {
  US:"Estados Unidos", MX:"México", CO:"Colombia", AR:"Argentina", ES:"España",
  CL:"Chile", PE:"Perú", VE:"Venezuela", EC:"Ecuador", BO:"Bolivia", UY:"Uruguay",
  PY:"Paraguay", CR:"Costa Rica", DO:"Rep. Dominicana", GT:"Guatemala", HN:"Honduras",
  SV:"El Salvador", NI:"Nicaragua", PA:"Panamá", BR:"Brasil", DE:"Alemania",
  FR:"Francia", GB:"Reino Unido", IT:"Italia", CA:"Canadá", AU:"Australia",
};

function nombrePais(codigo: string) {
  if (codigo === "Desconocido") return "Desconocido";
  return `${BANDERAS[codigo] ?? "🌐"} ${NOMBRES_PAISES[codigo] ?? codigo}`;
}

function formatDia(dia: string) {
  const [,m,d] = dia.split("-");
  return `${d}/${m}`;
}

function pct(valor: number, total: number) {
  if (!total) return 0;
  return Math.round((valor / total) * 100);
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ─── Tarjeta de métrica ───────────────────────────────────────────────────────
function Metrica({ label, valor, sub, color = "zinc" }: {
  label: string; valor: number | string; sub?: string; color?: string
}) {
  const colores: Record<string, string> = {
    zinc: "border-zinc-200",
    brand: "border-brand-600 bg-brand-50",
    emerald: "border-emerald-400 bg-emerald-50",
    amber: "border-amber-400 bg-amber-50",
  };
  return (
    <div className={`bg-white border-l-4 ${colores[color]} border border-r-zinc-200 border-t-zinc-200 border-b-zinc-200 p-5`}>
      <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-2">{label}</p>
      <p className="text-3xl font-serif font-semibold text-zinc-900">{valor.toLocaleString()}</p>
      {sub && <p className="text-xs text-zinc-400 mt-1">{sub}</p>}
    </div>
  );
}

// ─── Qué se ha descargado ─────────────────────────────────────────────────────
const TIPO_DESCARGA = { texto: "PDF de un texto", libro: "Libro", recurso: "Recurso", tablero: "Excel" };
const ORIGENES = [
  { campo: "desdeEnlace", nombre: "Desde tu sitio" },
  { campo: "directas", nombre: "Directas o automáticas" },
  { campo: "sinClasificar", nombre: "Sin clasificar" },
] as const;

function QueSeDescarga({ filas }: { filas: Descargado[] }) {
  return (
    <section className="bg-white border border-zinc-200 p-6 mb-6">
      <h2 id="h-descargas" className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-4">
        Qué se ha descargado — desde el inicio
      </h2>
      {filas.length === 0 ? (
        <p className="text-sm text-zinc-600">Todavía no hay descargas.</p>
      ) : (
        <div role="region" aria-labelledby="h-descargas" tabIndex={0} className="@container max-h-[32rem] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-sm @max-xl:block">
            <thead className="sticky top-0 z-10 bg-white text-xs text-zinc-500 @max-xl:hidden">
              <tr>
                <th scope="col" className="border-b border-zinc-200 pb-2 text-left font-medium">Contenido</th>
                {ORIGENES.map((o) => (
                  <th key={o.campo} scope="col" className="w-28 border-b border-zinc-200 pb-2 pl-4 text-right align-bottom font-medium">{o.nombre}</th>
                ))}
                <th scope="col" className="w-28 border-b border-zinc-200 pb-2 pl-4 pr-2 text-right align-bottom font-medium">Última</th>
              </tr>
            </thead>
            <tbody className="@max-xl:block">
              {filas.map((f) => (
                <tr key={f.ruta} className="@max-xl:block @max-xl:border-b @max-xl:border-zinc-200 @max-xl:py-3 @xl:[&>*]:border-b @xl:[&>*]:border-zinc-100 @xl:[&>*]:py-2.5">
                  <th scope="row" className="text-left font-normal @max-xl:block">
                    <Link href={f.ruta} target="_blank" className="font-medium text-zinc-800 hover:text-brand-700">{f.titulo}</Link>
                    <span className="block text-xs text-zinc-500">{TIPO_DESCARGA[f.tipo]}</span>
                  </th>
                  {ORIGENES.map((o) => (
                    <td key={o.campo} className="tabular-nums @max-xl:block @xl:pl-4 @xl:text-right">
                      <span className="text-zinc-500 @xl:hidden">{o.nombre}: </span>
                      <span className={f[o.campo] === 0 ? "text-zinc-500" : "text-zinc-900"}>{f[o.campo].toLocaleString()}</span>
                    </td>
                  ))}
                  <td className="whitespace-nowrap tabular-nums text-zinc-600 @max-xl:block @xl:pl-4 @xl:pr-2 @xl:text-right">
                    <span className="text-zinc-500 @xl:hidden">Última: </span>
                    {f.ultima.split("-").reverse().join("/")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="mt-4 max-w-2xl list-disc space-y-1 pl-4 text-xs text-zinc-500">
        <li><strong>Desde tu sitio:</strong> alguien pulsó un enlace o botón de descarga en tus páginas. Es lo que cuentan los demás números de esta pantalla.</li>
        <li><strong>Directas o automáticas:</strong> pidieron el archivo sin pasar por tu página. Puede ser un programa o alguien con un enlace directo.</li>
        <li><strong>Sin clasificar:</strong> anteriores a esta medición; no se puede saber de dónde vinieron.</li>
        <li>Un PDF de texto se cuenta al pulsar «PDF» o «Descargar PDF»; el sitio no puede saber si al final se guardó. Tus descargas como administrador no se cuentan, y las de infografías no se registran.</li>
      </ul>
    </section>
  );
}

// ─── Indicador Supabase ───────────────────────────────────────────────────────
function IndicadorSupabase({ stats }: { stats: SupabaseStats }) {
  const { dbBytes, storageBytes, storageArchivos, bucketExiste, limites } = stats;
  const pctDb      = Math.min(Math.round((dbBytes      / limites.dbBytes)      * 100), 100);
  const pctStorage = Math.min(Math.round((storageBytes / limites.storageBytes) * 100), 100);

  function colorBarra(p: number) {
    if (p >= 80) return "bg-red-500";
    if (p >= 50) return "bg-amber-500";
    return "bg-emerald-500";
  }

  function alerta(p: number) {
    if (p >= 80) return "⚠ Cerca del límite — considera hacer limpieza o actualizar el plan.";
    if (p >= 50) return "Uso moderado — bien por ahora.";
    return "En zona segura.";
  }

  return (
    <div className="bg-white border border-zinc-200 p-6">
      <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-5">
        Uso de Supabase — Plan gratuito
      </h3>

      <div className="space-y-5">
        {/* Base de datos */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="font-medium text-zinc-700">Base de datos</span>
            <span className="text-zinc-500">
              {formatBytes(dbBytes)} <span className="text-zinc-300">/ {formatBytes(limites.dbBytes)}</span>
            </span>
          </div>
          <div className="h-2.5 bg-zinc-100 rounded-full overflow-hidden">
            <div className={`h-full ${colorBarra(pctDb)} rounded-full transition-all`} style={{ width: `${pctDb}%` }} />
          </div>
          <div className="flex justify-between mt-1">
            <p className="text-xs text-zinc-400">{pctDb}% utilizado</p>
            <p className="text-xs text-zinc-300">{alerta(pctDb)}</p>
          </div>
        </div>

        {/* Almacenamiento */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="font-medium text-zinc-700">Almacenamiento (imágenes)</span>
            <span className="text-zinc-500">
              {formatBytes(storageBytes)} <span className="text-zinc-300">/ {formatBytes(limites.storageBytes)}</span>
            </span>
          </div>
          <div className="h-2.5 bg-zinc-100 rounded-full overflow-hidden">
            <div className={`h-full ${colorBarra(pctStorage)} rounded-full transition-all`} style={{ width: `${pctStorage}%` }} />
          </div>
          <div className="flex justify-between mt-1">
            <p className="text-xs text-zinc-400">{pctStorage}% · {storageArchivos} archivo{storageArchivos !== 1 ? "s" : ""}</p>
            {!bucketExiste && (
              <p className="text-xs text-red-400">Bucket &quot;comics&quot; no encontrado</p>
            )}
          </div>
        </div>

        {/* Ancho de banda */}
        <div className="pt-4 border-t border-zinc-100">
          <p className="text-xs font-medium text-zinc-500 mb-2">Límites del plan gratuito (referencia)</p>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Base de datos", valor: "500 MB" },
              { label: "Storage",       valor: "1 GB" },
              { label: "Bandwidth",     valor: "5 GB/mes" },
            ].map((item) => (
              <div key={item.label} className="border border-zinc-100 rounded-sm p-2.5">
                <p className="text-xs text-zinc-400">{item.label}</p>
                <p className="text-sm font-semibold text-zinc-700 mt-0.5">{item.valor}</p>
                <p className="text-xs text-emerald-600 mt-0.5">Gratis</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-zinc-300 mt-3 text-center">
            Plan Pro (referencia, confirma en supabase.com/pricing): $25 USD/mes · 8 GB DB · 100 GB Storage · 250 GB Bandwidth
          </p>
          <p className="text-xs text-zinc-400 mt-2 text-center">
            La base de datos y el almacenamiento se miden arriba. El ancho de banda <strong>no</strong> se mide aquí: míralo en el panel de Supabase.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Tráfico y cuándo mirar Vercel ────────────────────────────────────────────
// Importante: aquí solo se puede mostrar lo que cuenta ESTE sitio (una visita por
// persona cada pocas horas, sin bots). Vercel cobra por otras cosas (datos
// transferidos, peticiones, tiempo de funciones) que solo ve en su propio panel,
// así que NO se calcula aquí ningún «porcentaje del plan».
function SeguimientoUso({ visitasPorMes }: { visitasPorMes: DatoMes[] }) {
  const maximo = Math.max(...visitasPorMes.map((m) => m.total), 1);
  const mesActual = new Date().toISOString().slice(0, 7);
  const nombreMes = (mes: string) =>
    new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("es", { month: "short", timeZone: "UTC" });

  return (
    <div className="bg-white border border-zinc-200 p-6 mt-6">
      <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-4">
        Tráfico y cuándo mirar Vercel
      </h3>

      {visitasPorMes.length === 0 ? (
        <p className="text-zinc-300 text-sm mb-5">Sin datos aún</p>
      ) : (
        <div className="mb-5">
          <p className="text-xs font-medium text-zinc-500 mb-3">Visitas a tus textos por mes</p>
          <div className="flex items-end gap-3 h-28">
            {visitasPorMes.map((m) => (
              <div key={m.mes} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                <span className="text-xs text-zinc-500 tabular-nums">{m.total.toLocaleString()}</span>
                <div
                  className={`w-full rounded-xs ${m.mes === mesActual ? "bg-brand-300" : "bg-brand-600"}`}
                  style={{ height: `${Math.max(Math.round((m.total / maximo) * 100), 4)}%` }}
                />
                <span className="text-[10px] text-zinc-400 capitalize">
                  {nombreMes(m.mes)}{m.mes === mesActual ? " *" : ""}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-zinc-400 mt-2">* mes en curso, todavía incompleto.</p>
        </div>
      )}

      <div className="border border-zinc-200 bg-zinc-50 rounded-sm p-4 text-sm text-zinc-700 space-y-3">
        <p>
          <strong>Estas visitas no son lo que Vercel mide.</strong> Aquí se cuenta una visita por persona cada pocas horas y
          se dejan fuera los bots que se identifican como tales. Vercel, en cambio, no cobra por visitas sino por <em>uso</em>: datos transferidos,
          peticiones y tiempo de las funciones, que incluyen bots, imágenes y archivos. Por eso no se puede calcular desde
          aquí «cuánto falta» para pagar.
        </p>
        <p>
          <strong>Dónde ver el uso real:</strong> en tu cuenta de Vercel, en la sección de uso (<em>Usage</em>). Conviene
          mirarla una vez al mes; Vercel también te avisa por correo cuando te acercas a un límite. Lo que aquí sí sirve es
          ver si el tráfico <em>sube</em>: si las barras crecen mes a mes, revisa Vercel con más frecuencia.
        </p>
        <p>
          <strong>Otra cosa que revisar, aparte del tráfico:</strong> el plan gratuito de Vercel (Hobby) está pensado para
          proyectos personales. Tu sitio cobra por libros, recursos y servicios, así que confirma en los términos de Vercel
          (vercel.com/pricing) si ese uso permite seguir en el plan gratuito. No lo he podido verificar por ti.
        </p>
      </div>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function MetricasPage() {
  const router = useRouter();
  const [data, setData] = useState<Metricas | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    fetch("/api/admin/metricas")
      .then((r) => {
        if (r.status === 401) { router.replace("/admin/login"); return null; }
        return r.json();
      })
      .then((d) => { if (d) setData(d); })
      .finally(() => setCargando(false));
  }, [router]);

  if (cargando) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-zinc-400 text-sm">Cargando métricas…</p>
      </div>
    );
  }

  if (!data) return null;

  const { resumen, graficos, tablas } = data;

  // Fusionar vistas y descargas en un solo array para el gráfico
  const diasSet = new Set([
    ...graficos.vistasPorDia.map((d) => d.dia),
    ...graficos.descargasPorDia.map((d) => d.dia),
  ]);
  const graficoLinea = Array.from(diasSet).sort().map((dia) => ({
    dia,
    vistas: graficos.vistasPorDia.find((d) => d.dia === dia)?.total ?? 0,
    descargas: graficos.descargasPorDia.find((d) => d.dia === dia)?.total ?? 0,
  }));

  const totalPaises = tablas.vistasPorPais.reduce((s, p) => s + p.total, 0);
  const totalDisp   = tablas.vistasPorDispositivo.reduce((s, d) => s + d.total, 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      {/* Encabezado */}
      <div className="flex items-start justify-between mb-10 border-b border-zinc-200 pb-8">
        <div>
          <h1 className="text-3xl font-serif font-semibold text-zinc-900">Métricas</h1>
          <p className="text-zinc-400 text-sm mt-1">Últimos 30 días · actualizado en tiempo real</p>
        </div>
        <Link href="/admin" className="btn-secondary text-xs">← Volver al admin</Link>
      </div>

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
        <Metrica
          label="Visitas este mes"
          valor={resumen.vistasEstesMes}
          sub={`${resumen.totalVistas.toLocaleString()} en total`}
          color="brand"
        />
        <Metrica
          label="Descargas este mes"
          valor={resumen.descargas.esteMes}
          sub={`${resumen.descargas.total.toLocaleString()} en total · ${resumen.descargas.sinConfirmarEsteMes.toLocaleString()} más sin confirmar este mes`}
          color="emerald"
        />
        <Metrica
          label="Artículos publicados"
          valor={resumen.publicacionesPublicadas}
          sub={`${resumen.totalPublicaciones} en total`}
        />
        <Metrica
          label="Comentarios"
          valor={resumen.totalComentarios}
          sub="todos los artículos"
        />
      </div>

      {/* Segunda fila: cómics y recursos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
        <Metrica
          label="Vistas de cómics"
          valor={resumen.totalVistasComics}
          sub="visitas únicas acumuladas"
          color="amber"
        />
        <Metrica
          label="Vistas de recursos"
          valor={resumen.totalVistasRecursos}
          sub="visitas únicas acumuladas"
          color="amber"
        />
        <Metrica
          label="Visitas últimos 7 días"
          valor={resumen.vistasUltimos7}
          sub="artículos solamente"
        />
        <Metrica
          label="Total contenido"
          valor={resumen.totalPublicaciones + (resumen.totalVistasComics > 0 ? 1 : 0)}
          sub="artículos + secciones activas"
        />
      </div>

      {/* Personas y programas */}
      <section aria-labelledby="h-lectura" className="bg-white border border-zinc-200 p-6 mb-6">
        <h2 id="h-lectura" className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-4">
          ¿Personas o programas? — últimos 30 días
        </h2>
        {resumen.lectura.medidas === 0 ? (
          <p className="text-sm text-zinc-600">
            Todavía no hay visitas medidas. La medición empezó el 22 de diciembre de 2026; las visitas anteriores no se
            pueden clasificar.
          </p>
        ) : (
          <>
            <p className="text-sm text-zinc-700">
              <strong className="font-serif text-2xl text-zinc-900 tabular-nums">
                {resumen.lectura.conActividad.toLocaleString()}
              </strong>{" "}
              de {resumen.lectura.medidas.toLocaleString()} visitas a textos ({pct(resumen.lectura.conActividad, resumen.lectura.medidas)}%)
              tuvieron señales de una persona.
            </p>
            <div className="mt-3 h-1.5 bg-zinc-100 rounded-full overflow-hidden" aria-hidden="true">
              <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct(resumen.lectura.conActividad, resumen.lectura.medidas)}%` }} />
            </div>
          </>
        )}
        <p className="mt-3 text-xs text-zinc-500 max-w-2xl">
          Señales de una persona: la página estuvo a la vista al menos 10 segundos y alguien movió el ratón, tocó la
          pantalla o usó el teclado. El resto solo abrió la página: suelen ser programas automáticos, pero también quien
          entra y sale enseguida. Los demás números de visitas de esta pantalla siguen contándolas todas.
        </p>
      </section>

      <QueSeDescarga filas={tablas.descargasPorContenido} />

      {/* Gráfico de tendencia */}
      <div className="bg-white border border-zinc-200 p-6 mb-6">
        <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-5">
          Visitas y descargas — últimos 30 días
        </h3>
        {graficoLinea.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-zinc-300 text-sm">
            Sin datos aún — los datos aparecerán conforme lleguen visitas
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={graficoLinea} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="gVistas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#2d4270" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#2d4270" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gDescargas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#059669" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis dataKey="dia" tickFormatter={formatDia} tick={{ fontSize: 10, fill: "#a1a1aa" }} />
              <YAxis tick={{ fontSize: 10, fill: "#a1a1aa" }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ fontSize: 12, border: "1px solid #e4e4e7", borderRadius: 4 }}
                labelFormatter={(label: unknown) => formatDia(String(label))}
              />
              <Area type="monotone" dataKey="vistas"    name="Visitas"    stroke="#2d4270" fill="url(#gVistas)"    strokeWidth={1.5} dot={false} />
              <Area type="monotone" dataKey="descargas" name="Descargas"  stroke="#059669" fill="url(#gDescargas)" strokeWidth={1.5} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
        {/* Top artículos */}
        <div className="bg-white border border-zinc-200 p-6">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-4">
            Top artículos por visitas
          </h3>
          {tablas.topArticulos.length === 0 ? (
            <p className="text-zinc-300 text-sm">Sin datos aún</p>
          ) : (
            <div className="space-y-3">
              {tablas.topArticulos.map((a, i) => (
                <div key={a.slug} className="flex items-center gap-3">
                  <span className="text-xs font-mono text-zinc-300 w-4 shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/publicaciones/${a.slug}`}
                      target="_blank"
                      className="text-sm font-medium text-zinc-800 hover:text-brand-700 truncate block"
                    >
                      {a.titulo}
                    </Link>
                    <p className="text-xs text-zinc-400">
                      {a.vistas} visitas · {a.descargas} PDFs
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dispositivos */}
        <div className="bg-white border border-zinc-200 p-6">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-4">
            Tipo de dispositivo
          </h3>
          {tablas.vistasPorDispositivo.length === 0 ? (
            <p className="text-zinc-300 text-sm">Sin datos aún</p>
          ) : (
            <div className="space-y-3">
              {tablas.vistasPorDispositivo.map((d) => {
                const p = pct(d.total, totalDisp);
                const iconos: Record<string, string> = { computadora: "🖥", telefono: "📱", tablet: "📲", desktop: "🖥", mobile: "📱" };
                const nombres: Record<string, string> = { computadora: "Computadora", telefono: "Teléfono", tablet: "Tableta", desktop: "Escritorio", mobile: "Móvil" };
                return (
                  <div key={d.dispositivo}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-600">{iconos[d.dispositivo] ?? "💻"} {nombres[d.dispositivo] ?? d.dispositivo}</span>
                      <span className="text-zinc-400">{d.total} · {p}%</span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-600 rounded-full" style={{ width: `${p}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Gráfico de barras de dispositivos */}
          {tablas.vistasPorDispositivo.length > 0 && (
            <div className="mt-5 pt-5 border-t border-zinc-100">
              <ResponsiveContainer width="100%" height={80}>
                <BarChart data={tablas.vistasPorDispositivo} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
                  <XAxis dataKey="dispositivo" tick={{ fontSize: 10, fill: "#a1a1aa" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#a1a1aa" }} allowDecimals={false} />
                  <Bar dataKey="total" radius={[3, 3, 0, 0]}>
                    {tablas.vistasPorDispositivo.map((_, i) => (
                      <Cell key={i} fill={["#1e2f52", "#4a5f8a", "#bcc5de"][i % 3]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
        {/* Países - visitas */}
        <div className="bg-white border border-zinc-200 p-6">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-4">
            Visitantes por país
          </h3>
          {tablas.vistasPorPais.length === 0 ? (
            <p className="text-zinc-300 text-sm">Sin datos aún</p>
          ) : (
            <div className="space-y-2.5">
              {tablas.vistasPorPais.map((p) => {
                const porcentaje = pct(p.total, totalPaises);
                return (
                  <div key={p.pais}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-700">{nombrePais(p.pais)}</span>
                      <span className="text-zinc-400">{p.total} · {porcentaje}%</span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-700 rounded-full" style={{ width: `${porcentaje}%` }} />
                    </div>
                    {(p.medidas ?? 0) > 0 && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Con señales de una persona: {p.conActividad} de {p.medidas} medidas
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Países - descargas */}
        <div className="bg-white border border-zinc-200 p-6">
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-4">
            Descargas por país
          </h3>
          {tablas.descargasPorPais.length === 0 ? (
            <p className="text-zinc-500 text-sm">Todavía no hay descargas hechas desde tu sitio en los últimos 30 días.</p>
          ) : (
            <div className="space-y-2.5">
              {tablas.descargasPorPais.map((p) => {
                const total = tablas.descargasPorPais.reduce((s, x) => s + x.total, 0);
                const porcentaje = pct(p.total, total);
                return (
                  <div key={p.pais}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-700">{nombrePais(p.pais)}</span>
                      <span className="text-zinc-400">{p.total} · {porcentaje}%</span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${porcentaje}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Indicadores Supabase */}
      <IndicadorSupabase stats={data.supabase} />

      {/* Tráfico y cuándo mirar Vercel */}
      <SeguimientoUso visitasPorMes={graficos.visitasPorMes ?? []} />
    </div>
  );
}
