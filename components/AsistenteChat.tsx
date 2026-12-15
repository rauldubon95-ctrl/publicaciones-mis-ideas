"use client";

import { useState, useRef, useEffect, useId } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AVISO_VERSION, LIMITES_APORTE, RETENCION_APORTES_DIAS } from "@/lib/privacidadConfig";

// Mapea la ruta actual del sitio al contexto que se envía al Worker.
// El Worker valida el valor contra su propia whitelist server-side, así
// que enviar un valor no listado es inofensivo (se normaliza a "general").
type ContextoAgente = "general" | "home" | "publicacion" | "libro" | "donacion";
function contextoDesdeRuta(pathname: string | null): ContextoAgente {
  if (!pathname || pathname === "/") return "home";
  if (pathname.startsWith("/publicaciones")) return "publicacion";
  if (pathname.startsWith("/libros")) return "libro";
  if (pathname.startsWith("/donar")) return "donacion";
  return "general";
}

type Valoracion = "util" | "no_util";
type EstadoAporte = "oculto" | "abierto" | "enviando" | "enviado" | "error";

interface Mensaje {
  rol: "usuario" | "asistente";
  texto: string;
  fuentes?: string[];
  error?: boolean;
  confianza?: "alta" | "media" | "baja";
  advertencia?: string;
  // Retroalimentación (solo respuestas reales del asistente)
  pregunta?: string;            // la pregunta que originó esta respuesta
  contexto?: ContextoAgente;
  valor?: Valoracion;           // 👍 / 👎 (contador anónimo, sin texto)
  aporte?: EstadoAporte;        // oferta de colaborar (requiere consentimiento expreso)
  acepto?: boolean;             // casilla de consentimiento (nunca premarcada)
  comentario?: string;
  codigo?: string;              // código para borrar el aporte
  errorAporte?: string;
}

export default function AsistenteChat() {
  const [abierto, setAbierto] = useState(false);
  const [pregunta, setPregunta] = useState("");
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cargando, setCargando] = useState(false);
  const [restantes, setRestantes] = useState<number | null>(null);
  const LIMITE_CHARS = 1500;
  const [tokenPremium, setTokenPremium] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    fetch("/api/asistente/token")
      .then((r) => r.json())
      .then((data: { token: string | null }) => {
        setTokenPremium(data.token);
      })
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    if (abierto) {
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      endRef.current?.scrollIntoView({ behavior: reducir ? "auto" : "smooth" });
      inputRef.current?.focus();
    }
  }, [abierto, mensajes]);

  async function enviar() {
    const texto = pregunta.trim();
    if (!texto || cargando) return;

    setMensajes((prev) => [...prev, { rol: "usuario", texto }]);
    setPregunta("");
    setCargando(true);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (tokenPremium) headers["X-Premium-Token"] = tokenPremium;

      const res = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          pregunta: texto,
          contexto: contextoDesdeRuta(pathname),
        }),
      });

      const data = await res.json() as {
        respuesta?: string;
        fuentes?: string[];
        error?: string;
        mensaje?: string;
        restantes?: number;
        esPremium?: boolean;
        confianza?: "alta" | "media" | "baja";
        advertencia?: string;
      };

      if (!res.ok) {
        const msg =
          res.status === 429
            ? data.mensaje ?? "Límite diario alcanzado. Vuelve mañana."
            : data.error ?? "Error del servidor.";
        setMensajes((prev) => [...prev, { rol: "asistente", texto: msg, error: true }]);
      } else {
        setMensajes((prev) => [
          ...prev,
          {
            rol: "asistente",
            texto: data.respuesta ?? "",
            fuentes: data.fuentes,
            confianza: data.confianza,
            advertencia: data.advertencia,
            pregunta: texto,
            contexto: contextoDesdeRuta(pathname),
          },
        ]);
        if (!data.esPremium && typeof data.restantes === "number") {
          setRestantes(data.restantes);
        }
      }
    } catch {
      setMensajes((prev) => [
        ...prev,
        { rol: "asistente", texto: "No se pudo conectar con el asistente.", error: true },
      ]);
    } finally {
      setCargando(false);
    }
  }

  function actualizarMensaje(i: number, cambios: Partial<Mensaje>) {
    setMensajes((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...cambios } : m)));
  }

  // 👍/👎: solo suma un contador anónimo. No viaja ni se guarda ningún texto.
  async function valorar(i: number, valor: Valoracion) {
    actualizarMensaje(i, { valor, aporte: "oculto" });
    try {
      await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "valorar", valor }),
      });
    } catch {
      // La valoración es un extra: si falla no se molesta a la persona.
    }
  }

  // Guardar pregunta y respuesta SOLO si la persona marcó la casilla.
  async function enviarAporte(i: number) {
    const m = mensajes[i];
    if (!m || !m.acepto || !m.valor || !m.pregunta) return; // sin consentimiento no se envía nada
    actualizarMensaje(i, { aporte: "enviando", errorAporte: undefined });
    try {
      const res = await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "aporte",
          acepto: true,
          avisoVersion: AVISO_VERSION,
          valor: m.valor,
          contexto: m.contexto ?? "general",
          pregunta: m.pregunta,
          respuesta: m.texto,
          comentario: (m.comentario ?? "").trim(),
        }),
      });
      const data = (await res.json()) as { codigo?: string; error?: string };
      if (res.ok && data.codigo) {
        actualizarMensaje(i, { aporte: "enviado", codigo: data.codigo, comentario: "" });
      } else {
        actualizarMensaje(i, { aporte: "error", errorAporte: data.error ?? "No se pudo guardar el aporte." });
      }
    } catch {
      actualizarMensaje(i, { aporte: "error", errorAporte: "No se pudo conectar. No se guardó nada." });
    }
  }

  function manejarTecla(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      // Con teclados IME (japonés, chino, coreano) el Enter confirma el
      // carácter que se está componiendo: no debe enviar el mensaje.
      // keyCode 229 cubre a Safari, que resetea isComposing antes de tiempo.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      enviar();
    }
  }

  const esPremium = !!tokenPremium;

  return (
    <aside aria-label="Asistente de IA">
      {/* Botón flotante */}
      <button
        onClick={() => setAbierto((v) => !v)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-zinc-900 text-white shadow-xl flex items-center justify-center hover:bg-zinc-700 transition-colors"
        aria-label={abierto ? "Cerrar asistente de ciencias sociales" : "Abrir asistente de ciencias sociales"}
        aria-expanded={abierto}
        aria-controls="panel-asistente"
      >
        {abierto ? (
          <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg aria-hidden="true" className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
          </svg>
        )}
      </button>

      {/* Panel de chat */}
      {abierto && (
        <div id="panel-asistente" className="fixed bottom-24 right-6 z-50 w-[360px] max-w-[calc(100vw-1.5rem)] bg-white border border-zinc-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-zinc-900 text-white px-4 py-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center text-xs font-bold shrink-0">
              RD
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium leading-none">Asistente de Raúl Dubón</p>
              <p className="text-xs text-zinc-400 mt-0.5">Ciencias sociales · IA</p>
            </div>
            {esPremium ? (
              <span className="text-xs text-amber-400 shrink-0 font-medium">Sin límite</span>
            ) : restantes !== null ? (
              <span className="text-xs text-zinc-400 shrink-0">{restantes} restantes</span>
            ) : null}
            {mensajes.length > 0 && (
              <button
                onClick={() => setMensajes([])}
                title="Limpiar conversación"
                aria-label="Limpiar conversación"
                className="text-zinc-500 hover:text-zinc-300 transition-colors shrink-0 ml-1"
              >
                <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            )}
          </div>

          {/* Mensajes */}
          <div
            role="log"
            aria-label="Conversación con el asistente"
            className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[min(30rem,60vh)] min-h-[200px]"
          >
            {mensajes.length === 0 && (
              <div className="text-center text-zinc-500 text-xs mt-4 px-4">
                <p className="mb-2 text-2xl" aria-hidden="true">📚</p>
                <p>Pregúntame sobre los artículos y publicaciones de Raúl Dubón.</p>
                {!esPremium && (
                  <p className="mt-1">5 consultas gratuitas por día</p>
                )}
              </div>
            )}

            {mensajes.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.rol === "usuario" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                    m.rol === "usuario"
                      ? "bg-zinc-900 text-white rounded-br-sm"
                      : m.error
                      ? "bg-red-50 text-red-700 border border-red-200 rounded-bl-sm"
                      : "bg-zinc-100 text-zinc-800 rounded-bl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.texto}</p>
                  {m.advertencia && (
                    <p className="text-xs text-amber-600 mt-1.5 border-t border-amber-100 pt-1.5 italic">
                      {m.advertencia}
                    </p>
                  )}
                  {m.fuentes && m.fuentes.length > 0 && (
                    <div className="mt-1.5 border-t border-zinc-200 pt-1.5">
                      <p className="text-xs text-zinc-600">
                        Fuentes: {m.fuentes.join(" · ")}
                      </p>
                      {m.confianza && m.confianza !== "alta" && (
                        <p className={`text-xs mt-0.5 ${m.confianza === "media" ? "text-amber-500" : "text-red-400"}`}>
                          Confianza: {m.confianza}
                        </p>
                      )}
                    </div>
                  )}
                  {m.rol === "asistente" && !m.error && m.confianza !== undefined && m.pregunta && (
                    <RetroalimentacionMensaje
                      mensaje={m}
                      onValorar={(v) => valorar(i, v)}
                      onCambios={(c) => actualizarMensaje(i, c)}
                      onEnviar={() => enviarAporte(i)}
                    />
                  )}
                </div>
              </div>
            ))}

            {cargando && (
              <div className="flex justify-start">
                <div aria-hidden="true" className="bg-zinc-100 rounded-xl rounded-bl-sm px-4 py-2.5 flex gap-1">
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full motion-safe:animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full motion-safe:animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full motion-safe:animate-bounce" />
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="border-t border-zinc-100 p-3 flex flex-col gap-1.5">
            <div className="flex gap-2 items-end">
              <textarea
                ref={inputRef}
                value={pregunta}
                onChange={(e) => setPregunta(e.target.value)}
                onKeyDown={manejarTecla}
                aria-label="Escribe tu pregunta al asistente"
                placeholder="Escribe tu pregunta…"
                rows={1}
                maxLength={LIMITE_CHARS}
                disabled={cargando}
                className="flex-1 resize-none text-sm border border-zinc-200 rounded-lg px-3 py-2 focus:outline-hidden focus:ring-2 focus:ring-zinc-500 disabled:opacity-50 max-h-24 overflow-y-auto"
                style={{ minHeight: "38px" }}
              />
              <button
                onClick={enviar}
                disabled={!pregunta.trim() || cargando}
                className="w-9 h-9 shrink-0 bg-zinc-900 text-white rounded-lg flex items-center justify-center hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Enviar"
              >
                <svg aria-hidden="true" className="w-4 h-4 rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </div>
            {pregunta.length > 0 && (
              <p className={`text-right text-xs pr-1 ${pregunta.length >= LIMITE_CHARS * 0.9 ? "text-red-600" : "text-zinc-500"}`}>
                {pregunta.length}/{LIMITE_CHARS}
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

// ── Retroalimentación de una respuesta ───────────────────────────────────────
// 1) ¿Te sirvió? 👍 👎  → solo un contador anónimo.
// 2) Después, una OFERTA (no una condición) de colaborar: si la persona acepta de
//    forma expresa, se guarda esa pregunta y esa respuesta para revisarlas. La
//    casilla viene sin marcar y, sin marcarla, el botón de enviar no se activa.
function RetroalimentacionMensaje({
  mensaje,
  onValorar,
  onCambios,
  onEnviar,
}: {
  mensaje: Mensaje;
  onValorar: (v: Valoracion) => void;
  onCambios: (c: Partial<Mensaje>) => void;
  onEnviar: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const estado = mensaje.aporte ?? "oculto";
  const idCasilla = useId();

  async function copiar() {
    if (!mensaje.codigo) return;
    try {
      await navigator.clipboard.writeText(mensaje.codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* si el navegador no deja copiar, la persona puede seleccionar el código */
    }
  }

  return (
    <div className="mt-1.5 border-t border-zinc-200 pt-1.5 text-xs text-zinc-600">
      {!mensaje.valor ? (
        <div className="flex items-center gap-2">
          <span>¿Te sirvió esta respuesta?</span>
          <button
            type="button"
            onClick={() => onValorar("util")}
            className="min-h-8 min-w-8 rounded-md border border-zinc-300 bg-white px-2 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-zinc-500"
            aria-label="Sí, me sirvió"
          >
            <span aria-hidden="true">👍</span>
          </button>
          <button
            type="button"
            onClick={() => onValorar("no_util")}
            className="min-h-8 min-w-8 rounded-md border border-zinc-300 bg-white px-2 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-zinc-500"
            aria-label="No me sirvió"
          >
            <span aria-hidden="true">👎</span>
          </button>
        </div>
      ) : (
        <p role="status">Gracias por tu valoración.</p>
      )}

      {mensaje.valor && estado === "oculto" && (
        <button
          type="button"
          onClick={() => onCambios({ aporte: "abierto" })}
          className="mt-1 underline underline-offset-2 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-500"
        >
          ¿Quieres ayudar a mejorar el asistente?
        </button>
      )}

      {(estado === "abierto" || estado === "enviando" || estado === "error") && (
        <form
          className="mt-2 space-y-2 rounded-lg border border-zinc-300 bg-white p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            onEnviar();
          }}
        >
          <p className="font-medium text-zinc-800">Ayúdame a mejorar el asistente</p>
          <p>
            Si aceptas, guardo <strong>esta pregunta y esta respuesta</strong> (y tu comentario, si escribes uno)
            para revisarlas yo mismo. <strong>No guardo tu nombre, correo ni IP.</strong> Se borran solas a los{" "}
            {RETENCION_APORTES_DIAS} días, o antes si lo pides con un código que recibirás. No se usan para
            entrenar modelos ni se comparten. Si no aceptas, no se guarda nada.
          </p>
          <p>Por favor, no escribas datos personales tuyos ni de otras personas.</p>
          <label className="block">
            <span className="block text-zinc-700">Comentario (opcional)</span>
            <textarea
              value={mensaje.comentario ?? ""}
              onChange={(e) => onCambios({ comentario: e.target.value })}
              maxLength={LIMITES_APORTE.comentario}
              rows={2}
              className="mt-0.5 w-full resize-none rounded-md border border-zinc-300 px-2 py-1 text-xs focus-visible:outline-2 focus-visible:outline-zinc-500"
              placeholder="¿Qué faltó o qué estuvo mal?"
            />
          </label>
          <div className="flex items-start gap-2">
            <input
              id={idCasilla}
              type="checkbox"
              checked={mensaje.acepto === true}
              onChange={(e) => onCambios({ acepto: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <label htmlFor={idCasilla} className="text-zinc-800">
              Sí, acepto que se guarden esta pregunta y esta respuesta con ese fin. Puedo borrarlas cuando quiera.{" "}
              <Link href="/privacidad" target="_blank" rel="noopener" className="underline underline-offset-2">
                Aviso de privacidad
              </Link>
            </label>
          </div>
          {mensaje.errorAporte && (
            <p role="alert" className="text-red-700">
              {mensaje.errorAporte}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!mensaje.acepto || estado === "enviando"}
              className="min-h-8 rounded-md bg-zinc-900 px-3 text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
            >
              {estado === "enviando" ? "Enviando…" : "Enviar aporte"}
            </button>
            <button
              type="button"
              onClick={() => onCambios({ aporte: "oculto", acepto: false, comentario: "", errorAporte: undefined })}
              className="min-h-8 rounded-md border border-zinc-300 px-3 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-zinc-500"
            >
              No, gracias
            </button>
          </div>
        </form>
      )}

      {estado === "enviado" && mensaje.codigo && (
        <div role="status" className="mt-2 space-y-1.5 rounded-lg border border-green-300 bg-green-50 p-2.5 text-green-900">
          <p className="font-medium">Gracias. Tu aporte quedó guardado.</p>
          <p>
            Tu código para borrarlo cuando quieras:{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-sm tracking-wider select-all">
              {mensaje.codigo}
            </code>{" "}
            <button type="button" onClick={copiar} className="underline underline-offset-2">
              {copiado ? "Copiado" : "Copiar"}
            </button>
          </p>
          <p>
            Guárdalo ahora: no sé quién eres, así que sin el código no podré encontrar tu aporte. Lo borras en{" "}
            <Link href="/privacidad#borrar-aporte" target="_blank" rel="noopener" className="underline underline-offset-2">
              la página de privacidad
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}
