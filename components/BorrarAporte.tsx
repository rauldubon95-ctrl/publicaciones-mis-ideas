"use client";

import { useState } from "react";

// Formulario para que una persona borre un aporte que hizo al asistente, con el
// código que recibió al enviarlo. Es la forma «expedita, sencilla y gratuita» de
// revocar el consentimiento: el borrado es inmediato, sin correos de por medio.
export default function BorrarAporte() {
  const [codigo, setCodigo] = useState("");
  const [estado, setEstado] = useState<"reposo" | "enviando">("reposo");
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "info" | "error"; texto: string } | null>(null);

  async function borrar(e: React.FormEvent) {
    e.preventDefault();
    if (!codigo.trim() || estado === "enviando") return;
    setEstado("enviando");
    setMensaje(null);
    try {
      const res = await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "borrar", codigo }),
      });
      const data = (await res.json()) as { borrados?: number; error?: string };
      if (!res.ok) {
        setMensaje({ tipo: "error", texto: data.error ?? "No se pudo borrar. Inténtalo de nuevo." });
      } else if ((data.borrados ?? 0) > 0) {
        setMensaje({ tipo: "ok", texto: "Listo: tu aporte fue borrado." });
        setCodigo("");
      } else {
        setMensaje({
          tipo: "info",
          texto: "No encontré ningún aporte con ese código. Quizá ya se borró (se borran solos al vencer el plazo) o el código tiene algún error.",
        });
      }
    } catch {
      setMensaje({ tipo: "error", texto: "No se pudo conectar. Inténtalo de nuevo." });
    } finally {
      setEstado("reposo");
    }
  }

  const colores = {
    ok: "border-green-300 bg-green-50 text-green-900",
    info: "border-zinc-300 bg-zinc-50 text-zinc-800",
    error: "border-red-300 bg-red-50 text-red-800",
  } as const;

  return (
    <form onSubmit={borrar} className="not-prose my-4 rounded-lg border border-zinc-300 bg-white p-4">
      <label htmlFor="codigo-aporte" className="block text-sm font-medium text-zinc-800">
        Código de tu aporte
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="codigo-aporte"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX"
          className="min-h-10 w-56 rounded-md border border-zinc-300 px-3 font-mono text-sm uppercase tracking-wider focus-visible:outline-2 focus-visible:outline-zinc-500"
        />
        <button
          type="submit"
          disabled={!codigo.trim() || estado === "enviando"}
          className="min-h-10 rounded-md bg-zinc-900 px-4 text-sm text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
        >
          {estado === "enviando" ? "Borrando…" : "Borrar mi aporte"}
        </button>
      </div>
      <div aria-live="polite" className="mt-3">
        {mensaje && <p className={`rounded-md border px-3 py-2 text-sm ${colores[mensaje.tipo]}`}>{mensaje.texto}</p>}
      </div>
    </form>
  );
}
