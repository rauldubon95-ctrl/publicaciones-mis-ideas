"use client";
import { useEffect, useRef } from "react";

type TipoContenido = "publicacion" | "recurso" | "comic";

const SEGUNDOS_A_LA_VISTA = 10;
// Gestos que hace una persona y que un programa que solo abre la página no hace.
const GESTOS = ["pointermove", "pointerdown", "touchstart", "wheel", "keydown"] as const;

export default function TrackView({
  tipo,
  contenidoId,
  // Compatibilidad con el prop anterior
  publicacionId,
}: {
  tipo?: TipoContenido;
  contenidoId?: string;
  publicacionId?: string;
}) {
  const tipoFinal = tipo ?? "publicacion";
  const idFinal = contenidoId ?? publicacionId ?? "";
  // Identificador de esta visita, que devuelve el servidor. Solo vive en memoria mientras la página está abierta.
  const vista = useRef<string | null>(null);

  useEffect(() => {
    if (!idFinal) return;
    let vigente = true;
    vista.current = null;
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: tipoFinal, contenidoId: idFinal }),
    })
      .then((r) => r.json())
      .then((d: { vista?: string }) => {
        if (vigente) vista.current = d.vista ?? null;
      })
      .catch((err) => {
        if (process.env.NODE_ENV === "development") {
          console.error("[TrackView] error al registrar vista:", err);
        }
      });
    return () => {
      vigente = false;
    };
  }, [tipoFinal, idFinal]);

  // La visita se cuenta igual que siempre (arriba). Esto solo avisa, una vez, de que hubo señales de una
  // persona: la página estuvo a la vista unos segundos y alguien movió el ratón, tocó o usó el teclado.
  // Así el panel separa lecturas de aperturas automáticas sin perder ninguna visita.
  useEffect(() => {
    if (tipoFinal !== "publicacion" || !idFinal) return;
    let segundos = 0;
    let huboGesto = false;
    let enviado = false;

    const alGesto = (e: Event) => {
      if (!e.isTrusted) return;
      huboGesto = true;
      quitarGestos();
      revisar();
    };
    const quitarGestos = () => GESTOS.forEach((g) => window.removeEventListener(g, alGesto));
    const revisar = () => {
      if (enviado || !huboGesto || !vista.current || segundos < SEGUNDOS_A_LA_VISTA) return;
      enviado = true;
      clearInterval(reloj);
      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: tipoFinal, contenidoId: idFinal, vista: vista.current, actividad: true }),
        keepalive: true,
      }).catch(() => {});
    };
    const reloj = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      segundos++;
      revisar();
    }, 1000);
    GESTOS.forEach((g) => window.addEventListener(g, alGesto, { passive: true }));

    return () => {
      clearInterval(reloj);
      quitarGestos();
    };
  }, [tipoFinal, idFinal]);

  return null;
}
