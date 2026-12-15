// Estado de la configuración del servidor: SOLO nombres y un booleano
// (presente / ausente). Nunca se lee ni se devuelve el valor de una variable.
// Sirve para que el administrador vea de un vistazo qué falta en Vercel sin
// tener que abrir el panel de la plataforma.

export interface VariableEstado {
  nombre: string;
  grupo: string;
  /** true = sin ella alguna función deja de trabajar */
  requerida: boolean;
  presente: boolean;
  nota?: string;
}

interface Definicion {
  nombre: string;
  grupo: string;
  requerida: boolean;
  nota?: string;
  /** Alternativas heredadas que también cuentan como «presente». */
  alternativas?: string[];
}

const DEFINICIONES: Definicion[] = [
  { nombre: "DATABASE_URL", grupo: "Base de datos", requerida: true },
  { nombre: "DIRECT_URL", grupo: "Base de datos", requerida: true },
  { nombre: "NEXT_PUBLIC_SUPABASE_URL", grupo: "Supabase", requerida: true },
  { nombre: "SUPABASE_URL", grupo: "Supabase", requerida: true },
  { nombre: "SUPABASE_SERVICE_ROLE_KEY", grupo: "Supabase", requerida: true },
  { nombre: "ADMIN_PASSWORD", grupo: "Administración", requerida: true, alternativas: ["ADMIN_SECRET"] },
  { nombre: "SESSION_SIGNING_SECRET", grupo: "Administración", requerida: true, nota: "Debe tener el mismo valor en el Worker" },
  { nombre: "WORKER_URL", grupo: "Asistente de IA", requerida: true, nota: "Sin ella el asistente responde «no disponible»" },
  { nombre: "D1_SYNC_SECRET", grupo: "Asistente de IA", requerida: true, nota: "Debe tener el mismo valor en el Worker" },
  { nombre: "PAYPAL_CLIENT_ID", grupo: "Pagos", requerida: true },
  { nombre: "PAYPAL_CLIENT_SECRET", grupo: "Pagos", requerida: true },
  { nombre: "PAYPAL_ENV", grupo: "Pagos", requerida: true },
  { nombre: "PAYPAL_WEBHOOK_ID", grupo: "Pagos", requerida: true },
  { nombre: "RESEND_API_KEY", grupo: "Correo", requerida: true },
  { nombre: "FROM_EMAIL", grupo: "Correo", requerida: true },
  { nombre: "ADMIN_EMAIL", grupo: "Correo", requerida: true },
  { nombre: "NEXT_PUBLIC_APP_URL", grupo: "Operación", requerida: true },
  { nombre: "HEALTH_TOKEN", grupo: "Operación", requerida: false },
  { nombre: "CRON_SECRET", grupo: "Operación", requerida: true },
  {
    nombre: "PRIVACIDAD_DOMICILIO",
    grupo: "Aviso de privacidad",
    requerida: false,
    nota: "Domicilio que se publica en /privacidad (la ley salvadoreña pide indicarlo)",
  },
  {
    nombre: "PRIVACIDAD_TELEFONO",
    grupo: "Aviso de privacidad",
    requerida: false,
    nota: "Teléfono de contacto opcional para /privacidad",
  },
];

function hayValor(nombre: string): boolean {
  const v = process.env[nombre];
  return typeof v === "string" && v.trim().length > 0;
}

export function estadoConfiguracion(): VariableEstado[] {
  return DEFINICIONES.map((d) => ({
    nombre: d.nombre,
    grupo: d.grupo,
    requerida: d.requerida,
    presente: hayValor(d.nombre) || (d.alternativas ?? []).some(hayValor),
    ...(d.nota ? { nota: d.nota } : {}),
  }));
}
