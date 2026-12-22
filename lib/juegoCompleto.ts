// Reglas para publicar la edición completa del juego (/admin/juego). Sin base de datos: se puede probar suelto.
//
// Este repositorio es público, así que aquí no va ningún texto de los niveles de pago: la edición se
// reconoce por lo que el propio archivo declara. Lo arma `herramientas/construir.mjs` en el repositorio
// del juego, que deja el contenido en una línea: `globalThis.__contenido = {…};`.

export interface ContenidoJuego {
  mundos: number;
  lugares: number;
  fichas: number;
  casos: number;
}

type Validacion = { ok: true; contenido: ContenidoJuego } | { ok: false; error: string };

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const NO_ES_EL_JUEGO =
  "Ese archivo no es la edición completa del juego. El correcto se llama observatorio.html y está en la carpeta dist/completa del repositorio del juego.";

/** Acepta solo el archivo de la edición completa: la gratuita, otro HTML o uno cortado se rechazan. */
export function validarEdicionCompleta(html: string): Validacion {
  const linea = /^globalThis\.__contenido = (\{.*\});\r?$/m.exec(html);
  if (!linea) return { ok: false, error: NO_ES_EL_JUEGO };

  let datos: unknown;
  try {
    // El armador escribe `<\!--` para no abrir un comentario HTML; en JSON eso no es un escape válido.
    datos = JSON.parse(linea[1].replaceAll("<\\!--", "<!--"));
  } catch {
    return { ok: false, error: "El archivo del juego está dañado. Vuelva a construirlo y súbalo de nuevo." };
  }
  if (!esObjeto(datos) || !esObjeto(datos.edicion)) return { ok: false, error: NO_ES_EL_JUEGO };
  if (datos.edicion.id === "gratis") {
    return { ok: false, error: "Ese es el archivo de la edición gratuita. Elija observatorio.html, el de la carpeta dist/completa." };
  }
  if (datos.edicion.id !== "completa") return { ok: false, error: NO_ES_EL_JUEGO };

  // El Atlas enumera todos los lugares del juego: la completa tiene que traerlos todos, con su mapa.
  const mundos = esObjeto(datos.niveles) && Array.isArray(datos.niveles.mundos) ? datos.niveles.mundos : [];
  const ids = mundos.flatMap((m) =>
    esObjeto(m) && Array.isArray(m.niveles) ? m.niveles.map((n) => (esObjeto(n) ? String(n.id) : "")) : []
  );
  const incluidos = Array.isArray(datos.edicion.niveles) ? datos.edicion.niveles : [];
  const contenido: ContenidoJuego = { mundos: mundos.length, lugares: ids.length, fichas: 0, casos: 0 };
  const faltan = ids.filter((id) => {
    const nivel = datos[`niveles/${id}`];
    if (!incluidos.includes(id) || !esObjeto(nivel) || !esObjeto(datos[`mapas/${id}`])) return true;
    contenido.fichas += esObjeto(nivel.fichas) ? Object.keys(nivel.fichas).length : 0;
    contenido.casos += Array.isArray(nivel.repaso) ? nivel.repaso.length : 0;
    return false;
  });
  if (ids.length === 0 || faltan.length > 0) {
    return { ok: false, error: `Al archivo le faltan lugares del juego${faltan.length ? ` (${faltan.length} de ${ids.length})` : ""}. Vuelva a construirlo y súbalo de nuevo.` };
  }
  if (!/__m\["js\/main\.js"\]/.test(html) || !/<\/html>\s*$/i.test(html)) {
    return { ok: false, error: "El archivo del juego está cortado. Vuelva a construirlo y súbalo de nuevo." };
  }
  return { ok: true, contenido };
}

/** «5», «5.50» o «5,50» → centavos. Devuelve null si no es un precio entre 1 y 999.99 USD. */
export function leerPrecioUSD(texto: unknown): number | null {
  if (typeof texto !== "string") return null;
  const m = /^\$?\s*(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(texto.trim());
  if (!m) return null;
  const centavos = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return centavos >= 100 ? centavos : null;
}

export function descripcionEdicionCompleta(c: ContenidoJuego): string {
  return `Los ${c.mundos} mundos del juego: ${c.lugares} lugares, ${c.fichas} fichas de conceptos y ${c.casos} casos de repaso para aprender sociología con Marx, Durkheim y Weber. Se juega en el navegador, y el avance de la edición gratuita continúa aquí.`;
}
