import FOTOS_RECURSOS from "./lib/fotosRecursos.json" with { type: "json" };

/** @type {import('next').NextConfig} */

const SUPABASE_HOST = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "*.supabase.co";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://www.paypal.com\")",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Content-Security-Policy se establece dinámicamente en proxy.ts
  // (nonce por petición + strict-dynamic). No establecer aquí para evitar
  // conflictos con el header dinámico que genera el proxy.
];

const nextConfig = {
  // Next 16.4 agrega por defecto un bloque de instrucciones al AGENTS.md del
  // repo cada vez que corre `next dev`. Ese archivo es el plan maestro de
  // agentes del proyecto (sesión 41): no se toca automáticamente.
  agentRules: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      // Tipografías y librería de los recursos (lib/adaptarRecurso.ts). El recurso no tiene origen
      // propio, así que el navegador exige este permiso para leerlas. Son archivos públicos.
      {
        source: "/estaticos/:ruta*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      // El nombre lleva la huella del contenido: pueden guardarse un año.
      {
        source: "/estaticos/fuentes/:archivo(.*\\.woff2)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },

  productionBrowserSourceMaps: false,
  poweredByHeader: false,

  // exceljs es solo-Node y arrastra `unzipper`, cuyo código hace un require
  // opcional de '@aws-sdk/client-s3' (solo para abrir ZIP desde S3). Si
  // Turbopack lo empaqueta, no resuelve ese módulo y el build falla. Como
  // paquete externo se carga en ejecución desde node_modules y ese require
  // (perezoso, dentro de una función) nunca se ejecuta. Solo lo usa
  // /api/admin/tableros (subida de Excel, admin).
  serverExternalPackages: ["exceljs"],

  // Prisma trae también motores WebAssembly (PostgreSQL, MySQL y SQLite) para entornos sin Node. Aquí se usa el
  // motor nativo: dejarlos fuera quita ~6 MB a cada función, y Vercel guarda una copia por publicación.
  outputFileTracingExcludes: {
    "/**": ["./node_modules/@prisma/client/runtime/query_engine_bg.*"],
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: SUPABASE_HOST,
        pathname: "/storage/v1/object/public/**",
      },
      // Solo las fotos que usan los recursos, una por una: con un comodín, cualquiera podría
      // gastar el optimizador de imágenes del sitio. Las pide el servidor, no quien lee.
      ...FOTOS_RECURSOS.map((id) => ({
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: `/${id}`,
        search: "?w=1200&q=80&fm=jpg",
      })),
    ],
  },
};

export default nextConfig;
