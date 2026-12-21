// Conversión de un .docx a Markdown. SOLO SERVIDOR.
//
// La usan el importador de UN artículo (/api/admin/upload-docx) y el importador de
// SERIES (/api/admin/series/importar/*), para que los dos conviertan igual.
//
// Además de convertir, corrige dos problemas reales de los Word de libros:
//
//  1. Llamadas a nota dañadas. Algunas herramientas que generan .docx escriben las
//     llamadas a nota con un identificador roto (`w:id="[object Object]"`). `mammoth`
//     se cae con ese archivo ("Cannot read properties of null"). Aquí se detecta y, si
//     el número de llamadas rotas coincide con el de notas sin llamada, se emparejan
//     POR ORDEN y se avisa para que el autor lo compruebe. Si no coinciden, no se
//     adivina: se informa del error.
//  2. Notas al pie. `mammoth` las deja como enlaces `#footnote-N` a destinos que no
//     existen en la página (enlaces muertos). Se pasan a notas de GFM (`[^N]` y
//     `[^N]: texto`), que `remark-gfm` —ya usado por el sitio— muestra con su enlace
//     de ida y de vuelta. Si algo no cuadra (llamadas y notas desiguales), se deja el
//     resultado original y se avisa; nunca se pierde una nota en silencio.

import JSZip from "jszip";
import mammoth from "mammoth";
import TurndownService from "turndown";
import {
  detectarTipoImagen,
  subirImagenArticulo,
  MAX_BYTES_IMAGEN,
  MAX_IMAGENES_DOCX,
} from "@/lib/imagenesArticulo";

export class ErrorDocx extends Error {}

export interface ResultadoDocx {
  markdown: string;
  /** Cosas que el autor debe saber o revisar (imágenes omitidas, notas reparadas…). */
  avisos: string[];
}

type TipoImagenDocx = NonNullable<ReturnType<typeof detectarTipoImagen>>;

export interface OpcionesDocx {
  /** Sube una imagen y devuelve su URL. Por defecto, al almacenamiento del sitio. */
  subirImagen?: (img: Buffer, tipo: TipoImagenDocx) => Promise<string>;
}

// ── 1) Llamadas a nota dañadas ────────────────────────────────────────────

const ETIQUETA_LLAMADA = /<w:footnoteReference\b([^>]*)>/g;
const ID_NUMERICO = /^\d+$/;

function idDeAtributos(atributos: string): string | null {
  const m = /\bw:id="([^"]*)"/.exec(atributos);
  return m ? m[1] : null;
}

/** Ids de las notas REALES definidas en footnotes.xml (sin separadores), en orden. */
function idsDeNotasDefinidas(xml: string): string[] {
  const ids: string[] = [];
  for (const m of xml.matchAll(/<w:footnote\b([^>]*)>/g)) {
    const attrs = m[1];
    if (/\bw:type="(separator|continuationSeparator|continuationNotice)"/.test(attrs)) continue;
    const id = idDeAtributos(attrs);
    if (id && ID_NUMERICO.test(id) && Number(id) > 0) ids.push(id);
  }
  return ids;
}

export async function repararLlamadasANotas(
  buffer: Buffer
): Promise<{ buffer: Buffer; avisos: string[] }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ErrorDocx("El archivo no es un .docx válido (no se pudo abrir).");
  }
  const archivoDoc = zip.file("word/document.xml");
  if (!archivoDoc) return { buffer, avisos: [] };
  const xml = await archivoDoc.async("string");

  const llamadas = [...xml.matchAll(ETIQUETA_LLAMADA)].map((m) => idDeAtributos(m[1]));
  const rotas = llamadas.filter((id) => id === null || !ID_NUMERICO.test(id)).length;
  if (rotas === 0) return { buffer, avisos: [] };

  const archivoNotas = zip.file("word/footnotes.xml");
  const definidas = archivoNotas ? idsDeNotasDefinidas(await archivoNotas.async("string")) : [];
  const yaUsadas = new Set(llamadas.filter((id): id is string => id !== null && ID_NUMERICO.test(id)));
  const libres = definidas.filter((id) => !yaUsadas.has(id));

  if (libres.length !== rotas) {
    throw new ErrorDocx(
      `El Word tiene ${rotas} llamada${rotas === 1 ? "" : "s"} a nota dañada${rotas === 1 ? "" : "s"} y ${libres.length} nota${libres.length === 1 ? "" : "s"} sin llamada: no coinciden, así que no se puede emparejarlas con seguridad. Vuelve a insertar las notas al pie en Word.`
    );
  }

  let i = 0;
  const reparado = xml.replace(ETIQUETA_LLAMADA, (etiqueta, atributos: string) => {
    const id = idDeAtributos(atributos);
    if (id !== null && ID_NUMERICO.test(id)) return etiqueta;
    return `<w:footnoteReference w:id="${libres[i++]}"/>`;
  });
  zip.file("word/document.xml", reparado);
  const salida = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

  return {
    buffer: salida,
    avisos: [
      rotas === 1
        ? `1 llamada a nota estaba dañada en el Word y se emparejó por orden con la nota ${libres[0]}. Comprueba que quedó donde corresponde.`
        : `${rotas} llamadas a nota estaban dañadas en el Word y se emparejaron por orden con las notas ${libres.join(", ")}. Comprueba que cada nota quedó donde corresponde.`,
    ],
  };
}

// ── 2) Notas al pie: de enlaces muertos a notas de GFM ────────────────────

const LLAMADA_MAMMOTH = /\[\\\[(\d+)\\\]\]\(#footnote-\1\)/g;
const NOTA_MAMMOTH = /^(\d{1,3})\.[ \t]+(.+?)[ \t]+\[↑\]\(#footnote-ref-\1\)[ \t]*$/gm;

export function notasAGfm(markdown: string): { markdown: string; llamadas: number; notas: number } {
  const llamadas = (markdown.match(LLAMADA_MAMMOTH) ?? []).length;
  let notas = 0;
  const convertido = markdown
    .replace(LLAMADA_MAMMOTH, "[^$1]")
    .replace(NOTA_MAMMOTH, (_m, n: string, texto: string) => {
      notas++;
      return `[^${n}]: ${texto}`;
    });
  return { markdown: convertido, llamadas, notas };
}

// ── 3) Conversión ─────────────────────────────────────────────────────────

function crearTurndown(): TurndownService {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced" });
  // Las tablas se conservan como Markdown de GFM.
  td.addRule("table", {
    filter: "table",
    replacement(_content, node) {
      const filas = Array.from((node as HTMLElement).querySelectorAll("tr"));
      if (!filas.length) return "";
      const aFila = (tr: Element) =>
        "| " +
        Array.from(tr.querySelectorAll("th, td"))
          .map((celda) => celda.textContent?.trim().replace(/\|/g, "\\|") ?? "")
          .join(" | ") +
        " |";
      const cabecera = aFila(filas[0]);
      const separador = "| " + Array.from(filas[0].querySelectorAll("th, td")).map(() => "---").join(" | ") + " |";
      const cuerpo = filas.slice(1).map(aFila).join("\n");
      return "\n\n" + cabecera + "\n" + separador + (cuerpo ? "\n" + cuerpo : "") + "\n\n";
    },
  });
  return td;
}

export async function docxAMarkdown(buffer: Buffer, opciones: OpcionesDocx = {}): Promise<ResultadoDocx> {
  const subirImagen = opciones.subirImagen ?? subirImagenArticulo;
  const avisos: string[] = [];

  const reparacion = await repararLlamadasANotas(buffer);
  avisos.push(...reparacion.avisos);

  // Imágenes del Word: se validan por magic bytes y se suben a Storage; en el
  // Markdown queda solo la URL pública (no base64 gigante en la DB). Formatos no
  // mostrables (EMF/WMF/SVG) o demasiado grandes se omiten con aviso.
  let contadorImagenes = 0;
  let html: string;
  try {
    const resultado = await mammoth.convertToHtml(
      { buffer: reparacion.buffer },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          contadorImagenes++;
          const n = contadorImagenes;
          if (n > MAX_IMAGENES_DOCX) {
            avisos.push(`Imagen ${n} omitida: máximo ${MAX_IMAGENES_DOCX} imágenes por documento.`);
            return { src: "" };
          }
          const img = Buffer.from(await image.read("base64"), "base64");
          const tipo = detectarTipoImagen(img);
          if (!tipo) {
            avisos.push(`Imagen ${n} omitida: formato no compatible con navegadores (${image.contentType}). Guárdala como PNG o JPG en el Word.`);
            return { src: "" };
          }
          if (img.length > MAX_BYTES_IMAGEN) {
            avisos.push(`Imagen ${n} omitida: pesa más de 5 MB.`);
            return { src: "" };
          }
          try {
            return { src: await subirImagen(img, tipo) };
          } catch (e) {
            console.error("[docxAMarkdown] fallo al subir imagen:", e);
            avisos.push(`Imagen ${n} no se pudo subir al almacenamiento; quedó incrustada en el texto.`);
            return { src: `data:${tipo};base64,${img.toString("base64")}` };
          }
        }),
      }
    );
    html = resultado.value;
  } catch (e) {
    if (e instanceof ErrorDocx) throw e;
    console.error("[docxAMarkdown] mammoth no pudo leer el archivo:", e);
    throw new ErrorDocx("No se pudo leer el Word: el archivo parece dañado o tiene una estructura que no se reconoce.");
  }

  // Las imágenes omitidas quedan como <img src=""> → no dejar ![]() vacíos.
  let markdown = crearTurndown().turndown(html).replace(/!\[[^\]]*\]\(\)/g, "");

  // Notas al pie → GFM. Solo si todo cuadra; si no, se deja como salió y se avisa.
  const gfm = notasAGfm(markdown);
  if (gfm.llamadas > 0 || gfm.notas > 0) {
    if (gfm.llamadas === gfm.notas && !/\(#footnote/.test(gfm.markdown)) {
      markdown = gfm.markdown;
    } else {
      avisos.push(
        `Las notas al pie no se pudieron convertir (${gfm.llamadas} llamadas y ${gfm.notas} notas reconocidas): quedan como enlaces que no funcionan. Revísalas a mano.`
      );
    }
  }

  markdown = markdown.replace(/\n[ \t]+\n/g, "\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  return { markdown, avisos };
}
