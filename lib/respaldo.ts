// Respaldo descargable desde /admin/configuracion. SOLO LECTURA.
//
//  - «datos»: todas las tablas en JSON, más cada texto en Markdown para poder leerlo sin programas.
//  - «libros», «comics», «datos-excel»: los archivos de cada almacén, tal como están guardados.
//
// Las tablas salen del esquema, no de una lista: un modelo nuevo entra solo en el respaldo.
// El archivo se restaura con scripts/restaurar-respaldo.ts (probado en pruebas/respaldo.test.ts).

import { Readable } from "node:stream";
import JSZip from "jszip";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BUCKET_COMICS, BUCKET_DATOS, BUCKET_LIBROS, getSupabaseAdmin } from "@/lib/supabase-admin";

/** Sesiones abiertas y contadores de seguridad: caducan solos y no sirven para restaurar el sitio. */
export const TABLAS_SIN_RESPALDO = ["SesionAdmin", "RateLimitDb", "EventoSeguridad"];

export const PARTES = {
  datos: { etiqueta: "Textos y datos", bucket: null },
  libros: { etiqueta: "Libros (PDF y portadas)", bucket: BUCKET_LIBROS },
  comics: { etiqueta: "Cómics (imágenes)", bucket: BUCKET_COMICS },
  tableros: { etiqueta: "Tableros (Excel)", bucket: BUCKET_DATOS },
} as const;

export type ParteRespaldo = keyof typeof PARTES;

export const esParte = (v: string | null): v is ParteRespaldo => v !== null && Object.hasOwn(PARTES, v);

const LEEME = (fecha: string) => `Respaldo de rauldubon.org · ${fecha}

QUÉ HAY AQUÍ
- textos/   Cada texto en un archivo .md. Se abre con cualquier editor.
- tablas/   Todas las tablas del sitio en JSON: textos, series, suscriptores, ventas, comentarios…

GUÁRDALO EN UN LUGAR PRIVADO
Contiene correos de suscriptores y compradores, y los enlaces de acceso de cada compra.
No lo subas a GitHub ni lo compartas.

QUÉ NO TRAE
- Los archivos (PDF, cómics y Excel): se descargan aparte, con los otros botones.
- Las claves del sitio: viven en Vercel y en Cloudflare.
- Las sesiones de administración y los registros de seguridad, que caducan solos.

CÓMO SE RESTAURA
Hace falta una base de datos nueva y vacía. Las instrucciones están en el repositorio del sitio,
en docs/operacion/respaldo.md.
`;

async function agregarDatos(zip: JSZip, fecha: string): Promise<void> {
  const conteo: Record<string, number> = {};
  for (const modelo of Prisma.dmmf.datamodel.models) {
    if (TABLAS_SIN_RESPALDO.includes(modelo.name)) continue;
    const delegado = modelo.name[0].toLowerCase() + modelo.name.slice(1);
    const filas = await (prisma as unknown as Record<string, { findMany(): Promise<unknown[]> }>)[delegado].findMany();
    conteo[modelo.name] = filas.length;
    zip.file(`tablas/${modelo.name}.json`, JSON.stringify(filas, null, 1));
  }

  const textos = await prisma.publicacion.findMany({
    select: { slug: true, titulo: true, contenido: true, publicado: true, publicadoAt: true },
  });
  for (const t of textos) {
    const estado = t.publicado ? `Publicado: ${t.publicadoAt?.toISOString().slice(0, 10) ?? "sin fecha"}` : "Borrador";
    zip.file(`textos/${t.slug}.md`, `# ${t.titulo}\n\n_${estado}_\n\n${t.contenido}\n`);
  }

  zip.file("LEEME.txt", LEEME(fecha));
  zip.file("indice.json", JSON.stringify({ formato: 1, creado: new Date().toISOString(), filas: conteo }, null, 1));
}

async function listarArchivos(bucket: string, prefijo = ""): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin().storage.from(bucket).list(prefijo, { limit: 1000 });
  if (error) throw new Error(`No se pudo leer el almacén ${bucket}: ${error.message}`);
  // Una respuesta llena puede estar cortada: mejor fallar que entregar un respaldo incompleto sin decirlo.
  if (data.length === 1000) throw new Error(`Hay 1000 archivos o más en ${bucket}/${prefijo}: el respaldo quedaría incompleto`);
  const rutas: string[] = [];
  for (const item of data) {
    const ruta = prefijo ? `${prefijo}/${item.name}` : item.name;
    if (item.id === null) rutas.push(...(await listarArchivos(bucket, ruta)));
    else if (item.name !== ".emptyFolderPlaceholder") rutas.push(ruta);
  }
  return rutas;
}

async function agregarArchivos(zip: JSZip, bucket: string): Promise<void> {
  for (const ruta of await listarArchivos(bucket)) {
    // Cada archivo se pide cuando le toca entrar al ZIP: nunca hay más de uno en memoria.
    // Si uno falla, la descarga se corta y el navegador lo marca como fallida.
    const contenido = Readable.from(
      (async function* () {
        const { data, error } = await getSupabaseAdmin().storage.from(bucket).download(ruta);
        if (error || !data) throw new Error(`No se pudo leer ${bucket}/${ruta}`);
        yield Buffer.from(await data.arrayBuffer());
      })(),
      { objectMode: false },
    );
    zip.file(ruta, contenido, { compression: "STORE" });
  }
}

/** Prepara el ZIP de una parte. Falla antes de empezar a enviar si no puede leer la base o el almacén. */
export async function crearRespaldo(parte: ParteRespaldo): Promise<{ nombre: string; flujo: ReadableStream }> {
  const fecha = new Date().toISOString().slice(0, 10);
  const zip = new JSZip();
  const { bucket } = PARTES[parte];
  if (bucket) await agregarArchivos(zip, bucket);
  else await agregarDatos(zip, fecha);

  const flujo = zip.generateNodeStream({ streamFiles: true, compression: "DEFLATE" });
  return {
    nombre: `respaldo-rauldubon-${parte}-${fecha}.zip`,
    flujo: Readable.toWeb(new Readable().wrap(flujo)) as ReadableStream,
  };
}
