import FOTOS from "@/lib/fotosRecursos.json";

// Los recursos HTML suelen pedir tipografías, fotos o librerías a otros sitios. Esas peticiones
// están bloqueadas a propósito (enviarían la IP de quien lee a terceros), así que el recurso se
// veía sin su diseño. Aquí se cambian por copias que sirve este mismo sitio, al entregarlo: el
// archivo guardado no se toca, y sirve igual para los que se suban después.
// Regla: lo que no esté en estas listas se quita o sigue bloqueado; nunca se abre un tercero.

// Una hoja por familia en public/estaticos/fuentes (licencias en OFL.txt).
const FUENTES = new Set([
  "alegreya", "alegreya-sans", "barlow-semi-condensed", "cormorant-garamond", "crimson-pro", "dm-mono", "dm-sans",
  "dm-serif-display", "eb-garamond", "fraunces", "ibm-plex-mono", "ibm-plex-sans", "ibm-plex-serif", "inter",
  "jetbrains-mono", "lora", "merriweather", "newsreader", "playfair-display", "plus-jakarta-sans", "public-sans",
  "source-sans-3", "source-serif-4", "space-mono", "spectral", "syne",
]);

const FOTOS_PERMITIDAS = new Set<string>(FOTOS);

/** Parámetros fijos con los que se pide cada foto; next.config.mjs solo autoriza exactamente estos. */
const PARAMETROS_FOTO = "?w=1200&q=80&fm=jpg";

const aSlug = (familia: string) => familia.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function familiasPedidas(html: string): string[] {
  const slugs = new Set<string>();
  for (const [url] of html.matchAll(/https:\/\/fonts\.googleapis\.com\/css2?\?[^"'\s)>]+/g)) {
    for (const [, nombre] of url.replaceAll("&amp;", "&").matchAll(/[?&]family=([^:&]+)/g)) {
      const slug = aSlug(nombre.replaceAll("+", " ").replaceAll("%20", " "));
      if (FUENTES.has(slug)) slugs.add(slug);
    }
  }
  return [...slugs];
}

export function adaptarRecurso(html: string): string {
  const enlaces = familiasPedidas(html)
    // `crossorigin`: el recurso no tiene origen propio, y sin esto no puede leer la hoja al generar una imagen.
    .map((s) => `<link rel="stylesheet" crossorigin href="/estaticos/fuentes/${s}.css">`)
    .join("");

  const adaptado = html
    // Incluye los `preconnect`: la política de contenido no los bloquea y ya contactan al tercero.
    .replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi, "")
    .replace(/@import\s+(?:url\()?["']?https:\/\/fonts\.googleapis\.com[^;]*;/gi, "")
    .replace(/(<script\b[^>]*\bsrc=["'])https:\/\/[^"']*\/(?:html2canvas|html-to-image)[^"']*(["'])/gi, "$1/estaticos/lib/captura.js$2")
    .replace(/https:\/\/images\.unsplash\.com\/(photo-[\w-]+)(?:\?[^"'\s)<>]*)?/g, (original, id: string) =>
      FOTOS_PERMITIDAS.has(id)
        ? `/_next/image?url=${encodeURIComponent(`https://images.unsplash.com/${id}${PARAMETROS_FOTO}`)}&amp;w=1200&amp;q=75`
        : original,
    );

  if (!enlaces) return adaptado;
  return /<head\b[^>]*>/i.test(adaptado)
    ? adaptado.replace(/<head\b[^>]*>/i, (head) => head + enlaces)
    : enlaces + adaptado;
}

/** Política del recurso: aislado y con acceso solo a sus propias piezas, nunca a las rutas del sitio. */
export function politicaRecurso(origen: string): string {
  const fuentes = `${origen}/estaticos/fuentes/`;
  return [
    "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads",
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' data: blob: ${origen}/estaticos/lib/`,
    `style-src 'unsafe-inline' data: ${fuentes}`,
    `font-src data: ${fuentes}`,
    `img-src data: blob: ${origen}/_next/image`,
    "media-src data: blob:",
    "worker-src blob:",
    `connect-src data: blob: ${fuentes}`,
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join("; ");
}
