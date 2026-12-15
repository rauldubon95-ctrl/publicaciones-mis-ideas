// Sugerencias de serie para un texto nuevo o sin serie (sesión 46).
//
// Es una AYUDA para decidir, nunca una asignación: el editor muestra "quizá
// pertenezca a «X»" y es el autor quien acepta o ignora. Función pura (sin red
// ni base de datos), así que se puede probar sola y corre en el navegador.
//
// Criterio deliberadamente conservador, para sugerir poco y bien:
//   · compara las palabras significativas del título con las del título de la
//     serie y las de sus capítulos;
//   · exige ≥2 palabras en común (o 1 + un marcador explícito de serie como
//     "Cap. 3", "Parte II" o "Artículo 04").

export interface SerieParaSugerir {
  id: string;
  titulo: string;
  capitulos: { titulo: string }[];
}

export interface SugerenciaSerie {
  serieId: string;
  motivo: string;
}

const PALABRAS_VACIAS = new Set([
  "para", "como", "entre", "sobre", "desde", "hacia", "ante", "bajo", "tras", "este", "esta",
  "estos", "estas", "ese", "esa", "con", "sin", "por", "los", "las", "del", "una", "uno",
  "unos", "unas", "que", "sus", "son", "ser", "mas", "pero", "sino", "cada", "todo", "toda",
  "parte", "capitulo", "articulo", "cap", "part",
]);

const MARCADOR_SERIE = /\b(cap(?:itulo)?\.?|parte|articulo|art\.?|entrega|vol(?:umen)?\.?)\s*(?:n[ºo°.]?\s*)?(?:\d+|[ivxlc]+)\b/;

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function palabrasClave(texto: string): Set<string> {
  return new Set(
    normalizar(texto)
      .split(" ")
      .filter((p) => p.length >= 4 && !PALABRAS_VACIAS.has(p) && !/^\d+$/.test(p)),
  );
}

export function sugerirSeries(
  titulo: string,
  series: SerieParaSugerir[],
  maximo = 2,
): SugerenciaSerie[] {
  const propias = palabrasClave(titulo);
  if (propias.size === 0) return [];
  const conMarcador = MARCADOR_SERIE.test(normalizar(titulo));

  const candidatas: (SugerenciaSerie & { puntos: number })[] = [];
  for (const serie of series) {
    const corpus = palabrasClave([serie.titulo, ...serie.capitulos.map((c) => c.titulo)].join(" "));
    const comunes = [...propias].filter((p) => corpus.has(p));
    const suficiente = comunes.length >= 2 || (conMarcador && comunes.length >= 1);
    if (!suficiente) continue;
    candidatas.push({
      serieId: serie.id,
      puntos: comunes.length + (conMarcador ? 1 : 0),
      motivo: conMarcador
        ? `el título parece numerado y comparte «${comunes.slice(0, 2).join("», «")}»`
        : `comparte «${comunes.slice(0, 3).join("», «")}»`,
    });
  }
  return candidatas
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, maximo)
    .map(({ serieId, motivo }) => ({ serieId, motivo }));
}
