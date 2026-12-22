"use client";
import { useEffect, useRef, useState } from "react";

// Abre el juego a pantalla completa y le guarda la partida.
//
// El juego corre en un iframe aislado (sandbox sin `allow-same-origin`), donde `localStorage` no
// existe. En vez de quitar el aislamiento, el juego manda la partida con postMessage y esta página
// la guarda. Solo se atiende al propio iframe y solo se aceptan dos claves de texto con tope de
// tamaño: aunque el contenido del marco fuera hostil, no podría leer ni escribir nada más.
const PREFIJO = "observatorio:v3:";
const CLAVES = ["partida", "opciones"];
const MAXIMO = 200_000;

interface Props {
  src: string;
  titulo: string;
  etiqueta: string;
  /** La edición completa está a la venta en esta misma página, en #completa. */
  ofreceCompleta?: boolean;
}

export default function JuegoMarco({ src, titulo, etiqueta, ofreceCompleta = false }: Props) {
  const [abierto, setAbierto] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const marco = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!abierto) return;
    dialogo.current?.showModal();

    function atender(ev: MessageEvent) {
      const juego = marco.current?.contentWindow;
      if (!juego || ev.source !== juego || ev.data?.observatorio !== 1) return;
      const { tipo, clave, valor } = ev.data as { tipo?: unknown; clave?: unknown; valor?: unknown };

      if (tipo === "hola") {
        const valores: Record<string, string> = {};
        try {
          for (const c of CLAVES) {
            const v = localStorage.getItem(PREFIJO + c);
            if (v !== null) valores[c] = v;
          }
        } catch {
          return; // el navegador no deja guardar: el juego lo avisa y ofrece su código de partida
        }
        // El marco tiene origen opaco, así que no hay otro destino posible que "*". No es información sensible.
        juego.postMessage({ observatorio: 1, tipo: "datos", valores, completa: ofreceCompleta }, "*");
      } else if (tipo === "guardar") {
        if (typeof clave !== "string" || !CLAVES.includes(clave)) return;
        if (typeof valor !== "string" || valor.length > MAXIMO) return;
        try {
          localStorage.setItem(PREFIJO + clave, valor);
        } catch {
          // sin espacio: se sigue jugando
        }
      } else if (tipo === "completa") {
        dialogo.current?.close();
        document.getElementById("completa")?.scrollIntoView();
      }
    }
    window.addEventListener("message", atender);
    return () => window.removeEventListener("message", atender);
  }, [abierto, ofreceCompleta]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex items-center justify-center gap-2.5 bg-brand-700 hover:bg-brand-800 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-base shadow-xs w-full sm:w-auto"
      >
        <svg aria-hidden="true" className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 5.14v13.72a1 1 0 001.54.84l10.3-6.86a1 1 0 000-1.68L9.54 4.3A1 1 0 008 5.14z" />
        </svg>
        {etiqueta}
      </button>

      {abierto && (
        <dialog
          ref={dialogo}
          onClose={() => setAbierto(false)}
          aria-label={titulo}
          className="m-0 p-0 w-full h-dvh max-w-none max-h-none bg-[#1a1423] open:flex flex-col"
        >
          <div className="shrink-0 h-10 px-3 flex items-center justify-between gap-3 text-sm text-zinc-300">
            <span className="truncate">{titulo}</span>
            <button
              type="button"
              onClick={() => dialogo.current?.close()}
              className="shrink-0 px-3 py-1.5 font-medium text-white hover:bg-white/10 rounded-sm transition-colors"
            >
              Salir
            </button>
          </div>
          <iframe
            ref={marco}
            src={src}
            // Sin allow-same-origin a propósito: scripts + mismo origen anularían el aislamiento.
            sandbox="allow-scripts allow-forms"
            referrerPolicy="no-referrer"
            allow="clipboard-write"
            title={titulo}
            onLoad={() => marco.current?.focus()}
            className="flex-1 min-h-0 w-full border-0"
          />
        </dialog>
      )}
    </>
  );
}
