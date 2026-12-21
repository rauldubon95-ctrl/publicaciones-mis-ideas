// Enlace de compra de un libro (Amazon): validación y normalización.
//
// Lo escribe el autor en /admin/series y se muestra en la página de la serie (y en
// un aviso dentro de cada capítulo). Reglas de diseño:
//
//  · Siempre es un enlace DIRECTO a Amazon. Nunca se envía a través de una ruta
//    propia que redirija (/ir/..., /go/...): Google Search Console contaría esas
//    URLs como «Página con redirección». Un <a href> externo normal no crea ninguna
//    URL nueva en este sitio.
//  · Solo se aceptan hosts de Amazon (y sus acortadores oficiales). Un error de
//    pegado no puede convertirse en un enlace a un sitio ajeno.
//  · Se guarda en forma canónica (https://amazon.xx/dp/ASIN) para que el enlace y el
//    QR sean cortos y estables, sin los parámetros de seguimiento que Amazon añade
//    al copiar la dirección (qid, sr, ref…). Solo se conserva `tag` si existe: es el
//    identificador de afiliado y quitarlo cambiaría quién cobra la comisión.
//
// Este módulo no hace red: no comprueba que el libro exista. Eso lo ve el autor al
// pulsar «Ver en el sitio» y abrir el enlace.

export class ErrorEnlaceLibro extends Error {}

const MAX_LARGO = 300;

/** amazon.com, amazon.com.mx, amazon.es, amazon.co.uk… (con www. o smile.). */
const HOST_AMAZON = /^(?:www\.|smile\.)?amazon\.(?:[a-z]{2,3}|com?\.[a-z]{2})$/;
/** Acortadores oficiales de Amazon (el botón «Compartir» de la app). */
const HOST_CORTO = new Set(["a.co", "amzn.to", "amzn.eu", "amzn.com"]);

const ASIN = /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Za-z0-9]{10})(?=[/?#]|$)/;
const TAG_AFILIADO = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * Devuelve la URL canónica, o `null` si el texto está vacío (= quitar el enlace).
 * Lanza ErrorEnlaceLibro con un mensaje claro si no es un enlace de Amazon válido.
 */
export function normalizarEnlaceAmazon(entrada: unknown): string | null {
  if (entrada === null || entrada === undefined) return null;
  if (typeof entrada !== "string") throw new ErrorEnlaceLibro("El enlace del libro debe ser texto.");
  const bruto = entrada.trim();
  if (!bruto) return null;
  if (bruto.length > MAX_LARGO) throw new ErrorEnlaceLibro("El enlace del libro es demasiado largo.");

  // Tolerante con «www.amazon.com/...» pegado sin https://.
  const conEsquema = /^[a-z][a-z0-9+.-]*:/i.test(bruto) ? bruto : `https://${bruto}`;

  let url: URL;
  try {
    url = new URL(conEsquema);
  } catch {
    throw new ErrorEnlaceLibro("Ese texto no es una dirección web válida.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ErrorEnlaceLibro("El enlace debe empezar por https://");
  }
  if (url.username || url.password) throw new ErrorEnlaceLibro("El enlace no puede llevar usuario ni contraseña.");
  if (url.port) throw new ErrorEnlaceLibro("El enlace no debe indicar un puerto.");

  const host = url.hostname.toLowerCase();
  const esAmazon = HOST_AMAZON.test(host);
  if (!esAmazon && !HOST_CORTO.has(host)) {
    throw new ErrorEnlaceLibro("Solo se aceptan enlaces de Amazon (amazon.com, amazon.es, amazon.com.mx, a.co…).");
  }

  const tag = url.searchParams.get("tag");
  const tagValido = tag && TAG_AFILIADO.test(tag) ? tag : null;

  // Acortadores: se guardan tal cual (la ruta ya es el identificador), sin parámetros.
  if (!esAmazon) return `https://${host}${url.pathname.replace(/\/+$/, "")}`;

  const asin = ASIN.exec(url.pathname)?.[1]?.toUpperCase();
  const ruta = asin ? `/dp/${asin}` : url.pathname.replace(/\/+$/, "") || "/";
  return `https://${host}${ruta}${tagValido ? `?tag=${tagValido}` : ""}`;
}

/** true si el enlace lleva identificador de afiliado de Amazon Associates. */
export function esEnlaceDeAfiliado(url: string): boolean {
  try {
    return new URL(url).searchParams.has("tag");
  } catch {
    return false;
  }
}

/**
 * Atributo `rel` correcto para el enlace de compra: `sponsored` solo si hay
 * comisión de afiliado (así lo pide Google); si es un enlace a tu propio libro sin
 * afiliado, es un enlace editorial normal.
 */
export function relEnlaceCompra(url: string): string {
  return esEnlaceDeAfiliado(url) ? "sponsored noopener noreferrer" : "noopener noreferrer";
}
