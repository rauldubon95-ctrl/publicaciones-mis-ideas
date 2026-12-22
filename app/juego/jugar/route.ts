import { readFile } from "node:fs/promises";
import path from "node:path";

// Se lee al compilar y queda como respuesta estática.
export const dynamic = "force-static";

// Edición gratuita del juego. Mismo aislamiento que /api/recursos/[slug]/html (sandbox sin
// `allow-same-origin`); por eso guarda la partida a través de la página que lo contiene
// (components/JuegoMarco.tsx). proxy.ts deja pasar esta ruta sin imponerle la CSP general.
export async function GET() {
  const html = await readFile(path.join(process.cwd(), "lib/juego/observatorio-gratis.html"), "utf8");
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self';",
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
