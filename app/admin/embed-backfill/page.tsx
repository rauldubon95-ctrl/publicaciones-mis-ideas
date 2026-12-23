"use client";

import { useRef, useState } from "react";
import Link from "next/link";

interface Estado {
  status?: "en_progreso" | "completo";
  procesados?: number;
  errores?: number;
  ultimoId?: number;
  mensaje?: string;
  pendientes?: number;
  error?: string;
  detalle?: string;
}

export default function EmbedBackfillPage() {
  const [corriendo, setCorriendo] = useState(false);
  const [iteracion, setIteracion] = useState(0);
  const [estado, setEstado] = useState<Estado>({});
  const [log, setLog] = useState<string[]>([]);
  const detener = useRef(false);

  function agregarLog(msg: string) {
    setLog((prev) => [...prev.slice(-40), `[${new Date().toLocaleTimeString()}] ${msg}`]);
  }

  async function iniciarBackfill() {
    setCorriendo(true);
    detener.current = false;
    setIteracion(0);
    setEstado({});
    setLog([]);
    agregarLog("Actualizando el índice…");

    let iter = 0;
    let seguir = true;

    while (seguir) {
      iter++;
      setIteracion(iter);

      try {
        const res = await fetch("/api/admin/embed-backfill", { method: "POST" });
        const data: Estado = await res.json();

        if (!res.ok) {
          agregarLog(`❌ Error HTTP ${res.status}: ${data.error ?? "sin detalle"}`);
          if (data.detalle) agregarLog(`   Detalle: ${data.detalle}`);
          const anyData = data as unknown as {
            workerStatus?: number;
            workerBody?: string;
            diagnostico?: Record<string, unknown>;
          };
          if (anyData.workerStatus !== undefined) {
            agregarLog(`   Worker status: ${anyData.workerStatus}`);
          }
          if (anyData.workerBody) {
            agregarLog(`   Worker body: ${anyData.workerBody}`);
          }
          if (anyData.diagnostico) {
            agregarLog(`   Diagnóstico: ${JSON.stringify(anyData.diagnostico)}`);
          }
          setEstado(data);
          break;
        }

        setEstado(data);

        if (data.status === "completo") {
          agregarLog(`✅ Completo: ${data.procesados ?? "?"} fragmentos en el índice.`);
          seguir = false;
        } else {
          agregarLog(`Lote ${iter}: ${data.procesados ?? 0} listos${data.pendientes !== undefined ? `, faltan ${data.pendientes}` : ""}${data.errores ? `, ${data.errores} con error` : ""}`);
        }

        // Detener manual
        if (seguir && detener.current) {
          agregarLog("⏸ Detenido por el usuario.");
          break;
        }

        // Pausa entre lotes para no saturar Workers AI
        await new Promise((r) => setTimeout(r, 800));
      } catch (err) {
        agregarLog(`❌ Fallo de red: ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    setCorriendo(false);
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-6">
        <Link href="/admin" className="text-sm text-zinc-500 hover:underline">← Volver al admin</Link>
        <h1 className="text-2xl font-bold mt-2">Índice de búsqueda del asistente</h1>
        <p className="text-sm text-zinc-600 mt-1">
          Úsalo después de «Sincronizar artículos» o de publicar textos nuevos. Si se corta, vuelve a pulsar: sigue donde quedó.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded p-4 mb-6 text-sm text-amber-900">
        <strong>Qué cuenta:</strong> fragmentos, no artículos. Cada texto se corta en partes cortas para que el asistente
        encuentre el pasaje exacto, así que el número es mucho mayor que el de tus publicaciones. Deja esta pestaña abierta
        hasta que diga «Completo». El asistente puede tardar unos minutos más en usar lo nuevo.
      </div>

      <div className="flex gap-3 mb-6">
        <button
          onClick={iniciarBackfill}
          disabled={corriendo}
          className="px-6 py-3 bg-zinc-900 text-white rounded font-medium hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {corriendo ? `Actualizando… (lote ${iteracion})` : "Actualizar índice"}
        </button>
        {corriendo && (
          <button
            onClick={() => { detener.current = true; agregarLog("Deteniendo al terminar este lote…"); }}
            className="px-4 py-3 bg-white border border-zinc-300 rounded text-zinc-700 hover:bg-zinc-50"
          >
            Detener
          </button>
        )}
      </div>

      {(estado.procesados !== undefined || estado.status) && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-white border border-zinc-200 rounded p-4">
            <div className="text-xs text-zinc-500 uppercase tracking-wide">Fragmentos listos</div>
            <div className="text-3xl font-bold mt-1">{estado.procesados ?? 0}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded p-4">
            <div className="text-xs text-zinc-500 uppercase tracking-wide">Errores</div>
            <div className={`text-3xl font-bold mt-1 ${(estado.errores ?? 0) > 0 ? "text-red-600" : ""}`}>
              {estado.errores ?? 0}
            </div>
          </div>
          <div className="bg-white border border-zinc-200 rounded p-4">
            <div className="text-xs text-zinc-500 uppercase tracking-wide">Estado</div>
            <div className="text-sm font-medium mt-2">
              {estado.status === "completo" ? "✅ Completo" : corriendo ? "🔄 En progreso" : "⏸ Detenido"}
            </div>
          </div>
        </div>
      )}

      {log.length > 0 && (
        <div className="bg-zinc-900 text-zinc-100 rounded p-4 font-mono text-xs max-h-96 overflow-y-auto">
          {log.map((l, i) => (
            <div key={i} className="py-0.5">{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}
