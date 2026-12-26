import type { Prisma } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * ¿La petición salió de un enlace o botón de este sitio? Lo dice el propio navegador (Sec-Fetch-Site).
 * Un programa que pide el archivo directamente, o quien abre un enlace que le compartieron, no trae «same-origin».
 * Es una señal, no una prueba (un programa puede imitarla), y no exige guardar ningún dato de quien descarga.
 */
export function desdeEnlaceDelSitio(cabeceras: { get(nombre: string): string | null }): boolean {
  return cabeceras.get("sec-fetch-site") === "same-origin";
}

/**
 * Las que suman en el número que ve el público en cada libro: todas menos las directas o automáticas. Las anteriores
 * a la medición (null) se conservan; por eso no vale «distinto de false», que en SQL también las dejaría fuera.
 */
export const DESCARGAS_PUBLICAS: Prisma.DescargaLibroWhereInput = { OR: [{ desdeEnlace: true }, { desdeEnlace: null }] };

/** Anota la descarga de un archivo ya autorizado. No cuenta las del administrador ni las consultas HEAD. */
export function registrarDescarga(
  req: Request,
  tipo: "libro" | "recurso" | "tablero",
  id: string,
  esAdmin: boolean
): void {
  if (esAdmin || req.method === "HEAD") return;
  const datos = {
    pais: req.headers.get("x-vercel-ip-country"),
    desdeEnlace: desdeEnlaceDelSitio(req.headers),
  };
  // after(): se guarda aunque la respuesta ya haya salido, y un fallo aquí no estropea la descarga.
  after(async () => {
    try {
      if (tipo === "libro") {
        const movil = /mobile|android|iphone|ipad/i.test(req.headers.get("user-agent") ?? "");
        await prisma.descargaLibro.create({ data: { libroId: id, dispositivo: movil ? "mobile" : "desktop", ...datos } });
      } else if (tipo === "recurso") {
        await prisma.descargaRecurso.create({ data: { recursoId: id, ...datos } });
      } else {
        await prisma.descargaTablero.create({ data: { tableroId: id, ...datos } });
      }
    } catch (e) {
      console.error("[descargas] no se pudo registrar:", e);
    }
  });
}
