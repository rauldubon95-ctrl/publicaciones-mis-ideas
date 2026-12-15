"use client";

import { useCallback, useEffect, useState } from "react";

interface Aporte {
  id: number;
  creadoAt: number;
  expiraAt: number;
  valor: "util" | "no_util" | string;
  contexto: string | null;
  pregunta: string;
  respuesta: string;
  comentario: string | null;
  avisoVersion: string;
  revisado: boolean;
}

interface Respuesta {
  aportes: Aporte[];
  siguiente: number | null;
  resumen: { ultimos30dias: { util: number; no_util: number }; aportesVigentes: number };
  error?: string;
}

const fmt = (ms: number) =>
  new Date(ms).toLocaleDateString("es-SV", { day: "2-digit", month: "short", year: "numeric" });

export default function AportesAdminPanel({ retencionDias }: { retencionDias: number }) {
  const [aportes, setAportes] = useState<Aporte[]>([]);
  const [resumen, setResumen] = useState<Respuesta["resumen"] | null>(null);
  const [siguiente, setSiguiente] = useState<number | null>(null);
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    async (antes: number | null, reemplazar: boolean) => {
      setCargando(true);
      setError(null);
      try {
        const q = new URLSearchParams({ limite: "30" });
        if (soloPendientes) q.set("pendientes", "1");
        if (antes !== null) q.set("antes", String(antes));
        const res = await fetch(`/api/admin/aportes?${q.toString()}`, { cache: "no-store" });
        const data = (await res.json()) as Respuesta;
        if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
        setAportes((prev) => (reemplazar ? data.aportes : [...prev, ...data.aportes]));
        setSiguiente(data.siguiente);
        setResumen(data.resumen);
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo cargar");
      } finally {
        setCargando(false);
      }
    },
    [soloPendientes]
  );

  useEffect(() => {
    void cargar(null, true);
  }, [cargar]);

  async function accion(a: "borrar" | "revisado", id: number, revisado?: boolean) {
    if (a === "borrar" && !window.confirm("¿Borrar este aporte? No se puede deshacer.")) return;
    const res = await fetch("/api/admin/aportes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: a, id, revisado }),
    });
    if (!res.ok) {
      setError("No se pudo completar la acción");
      return;
    }
    if (a === "borrar") {
      setAportes((prev) => prev.filter((x) => x.id !== id));
      setResumen((r) => (r ? { ...r, aportesVigentes: Math.max(0, r.aportesVigentes - 1) } : r));
    } else {
      setAportes((prev) =>
        soloPendientes && revisado !== false
          ? prev.filter((x) => x.id !== id)
          : prev.map((x) => (x.id === id ? { ...x, revisado: revisado !== false } : x))
      );
    }
  }

  const total = resumen ? resumen.ultimos30dias.util + resumen.ultimos30dias.no_util : 0;
  const pct = total > 0 && resumen ? Math.round((resumen.ultimos30dias.util / total) * 100) : null;

  return (
    <div>
      {resumen && (
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            ["Valoraciones (30 días)", String(total)],
            ["Útil", `${resumen.ultimos30dias.util}${pct !== null ? ` (${pct}%)` : ""}`],
            ["No útil", String(resumen.ultimos30dias.no_util)],
            ["Aportes vigentes", String(resumen.aportesVigentes)],
          ].map(([t, v]) => (
            <div key={t} className="rounded-lg border border-zinc-200 bg-white p-3">
              <dt className="text-xs text-zinc-500">{t}</dt>
              <dd className="text-xl font-semibold text-zinc-900">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} />
          Solo por revisar
        </label>
        <a
          href="/api/admin/aportes?exportar=1&descarga=1"
          className="text-sm underline underline-offset-2 text-zinc-700 hover:text-zinc-900"
        >
          Descargar todo (JSON)
        </a>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      {!cargando && aportes.length === 0 && !error && (
        <p className="text-sm text-zinc-500">
          {soloPendientes ? "No hay aportes por revisar." : "Todavía no hay aportes."}
        </p>
      )}

      <ul className="space-y-3">
        {aportes.map((a) => (
          <li key={a.id} className="rounded-lg border border-zinc-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mb-2">
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  a.valor === "util" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                }`}
              >
                {a.valor === "util" ? "👍 Útil" : "👎 No útil"}
              </span>
              <span>{fmt(a.creadoAt)}</span>
              <span>· se borra el {fmt(a.expiraAt)}</span>
              {a.contexto && <span>· desde: {a.contexto}</span>}
              <span title="Versión del aviso de privacidad que la persona aceptó">· aviso {a.avisoVersion}</span>
              {a.revisado && <span className="text-zinc-400">· revisado</span>}
            </div>
            <p className="text-sm font-medium text-zinc-900 whitespace-pre-wrap">{a.pregunta}</p>
            {a.comentario && (
              <p className="mt-2 text-sm text-zinc-700 border-l-2 border-zinc-300 pl-3 whitespace-pre-wrap">
                <span className="text-xs text-zinc-500 block">Comentario</span>
                {a.comentario}
              </p>
            )}
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-zinc-600">Ver la respuesta del asistente</summary>
              <p className="mt-2 text-sm text-zinc-700 whitespace-pre-wrap">{a.respuesta}</p>
            </details>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => accion("revisado", a.id, !a.revisado)}
                className="min-h-9 rounded-md border border-zinc-300 px-3 text-sm hover:bg-zinc-50"
              >
                {a.revisado ? "Marcar por revisar" : "Marcar revisado"}
              </button>
              <button
                type="button"
                onClick={() => accion("borrar", a.id)}
                className="min-h-9 rounded-md border border-red-300 px-3 text-sm text-red-700 hover:bg-red-50"
              >
                Borrar
              </button>
            </div>
          </li>
        ))}
      </ul>

      {cargando && <p className="mt-4 text-sm text-zinc-400">Cargando…</p>}
      {!cargando && siguiente !== null && (
        <button
          type="button"
          onClick={() => cargar(siguiente, false)}
          className="mt-4 min-h-9 rounded-md border border-zinc-300 px-4 text-sm hover:bg-zinc-50"
        >
          Cargar más
        </button>
      )}

      <p className="mt-8 text-xs text-zinc-400">
        Retención: {retencionDias} días desde el aporte. La limpieza corre cada día a las 05:23 UTC.
      </p>
    </div>
  );
}
