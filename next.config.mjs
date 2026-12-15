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
    ];
  },

  productionBrowserSourceMaps: false,

  // exceljs es solo-Node y arrastra `unzipper`, cuyo código hace un require
  // opcional de '@aws-sdk/client-s3' (solo para abrir ZIP desde S3). Si
  // Turbopack lo empaqueta, no resuelve ese módulo y el build falla. Como
  // paquete externo se carga en ejecución desde node_modules y ese require
  // (perezoso, dentro de una función) nunca se ejecuta. Solo lo usa
  // /api/admin/tableros (subida de Excel, admin).
  serverExternalPackages: ["exceljs"],

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: SUPABASE_HOST,
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
