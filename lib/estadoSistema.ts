// Consultas de SOLO LECTURA para la pantalla de estado del panel
// (/admin/configuracion). Nada aquí escribe ni envía nada.

import { prisma } from "@/lib/prisma";
import { TABLAS, type InfoTabla } from "@/lib/tablasInfo";

export interface FilaTabla {
  tabla: string;
  /** Filas aproximadas (estadística de Postgres; puede diferir un poco del conteo exacto). */
  filas: number;
  bytes: number;
  info: InfoTabla | null;
}

/** Tablas de la base con su tamaño; las que no están en tablasInfo salen con info = null. */
export async function estadoTablas(): Promise<FilaTabla[]> {
  const filas = await prisma.$queryRaw<{ tabla: string; filas: bigint; bytes: bigint }[]>`
    SELECT c.relname AS tabla,
           COALESCE(s.n_live_tup, 0)::bigint AS filas,
           pg_total_relation_size(c.oid)::bigint AS bytes
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY bytes DESC
  `;
  return filas.map((f) => ({
    tabla: f.tabla,
    filas: Number(f.filas),
    bytes: Number(f.bytes),
    info: TABLAS[f.tabla] ?? null,
  }));
}

export interface EstadoWebhookPaypal {
  /** Avisos de PayPal que el sitio ha recibido y conserva (se borran a los 90 días). */
  avisosRecibidos: number;
  /** Pagos completados en los últimos 90 días (todas las clases de compra y donaciones). */
  pagosCompletados90d: number;
}

/**
 * Si hay pagos completados pero PayPal nunca ha avisado al sitio, lo más probable es
 * que el webhook no esté registrado en PayPal: los pagos solo se cierran cuando el
 * comprador regresa a la página de éxito.
 */
export async function estadoWebhookPaypal(): Promise<EstadoWebhookPaypal> {
  const desde = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const [avisos, libros, recursos, tableros, contenido, donaciones] = await Promise.all([
    prisma.webhookEventoProcesado.count({ where: { proveedor: "paypal" } }),
    prisma.pedidoLibro.count({ where: { estado: "COMPLETADO", completadoAt: { gte: desde } } }),
    prisma.pedidoRecurso.count({ where: { estado: "COMPLETADO", completadoAt: { gte: desde } } }),
    prisma.pedidoDashboard.count({ where: { estado: "COMPLETADO", completadoAt: { gte: desde } } }),
    prisma.pedidoContenido.count({ where: { estado: "COMPLETADO", completadoAt: { gte: desde } } }),
    prisma.donacion.count({ where: { estado: "COMPLETADO", creadoAt: { gte: desde } } }),
  ]);
  return {
    avisosRecibidos: avisos,
    pagosCompletados90d: libros + recursos + tableros + contenido + donaciones,
  };
}
