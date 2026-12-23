import { CORREO_CONTACTO } from "@/lib/contacto";
import { SITE_NAME } from "@/lib/seo";

// Lo que se descarga circula sin el sitio alrededor: aquí se le pone de quién es y dónde encontrar más.
// Se añade al entregarlo; el archivo guardado no cambia.

const SITIO = CORREO_CONTACTO.split("@")[1];

/** «mi-libro.pdf» → «raul-dubon_mi-libro.pdf» */
export const nombreDescarga = (nombre: string) => (/dubon/i.test(nombre) ? nombre : `raul-dubon_${nombre}`);

/** Franja final con autor y página. `flex` y `grid-column` evitan que se cuele entre las columnas del recurso. */
export function firmarRecurso(html: string, slug: string): string {
  const firma =
    '<div style="display:block;flex:0 0 100%;grid-column:1/-1;clear:both;box-sizing:border-box;width:100%;margin:0;padding:16px;' +
    'border-top:1px solid #d4d4d8;background:#fff;color:#3f3f46;text-align:center;font:14px/1.5 system-ui,sans-serif">' +
    `${SITE_NAME} · <a href="https://${SITIO}/recursos/${slug}" style="color:#1d4ed8;text-decoration:underline">${SITIO}</a></div>`;
  const fin = html.toLowerCase().lastIndexOf("</body>");
  return fin === -1 ? html + firma : html.slice(0, fin) + firma + html.slice(fin);
}
