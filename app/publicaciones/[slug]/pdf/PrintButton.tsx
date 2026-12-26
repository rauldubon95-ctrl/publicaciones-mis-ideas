"use client";
import { useCallback, useEffect, useRef } from "react";

/**
 * Cuenta una descarga cuando alguien la pide, no cuando se abre esta página: los programas que recorren el sitio
 * abren la dirección directamente. Pedirla es haber pulsado «PDF» en el artículo (`desdeEnlace`; el cuadro de
 * imprimir sale solo y ya no hace falta pulsar nada más) o pulsar aquí «Descargar PDF». Una vez por apertura.
 */
export default function PrintButton({ publicacionId, desdeEnlace }: { publicacionId: string; desdeEnlace: boolean }) {
  const contada = useRef(false);

  const contar = useCallback(() => {
    if (contada.current) return;
    contada.current = true;
    fetch("/api/track/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicacionId }),
      keepalive: true,
    }).catch(() => {});
  }, [publicacionId]);

  useEffect(() => {
    // Recargar la página conserva el origen de la primera vez: no es otra descarga.
    const [navegacion] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (desdeEnlace && navegacion?.type === "navigate") contar();

    const timer = setTimeout(() => window.print(), 800);
    return () => clearTimeout(timer);
  }, [desdeEnlace, contar]);

  return (
    <button
      onClick={(e) => {
        if (e.isTrusted) contar();
        window.print();
      }}
      className="bg-white text-brand-800 font-medium px-4 py-1.5 rounded-sm text-sm hover:bg-brand-50 transition-colors"
    >
      Descargar PDF
    </button>
  );
}
