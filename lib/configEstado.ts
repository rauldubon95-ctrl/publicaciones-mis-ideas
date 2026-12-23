// Estado de la configuración del servidor: SOLO nombres y un booleano
// (presente / ausente). Nunca se lee ni se devuelve el valor de una variable.
// Sirve para que el administrador vea de un vistazo qué falta en Vercel sin
// tener que abrir el panel de la plataforma.
//
// Cada variable lleva su explicación en lenguaje llano (qué es, para qué sirve y
// qué pasa si falta), porque esta pantalla la lee una persona, no un programador.

export interface VariableEstado {
  nombre: string;
  /** Nombre corriente de lo que configura ("Contraseña del panel"). */
  etiqueta: string;
  grupo: string;
  /** true = sin ella alguna función deja de trabajar */
  requerida: boolean;
  presente: boolean;
  /** Para qué sirve, en una frase. */
  paraQue: string;
  /** Qué se nota si falta. */
  siFalta: string;
  nota?: string;
}

interface Definicion {
  nombre: string;
  etiqueta: string;
  grupo: string;
  requerida: boolean;
  paraQue: string;
  siFalta: string;
  nota?: string;
  /** Alternativas heredadas que también cuentan como «presente». */
  alternativas?: string[];
}

export const GRUPO_PRIVACIDAD = "Contacto en el aviso de privacidad";

const DEFINICIONES: Definicion[] = [
  // ── Base de datos ──
  {
    nombre: "DATABASE_URL",
    etiqueta: "Conexión a la base de datos",
    grupo: "Base de datos",
    requerida: true,
    paraQue: "Es la dirección de la base de datos (Supabase) donde viven tus textos, suscriptores y ventas.",
    siFalta: "El sitio no puede leer ni guardar nada.",
  },
  {
    nombre: "DIRECT_URL",
    etiqueta: "Conexión directa a la base de datos",
    grupo: "Base de datos",
    requerida: true,
    paraQue: "Segunda dirección de la misma base, que usan las herramientas de mantenimiento.",
    siFalta: "Fallan las migraciones y el despliegue.",
  },
  // ── Archivos ──
  {
    nombre: "NEXT_PUBLIC_SUPABASE_URL",
    etiqueta: "Dirección pública de Supabase",
    grupo: "Archivos (portadas, PDFs, cómics)",
    requerida: true,
    paraQue: "Permite mostrar en las páginas los archivos guardados en Supabase.",
    siFalta: "Las imágenes y archivos no se ven.",
  },
  {
    nombre: "SUPABASE_URL",
    etiqueta: "Dirección de Supabase (servidor)",
    grupo: "Archivos (portadas, PDFs, cómics)",
    requerida: true,
    paraQue: "Misma dirección, usada por el sitio al subir y revisar archivos.",
    siFalta: "No se pueden subir portadas, PDFs ni cómics.",
  },
  {
    nombre: "SUPABASE_SERVICE_ROLE_KEY",
    etiqueta: "Llave de administración de Supabase",
    grupo: "Archivos (portadas, PDFs, cómics)",
    requerida: true,
    paraQue: "Llave secreta que autoriza al sitio a subir y borrar archivos.",
    siFalta: "No se pueden subir ni borrar archivos.",
  },
  // ── Panel ──
  {
    nombre: "ADMIN_PASSWORD",
    etiqueta: "Contraseña del panel",
    grupo: "Acceso al panel",
    requerida: true,
    paraQue: "La contraseña con la que entras a /admin.",
    siFalta: "Nadie, ni tú, puede entrar al panel.",
    alternativas: ["ADMIN_SECRET"],
  },
  {
    nombre: "SESSION_SIGNING_SECRET",
    etiqueta: "Clave que protege tu sesión",
    grupo: "Acceso al panel",
    requerida: true,
    paraQue: "Firma tu sesión para que nadie pueda falsificarla.",
    siFalta: "No se puede iniciar sesión en el panel.",
    nota: "Debe tener el mismo valor en Vercel y en Cloudflare (el asistente de IA).",
  },
  // ── Asistente ──
  {
    nombre: "WORKER_URL",
    etiqueta: "Dirección del asistente de IA",
    grupo: "Asistente de IA",
    requerida: true,
    paraQue: "Dónde vive el asistente (en Cloudflare); la web le envía las preguntas.",
    siFalta: "El asistente responde «no disponible».",
  },
  {
    nombre: "D1_SYNC_SECRET",
    etiqueta: "Clave compartida con el asistente",
    grupo: "Asistente de IA",
    requerida: true,
    paraQue: "Clave que la web y el asistente usan para reconocerse y pasarse tus textos.",
    siFalta: "Los textos nuevos no llegan al asistente y su panel de observabilidad muestra «No configurado».",
    nota: "Debe tener el mismo valor en Vercel y en Cloudflare.",
  },
  // ── Pagos ──
  {
    nombre: "PAYPAL_CLIENT_ID",
    etiqueta: "Identificador de tu cuenta PayPal",
    grupo: "Pagos (PayPal)",
    requerida: true,
    paraQue: "Identifica tu cuenta PayPal al cobrar libros, artículos y donaciones.",
    siFalta: "No se puede cobrar.",
  },
  {
    nombre: "PAYPAL_CLIENT_SECRET",
    etiqueta: "Llave secreta de PayPal",
    grupo: "Pagos (PayPal)",
    requerida: true,
    paraQue: "Llave que autoriza al sitio a crear y confirmar cobros en tu nombre.",
    siFalta: "No se puede cobrar.",
  },
  {
    nombre: "PAYPAL_ENV",
    etiqueta: "Modo de PayPal (pruebas o real)",
    grupo: "Pagos (PayPal)",
    requerida: true,
    paraQue: "Indica si los cobros son de prueba o con dinero real.",
    siFalta: "El sitio no sabe a qué PayPal conectarse.",
  },
  {
    nombre: "PAYPAL_WEBHOOK_ID",
    etiqueta: "Aviso automático de PayPal (webhook)",
    grupo: "Pagos (PayPal)",
    requerida: true,
    paraQue: "Permite que PayPal avise al sitio, por su cuenta, cuando un pago se completa (aunque la persona cierre la ventana).",
    siFalta: "Un pago puede quedar «pendiente» si el comprador no regresa a tu sitio.",
  },
  // ── Correo ──
  {
    nombre: "RESEND_API_KEY",
    etiqueta: "Llave del servicio de correo",
    grupo: "Correo",
    requerida: true,
    paraQue: "Permite enviar correos: confirmaciones, enlaces de compra, avisos a suscriptores y alertas.",
    siFalta: "No sale ningún correo.",
  },
  {
    nombre: "FROM_EMAIL",
    etiqueta: "Remitente de los correos",
    grupo: "Correo",
    requerida: false,
    paraQue: "El nombre y la dirección que ve quien recibe tus correos.",
    siFalta: "Los correos salen igual, con el remitente que trae el código.",
  },
  {
    nombre: "ADMIN_EMAIL",
    etiqueta: "Tu correo para avisos",
    grupo: "Correo",
    requerida: true,
    paraQue: "A dónde te llegan las alertas, las ventas y las donaciones. No se muestra en el sitio: la dirección pública es la de lib/contacto.ts.",
    siFalta: "Las ventas y alertas llegan al buzón público de contacto, y no se te avisa cuando alguien te escribe ahí.",
  },
  {
    nombre: "COPIA_AVISOS_EMAIL",
    etiqueta: "Dónde te llega la copia de cada aviso",
    grupo: "Correo",
    requerida: false,
    paraQue: "Cada vez que se avisa a los suscriptores de un texto, te llega un correo con el resultado a esta dirección.",
    siFalta: "La copia llega a «Tu correo para avisos» (ADMIN_EMAIL).",
  },
  {
    nombre: "RESEND_WEBHOOK_SECRET",
    etiqueta: "Clave de los mensajes recibidos",
    grupo: "Correo",
    requerida: false,
    paraQue: "Permite avisarte cuando alguien escribe a la dirección de contacto. Se copia en Resend → Webhooks.",
    siFalta: "Los mensajes llegan igual al buzón de Resend, pero no recibes aviso.",
  },
  // ── Operación ──
  {
    nombre: "NEXT_PUBLIC_APP_URL",
    etiqueta: "Dirección pública del sitio",
    grupo: "Funcionamiento del sitio",
    requerida: true,
    paraQue: "La dirección (https://rauldubon.org) que se usa en los enlaces de los correos.",
    siFalta: "Los enlaces de los correos pueden apuntar a otro sitio.",
  },
  {
    nombre: "CRON_SECRET",
    etiqueta: "Clave de la revisión diaria",
    grupo: "Funcionamiento del sitio",
    requerida: true,
    paraQue: "Autoriza la tarea diaria que limpia datos vencidos y te avisa si algo se cae.",
    siFalta: "La limpieza y las alertas de salud no corren.",
  },
  {
    nombre: "HEALTH_TOKEN",
    etiqueta: "Clave para un monitor externo",
    grupo: "Funcionamiento del sitio",
    requerida: false,
    paraQue: "Solo si usas un servicio externo (tipo UptimeRobot) que vigila tu sitio.",
    siFalta: "Nada: el monitor externo simplemente no podría consultar el estado.",
  },
  // ── Privacidad ──
  {
    nombre: "PRIVACIDAD_DOMICILIO",
    etiqueta: "Tu domicilio",
    grupo: GRUPO_PRIVACIDAD,
    requerida: false,
    paraQue: "Se publica en el aviso de privacidad como dirección del responsable de los datos.",
    siFalta: "El aviso se muestra sin domicilio. Si hace falta ponerlo por ley, que lo confirme quien revise el aviso.",
  },
  {
    nombre: "PRIVACIDAD_TELEFONO",
    etiqueta: "Tu teléfono de contacto",
    grupo: GRUPO_PRIVACIDAD,
    requerida: false,
    paraQue: "Se publica en el aviso de privacidad como teléfono de contacto (opcional).",
    siFalta: "El aviso se muestra solo con tu correo.",
  },
];

function hayValor(nombre: string): boolean {
  const v = process.env[nombre];
  return typeof v === "string" && v.trim().length > 0;
}

// Las pone la plataforma, no el proyecto.
const DE_LA_PLATAFORMA =
  /^(VERCEL|NOW_|AWS_|LAMBDA_|NODE_|NPM_|NEXT_(?!PUBLIC_)|TURBO|NX_|LD_|LC_|OTEL_|PRUEBAS_|PATH$|HOME$|PWD$|OLDPWD$|SHLVL$|LANG$|TZ$|HOSTNAME$|PORT$|USER$|LOGNAME$|SHELL$|TERM$|TMPDIR$|CI$)/;

/** Nombres (nunca valores) de variables que existen en el servidor y el código no usa. */
export function variablesSinUso(entorno: Record<string, string | undefined> = process.env): string[] {
  const conocidas = new Set(DEFINICIONES.flatMap((d) => [d.nombre, ...(d.alternativas ?? [])]));
  return Object.keys(entorno)
    .filter((n) => /^[A-Z][A-Z0-9_]*$/.test(n) && !conocidas.has(n) && !DE_LA_PLATAFORMA.test(n))
    .sort();
}

export function estadoConfiguracion(): VariableEstado[] {
  return DEFINICIONES.map((d) => ({
    nombre: d.nombre,
    etiqueta: d.etiqueta,
    grupo: d.grupo,
    requerida: d.requerida,
    presente: hayValor(d.nombre) || (d.alternativas ?? []).some(hayValor),
    paraQue: d.paraQue,
    siFalta: d.siFalta,
    ...(d.nota ? { nota: d.nota } : {}),
  }));
}
