"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAXIMO_ARCHIVO_JUEGO } from "@/lib/juego";

interface Props {
  /** Ya hay una edición completa guardada: el archivo pasa a ser opcional. */
  existe: boolean;
  precioCentavos: number | null;
}

type Respuesta = {
  error?: string;
  campo?: "archivo" | "precio";
  nueva?: boolean;
  archivoNuevo?: boolean;
  precioCentavos?: number;
  contenido?: { lugares: number; fichas: number; casos: number };
};

// Aquí solo se elige el archivo y se escribe el precio. Lo demás lo decide el servidor (app/api/admin/juego).
export default function JuegoForm({ existe, precioCentavos }: Props) {
  const router = useRouter();
  const archivoRef = useRef<HTMLInputElement>(null);
  const precioRef = useRef<HTMLInputElement>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<{ texto: string; campo?: "archivo" | "precio" } | null>(null);
  const [listo, setListo] = useState("");

  function fallar(texto: string, campo?: "archivo" | "precio") {
    setError({ texto, campo });
    (campo === "precio" ? precioRef : archivoRef).current?.focus();
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError(null);
    setListo("");
    const archivo = datos.get("archivo");
    if (archivo instanceof File && archivo.size > MAXIMO_ARCHIVO_JUEGO) {
      return fallar("El archivo pesa más de 4 MB, el máximo que se puede subir aquí.", "archivo");
    }
    setGuardando(true);
    try {
      const res = await fetch("/api/admin/juego", { method: "POST", body: datos });
      if (res.status === 401) return router.replace("/admin/login");
      const r: Respuesta = await res.json().catch(() => ({}));
      if (!res.ok) return fallar(r.error ?? "No se pudo guardar. Intente de nuevo.", r.campo);
      const precio = `$${((r.precioCentavos ?? 0) / 100).toFixed(2)} USD`;
      setListo(
        r.archivoNuevo
          ? `${r.nueva ? "Publicada" : "Actualizada"} por ${precio}, con ${r.contenido?.lugares} lugares, ${r.contenido?.fichas} fichas y ${r.contenido?.casos} casos.`
          : `Precio guardado: ${precio}. El archivo no cambió.`
      );
      if (archivoRef.current) archivoRef.current.value = "";
      router.refresh();
    } catch {
      fallar("No hubo respuesta del servidor. Revise su conexión e intente de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-6">
      <div>
        <label htmlFor="archivo" className="block text-sm font-medium text-zinc-900">
          Archivo de la edición completa{existe && <span className="font-normal text-zinc-500"> (solo si va a cambiarlo)</span>}
        </label>
        <p id="archivo-ayuda" className="text-sm text-zinc-500 mt-0.5 mb-2">
          Se llama <strong className="font-medium text-zinc-700">observatorio.html</strong> y está en la carpeta dist/completa del repositorio del juego.
        </p>
        <input
          ref={archivoRef}
          id="archivo"
          name="archivo"
          type="file"
          accept=".html,text/html"
          required={!existe}
          aria-describedby="archivo-ayuda"
          aria-invalid={error?.campo === "archivo" || undefined}
          onChange={() => setError(null)}
          className="block w-full text-sm text-zinc-700 file:mr-3 file:px-4 file:py-2 file:rounded-sm file:border file:border-zinc-300 file:bg-white file:text-sm file:font-medium hover:file:bg-zinc-50"
        />
      </div>

      <div>
        <label htmlFor="precio" className="block text-sm font-medium text-zinc-900">Precio en dólares</label>
        <p id="precio-ayuda" className="text-sm text-zinc-500 mt-0.5 mb-2">Mínimo 1.00. Es lo que se cobra por PayPal.</p>
        <div className="relative max-w-40">
          <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">$</span>
          <input
            ref={precioRef}
            id="precio"
            name="precio"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            required
            defaultValue={precioCentavos ? (precioCentavos / 100).toFixed(2) : ""}
            aria-describedby="precio-ayuda"
            aria-invalid={error?.campo === "precio" || undefined}
            onChange={() => setError(null)}
            className="input pl-7"
          />
        </div>
      </div>

      <div role="alert">
        {error && <p className="border border-red-200 bg-red-50 text-red-800 px-4 py-3 text-sm rounded-sm">{error.texto}</p>}
      </div>

      <button type="submit" disabled={guardando} className="btn-primary px-6 py-2.5 disabled:opacity-60">
        {guardando ? "Guardando…" : existe ? "Guardar cambios" : "Publicar edición completa"}
      </button>

      <div role="status">
        {listo && <p className="border border-emerald-200 bg-emerald-50 text-emerald-900 px-4 py-3 text-sm rounded-sm">{listo}</p>}
      </div>

      <p className="text-sm text-zinc-500 border-t border-zinc-200 pt-4">
        Al guardar queda publicada y de pago. El título y la dirección los pone el sitio. Para retirarla de la venta, despublíquela en Recursos.
      </p>
    </form>
  );
}
