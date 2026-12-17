// Aviso a los suscriptores cuando se publica un texto.
//
// Es el ÚNICO sitio que envía el aviso de nueva publicación: lo usan la
// publicación automática (crear o publicar un borrador) y el botón manual del
// editor. Así las reglas no se pueden separar:
//
//  · Solo se escribe a suscriptores ACTIVOS (confirmaron su correo).
//  · Un mismo texto se avisa UNA sola vez, aunque se edite y se guarde de nuevo:
//    antes de enviar se reserva una fila en EmailEnvio con su publicacionId.
//    El botón manual pasa `forzar: true` para reenviar a propósito.
//  · Nunca se guarda a quién se escribió: solo cuántos salieron y cuántos fallaron.
//  · Quien administra recibe UNA copia por aviso con el resultado (enviarCopiaAviso);
//    si esa copia falla, el aviso a los suscriptores no se ve afectado.
//
// Límite a tener presente: Resend (plan gratuito) permite 100 correos al día. Un
// aviso a más suscriptores que ese tope dejaría fallidos; ver TOPE_DIARIO_RESEND.

import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { enviarCopiaAviso, enviarNuevaPublicacion } from "@/lib/resend";

/** Tope diario de correos del plan gratuito de Resend (referencia; confírmalo en tu cuenta). */
export const TOPE_DIARIO_RESEND = 100;

/** Correos que se mandan a la vez; el resto espera su turno para no saturar a Resend. */
const LOTE = 10;

export type EstadoNotificacion =
  | "enviado"
  | "ya_enviado"
  | "sin_suscriptores"
  | "no_publicada"
  | "no_encontrada";

export interface ResultadoNotificacion {
  estado: EstadoNotificacion;
  enviados: number;
  fallidos: number;
  total: number;
}

export interface OpcionesNotificacion {
  /** true = reenviar aunque ya se haya avisado de este texto (botón manual). */
  forzar?: boolean;
  origen?: "automatico" | "manual";
}

export async function notificarNuevaPublicacion(
  publicacionId: string,
  { forzar = false, origen = "automatico" }: OpcionesNotificacion = {}
): Promise<ResultadoNotificacion> {
  const vacio = (estado: EstadoNotificacion): ResultadoNotificacion => ({
    estado,
    enviados: 0,
    fallidos: 0,
    total: 0,
  });

  // Lista blanca de campos: aquí nunca debe salir `contenido`.
  const publicacion = await prisma.publicacion.findUnique({
    where: { id: publicacionId },
    select: { id: true, titulo: true, resumen: true, slug: true, publicado: true },
  });
  if (!publicacion) return vacio("no_encontrada");
  if (!publicacion.publicado) return vacio("no_publicada");

  if (!forzar) {
    const previo = await prisma.emailEnvio.findFirst({
      where: { publicacionId: publicacion.id },
      select: { id: true },
    });
    if (previo) return vacio("ya_enviado");
  }

  // Se reserva la fila ANTES de enviar: si dos guardados llegan casi a la vez, o la
  // función se corta a mitad, el siguiente intento ya ve que hubo un aviso y no repite.
  const envio = await prisma.emailEnvio.create({
    data: { asunto: publicacion.titulo, publicacionId: publicacion.id, origen },
    select: { id: true },
  });

  const suscriptores = await prisma.subscription.findMany({
    where: { status: "ACTIVE" },
    select: { email: true, nombre: true, token: true },
  });
  if (suscriptores.length === 0) return vacio("sin_suscriptores");

  let enviados = 0;
  let fallidos = 0;
  for (let i = 0; i < suscriptores.length; i += LOTE) {
    const lote = suscriptores.slice(i, i + LOTE);
    const resultados = await Promise.allSettled(
      lote.map((s) =>
        enviarNuevaPublicacion(
          s.email,
          s.token,
          publicacion.titulo,
          publicacion.resumen,
          publicacion.slug,
          s.nombre
        )
      )
    );
    for (const r of resultados) {
      if (r.status === "fulfilled" && r.value) enviados++;
      else fallidos++;
    }
  }

  await prisma.emailEnvio.update({
    where: { id: envio.id },
    data: { totalEnviados: enviados, totalFallidos: fallidos },
  });

  // Tu copia: un solo correo con el resultado. Nunca debe tumbar el aviso ya enviado.
  await enviarCopiaAviso({
    titulo: publicacion.titulo,
    resumen: publicacion.resumen,
    slug: publicacion.slug,
    enviados,
    fallidos,
    total: suscriptores.length,
    origen,
  }).catch(() => false);

  return { estado: "enviado", enviados, fallidos, total: suscriptores.length };
}

/**
 * Programa el aviso para DESPUÉS de responder al editor (no lo hace esperar) sin
 * que la función serverless se corte antes de terminar. Un fallo aquí nunca debe
 * tumbar el guardado del texto, que ya ocurrió.
 */
export function programarAvisoNuevaPublicacion(publicacionId: string): void {
  after(async () => {
    try {
      await notificarNuevaPublicacion(publicacionId, { origen: "automatico" });
    } catch (err) {
      console.error("[notificaciones] no se pudo avisar a los suscriptores:", err);
    }
  });
}
