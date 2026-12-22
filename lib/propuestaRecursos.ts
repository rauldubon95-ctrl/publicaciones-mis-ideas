// Propuesta de títulos y descripciones para los recursos cuyo título era el nombre del archivo.
// Es solo una propuesta: nada de aquí llega a la base de datos hasta que el autor la revisa y la
// guarda en /admin/recursos/titulos. Los slugs no se tocan (cambiarlos rompería enlaces ya compartidos).

type Cambio = [antes: string, propuesta: string];
interface Propuesta { titulo?: Cambio; descripcion?: Cambio; nota?: string }

const DE_PAGO = "Es de pago y no se abrió: la propuesta sale de su ficha pública. Compruebe que describe bien el contenido.";

const PROPUESTAS: Record<string, Propuesta> = {
  "pensar-la-ideologia-material-de-estudio": {
    titulo: ["Pensar la ideología  material de estudio", "Pensar la ideología: material de estudio"],
  },
  "quien-decide-lo-que-comemos-soberania-y-seguridad-alimentaria": {
    titulo: ["¿Quién decide lo que comemos  Soberanía y seguridad alimentaria", "¿Quién decide lo que comemos? Soberanía y seguridad alimentaria"],
  },
  "estrategias-para-la-ampliacion-del-marco-teorico": {
    titulo: ["Estrategias para la Ampliación del Marco Teórico", "Estrategias para la ampliación del marco teórico"],
  },
  "el-nombre-del-miedo-ensayo-web": {
    titulo: ["El nombre del miedo — ensayo web", "El nombre del miedo: la disputa por el Estado y el retorno del anticomunismo"],
  },
  "vigilancia-epistemologica-interactivo": {
    titulo: ["vigilancia epistemologica interactivo", "Vigilancia epistemológica de segundo orden: guía interactiva"],
    descripcion: [
      "Guía pedagógica interactiva del artículo «Vigilancia epistemológica de segundo orden: las ciencias sociales ante la automatización de la producción de conocimiento» (Dubón Huezo, 2026). Página única en HTML/CSS/JS vanilla que traduce el argumento teórico del manuscrito a un formato navegable y manipulable. Su elemento firma es un toggle de portada que tacha en vivo la hipótesis ingenua del artículo y la reescribe como tesis vigilada, simulando una corrección de manuscrito. Incluye siete secciones: comparación visual de las tres vigilancias (Bachelard/Bourdieu, Sperber, y la propuesta de segundo orden), las cuatro operaciones del concepto en pestañas, tres tensiones teóricas en acordeones con reformulación exigente, dos campos de prueba empíricos (polarización digital y modelos generativos en investigación), cinco contraargumentos desplegables con respuesta y concesión, cuatro proposiciones falsables con botón «¿qué la debilitaría?», glosario de diez términos y autoevaluación de cinco preguntas con retroalimentación inmediata. Tipografía Newsreader/Public Sans/IBM Plex Mono, paleta fría (verdigris, ámbar para objeciones), navegación sticky con indicador de sección activa, respeta prefers-reduced-motion y foco visible para teclado. Sin dependencias externas salvo Google Fonts.",
      "Guía interactiva del artículo «Vigilancia epistemológica de segundo orden». Toma una hipótesis atractiva sobre la inteligencia artificial y las ciencias sociales y la somete a examen: conceptos, dos casos, cinco objeciones, glosario de diez términos y autoevaluación.",
    ],
  },
  "sociologia-cotidiana": {
    titulo: ["sociologia cotidiana", "Sociología de lo cotidiano"],
    descripcion: [
      "La sociología de lo cotidiano propone una inversión provocadora: en lugar de estudiar grandes eventos o estructuras abstractas, dirige su mirada a lo que sucede en la vida de todos los días — el saludo matutino, la fila del bus, la forma de comer en familia, el scroll del celular antes de dormir.",
      "Por qué lo ordinario no es trivial: la fila del bus, el almuerzo familiar o las redes vistos con seis pensadores, de Schutz a Bourdieu. Incluye un ejercicio para mirar una misma escena con tres lentes, experimentos, preguntas de reflexión y glosario.",
    ],
  },
  "intro-r-investigadores-sociales": {
    titulo: ["intro r investigadores sociales", "Introducción a R para investigadores sociales"],
    descripcion: [
      "Guía interactiva introductoria a R diseñada para investigadores sociales, sin experiencia previa requerida. Organizada en 8 módulos progresivos —desde la instalación hasta ggplot2— con consolas R simuladas, ejemplos con datos salvadoreños (pobreza, desempleo, EHPM), explorador visual del entorno RStudio, tarjetas de tipos de datos, quizzes de comprensión y barra de progreso. Todo en un solo archivo HTML, sin dependencias externas.",
      "Guía interactiva para empezar con R sin experiencia previa: ocho módulos, desde la instalación hasta ggplot2, con consolas simuladas, ejemplos con datos salvadoreños, preguntas de comprensión y barra de progreso.",
    ],
    nota: DE_PAGO,
  },
  "paradigmas-epistemologicos-de-la-investigacion-social": {
    descripcion: [
      "La autoevaluación final lleva al usuario por cinco preguntas sobre su propia investigación y le recomienda el paradigma más coherente con sus supuestos, conectando directamente al contenido del paradigma recomendado.",
      "Positivismo, interpretativismo y teoría crítica, uno por uno y frente a frente: qué supone cada paradigma sobre la realidad, el conocimiento y el papel de quien investiga. Cierra con una autoevaluación de cinco preguntas.",
    ],
  },
  "disenos-cuantitativos-interactivo": {
    titulo: ["Diseños cuantitativos interactivo", "Diseños de investigación cuantitativa: guía interactiva"],
    descripcion: [
      "Un diseño cuantitativo pedagógico interactivo con sidebar, diagramas de estructura, barras de validez y árbol de decisión. Distinto visualmente a los anteriores —oscuro, técnico, tipo panel de investigación.",
      "Siete diseños, del experimento aleatorizado al meta-análisis, con su estructura, validez y aplicación. Un asistente de preguntas ayuda a elegir el que conviene.",
    ],
  },
  "teorias-desigualdad-social": {
    titulo: ["teorías desigualdad social", "Cinco teorías para leer la desigualdad social"],
    descripcion: [
      "Leer la desigualdad social requiere algo más que datos. Requiere categorías analíticas que nos permitan ver lo que las cifras muestran y también lo que ocultan: los mecanismos que la producen, las relaciones de poder que la sostienen, las narrativas que la naturalizan y los sujetos que la experimentan de maneras diferenciadas.",
      "Bourdieu, Piketty, Sen, Quijano y Fraser: qué ve cada teoría de la desigualdad y qué deja en sombra. Incluye un cuadro comparativo y una lectura para El Salvador y Centroamérica.",
    ],
  },
  "coyuntura": {
    titulo: ["Coyuntura", "Cómo se hace un análisis de coyuntura"],
    descripcion: [
      "Herramientas para el análisis coyuntural.",
      "Guía práctica para leer un momento político y social: coyuntura y estructura, cuatro dimensiones, actores y correlación de fuerzas, y un método en seis pasos, de la delimitación del tema a la síntesis.",
    ],
  },
  "teoria-fundamentada": {
    titulo: ["teoria fundamentada", "Teoría fundamentada: cómo se construyen las categorías"],
    descripcion: [
      "Como se construyen y argumentan categorías.",
      "De los datos a la teoría: la codificación paso a paso con un mismo fragmento de entrevista, el modelo paradigmático y las tres corrientes (straussiana, glaseriana y constructivista). Con 15 referencias.",
    ],
    nota: DE_PAGO,
  },
  "atlas-ti-guia-didactica": {
    titulo: ["Atlas ti Guia Didactica", "Atlas.ti: guía didáctica"],
    descripcion: [
      "Análisis cualitativo",
      "Guía didáctica para aprender cómo funciona Atlas.ti en el análisis cualitativo.",
    ],
    nota: DE_PAGO,
  },
  "metodologias-investigacion-urbana": {
    titulo: ["metodologias investigacion urbana", "¿Cómo investigamos la ciudad? Metodologías de investigación urbana"],
    descripcion: [
      "Aprendizaje interactivo",
      "Cuatro paradigmas y métodos cualitativos, cuantitativos y mixtos para estudiar la ciudad, de la etnografía de las calles al análisis espacial. Incluye un selector de método, una matriz de coherencia y un glosario.",
    ],
  },
  "corrientes-teoricas-urbanismo": {
    titulo: ["corrientes teoricas urbanismo", "Corrientes teóricas del urbanismo"],
    descripcion: [
      "Aprendizaje interactivo sobre teorías urbanas.",
      "Un siglo de pensamiento urbano en nueve corrientes, del funcionalismo de Le Corbusier a la ciudad de los 15 minutos. Con línea de tiempo, comparador, mapa de relaciones y glosario.",
    ],
  },
  "urbanismo-peaton": {
    titulo: ["urbanismo peaton", "La ciudad para las personas: urbanismo y prioridad peatonal"],
    descripcion: [
      "La crisis del peatón",
      "Por qué la ciudad se diseñó para el automóvil y qué proponen Jacobs, Gehl, Lefebvre, Whyte, Harvey y Moreno. Seis principios, estrategias de intervención, preguntas para el debate y un cuestionario.",
    ],
  },
  "librerias-python-r-invsocial": {
    titulo: ["Librerias Python R InvSocial", "Librerías de Python y R para investigación social"],
    descripcion: [
      "Aspectos básicos",
      "Catorce fichas para elegir herramienta, de pandas y dplyr a lavaan y sf: cuándo usar cada librería, qué ventajas tiene y qué nivel pide. Se filtran por lenguaje, categoría y nivel.",
    ],
    nota: "El recurso anuncia «22 librerías en total», pero muestra 14 fichas. La propuesta dice catorce.",
  },
  "trilogia-metodologica-interactiva": {
    titulo: ["Trilogia Metodologica Interactiva", "Trilogía metodológica interactiva"],
    descripcion: [
      "Aprendizaje para decisiones en campo",
      "Material interactivo para tomar decisiones metodológicas en el trabajo de campo.",
    ],
    nota: DE_PAGO,
  },
  "serie-analista": {
    titulo: ["serie analista", "Ser analista de datos no es saber usar software"],
    descripcion: [
      "Lo necesario para ser analista de datos.",
      "Diez fichas sobre lo que se necesita para pensar con datos: fundamentos estadísticos, herramientas como SPSS, Stata, R y Python, criterio profesional y ética del análisis.",
    ],
  },
  "riqueza-elsalvador-serie": {
    titulo: ["riqueza elsalvador serie", "Concentración de la riqueza en El Salvador"],
    descripcion: [
      "Como se concentra la riqueza en el país.",
      "Diez entregas sobre un país que crece pero no reparte: historia, datos, sistema fiscal, Estado, vida cotidiana, trabajo, migración y alternativas, con base académica.",
    ],
  },
  "posts-hinkelammert": {
    titulo: ["posts hinkelammert", "Yo vivo, si tú vives: once lecturas de Franz Hinkelammert"],
    descripcion: [
      "Uno de los pensadores mas prolíferos del siglo XX",
      "Once textos breves, uno por capítulo, para entrar en la crítica de Franz J. Hinkelammert: derechos humanos, democracia, racionalidad económica y una sociedad donde quepan todos.",
    ],
  },
  "inflacion-elsalvador-serie-1": {
    titulo: ["inflacion elsalvador serie (1)", "Diez razones para entender la inflación en El Salvador"],
    descripcion: [
      "Análisis de la situación de la inflación y encarecimiento de la vida.",
      "Por qué el dinero alcanza cada vez menos aunque la inflación parezca controlada. Diez entregas, de 2000 a 2026, sobre salarios, canasta básica, alimentos, vivienda, remesas y políticas públicas.",
    ],
  },
  "agro-sv-infografias": {
    titulo: ["agro sv infografias", "El Salvador: campo abandonado, mesa vulnerable"],
    descripcion: [
      "Información que analiza la situación del agro en el pais.",
      "Diez publicaciones con infografías sobre la crisis del agro, la dependencia alimentaria, los salarios, las remesas, el Corredor Seco y el hambre, con sus fuentes.",
    ],
  },
};

const limpio = (t: string) => t.replace(/\s+/g, " ").trim();
// Se propone solo sobre el texto que se revisó. Si el autor ya lo cambió, manda lo suyo.
const aplicar = (actual: string, c?: Cambio) => (c && limpio(actual) === limpio(c[0]) ? c[1] : actual);

export function proponerTextos(r: { slug: string; titulo: string; descripcion: string }) {
  const p = Object.hasOwn(PROPUESTAS, r.slug) ? PROPUESTAS[r.slug] : undefined;
  const titulo = aplicar(r.titulo, p?.titulo);
  const descripcion = aplicar(r.descripcion, p?.descripcion);
  const pendiente = titulo !== r.titulo || descripcion !== r.descripcion;
  return { titulo, descripcion, nota: (pendiente && p?.nota) || null };
}
