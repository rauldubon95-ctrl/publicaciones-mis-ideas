// Perfil del autor — edita estos datos con tu información real.
// Este archivo nunca se sube con credenciales; es solo datos públicos de presentación.

export const AUTOR = {
  nombre: "Raúl Dubón",
  titulo: "Sociólogo · Investigador social · M&E",
  bio: "Sociólogo por la Universidad de El Salvador (egresado Cum Honorífico), con más de siete años de experiencia en investigación social aplicada, monitoreo y evaluación de programas y trabajo con niñez, adolescencia y juventudes. Ha coordinado consultorías en proyectos financiados por la Unión Europea, el Sistema ONU y la cooperación bilateral.",
  bioCorta:
    "Más de siete años en investigación social aplicada, monitoreo y evaluación y trabajo con niñez y juventudes en El Salvador.",
  formacion: [
    "Licenciatura en Sociología — UES (Cum Honorífico)",
    // MBA retirado en sesión 45, coherente con /sobre-mi (sesión 42).
  ],
  especialidades: [
    "Investigación social aplicada",
    "Monitoreo y evaluación (M&E)",
    "Protección de niñez y adolescencia",
    "Análisis de datos (R, Python, SPSS)",
  ],
  enlaces: {
    orcid:        "",   // ej: "https://orcid.org/0000-0000-0000-0000"
    scholar:      "",   // ej: "https://scholar.google.com/..."
    linkedin:     "https://www.linkedin.com/in/raul-dubon-043616285",
    // Página de Facebook «Raúl Dubón» y canal de YouTube «Divulgación Sociológica».
    // Son enlaces directos (sin pasar por una ruta propia que redirija): así Google
    // Search Console no los cuenta como «Página con redirección».
    facebook:     "https://www.facebook.com/profile.php?id=100090305797138",
    youtube:      "https://www.youtube.com/@divulgaci%C3%B3n_social",
    researchgate: "",
    cv:           "",   // URL pública a tu CV en PDF (puede ser Supabase Storage)
  },
  // Foto: coloca una imagen en /public/autor.jpg o deja vacío
  foto: "",
};

/** Perfiles públicos con enlace (los vacíos se omiten): para `sameAs` en JSON-LD. */
export function perfilesSameAs(): string[] {
  const { linkedin, facebook, youtube } = AUTOR.enlaces;
  return [linkedin, facebook, youtube].filter((u) => u.trim() !== "");
}

// Trilogía «El sujeto y la transformación» (José Raúl Dubón Huezo). Enlaces directos a
// Amazon en su forma canónica (lib/enlaceLibro.ts). El Vol. I es de Amazon Japón
// (.co.jp) y los otros dos de amazon.com, tal como los entregó el autor. Dentro de cada
// serie el enlace vive en `Serie.amazonUrl`, editable en /admin/series.
export const TRILOGIA_TITULO = "El sujeto y la transformación";

export const LIBROS_AUTOR = [
  {
    volumen: "Volumen I",
    amazonUrl: "https://www.amazon.co.jp/dp/B0H4CS1FFK",
    titulo: "El sujeto histórico del siglo XXI",
    subtitulo:
      "Clase, colonialidad y territorio en América Latina. Más allá del debate europeo: hacia una teoría decolonial-materialista de la transformación social.",
  },
  {
    volumen: "Volumen II",
    amazonUrl: "https://www.amazon.com/dp/B0H4D31QW3",
    titulo: "Construir Poder",
    subtitulo: "",
  },
  {
    volumen: "Volumen III",
    amazonUrl: "https://www.amazon.com/dp/B0H5B31VM4",
    titulo: "Transformar el Estado",
    subtitulo: "Poder y transformación.",
  },
];
