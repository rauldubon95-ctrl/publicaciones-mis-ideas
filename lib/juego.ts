// Juego «Observatorio: los tres clásicos». Hay dos ediciones:
//  - Gratuita: `lib/juego/observatorio-gratis.html`, un solo archivo que se arma en el repositorio
//    del juego. La sirve /juego/jugar.
//  - Completa: NUNCA va en este repositorio, que es público. Es un recurso de pago normal. Se sube y se
//    actualiza en /admin/juego, que le pone este título y este slug; /juego la reconoce por el slug.
export const TITULO_JUEGO = "Observatorio: los tres clásicos";
export const TITULO_JUEGO_COMPLETO = "Observatorio: edición completa";
export const SLUG_JUEGO_COMPLETO = "observatorio-edicion-completa";
export const RUTA_JUEGO_GRATIS = "/juego/jugar";

/** Tope del archivo que se sube. Vercel rechaza peticiones de más de 4.5 MB. */
export const MAXIMO_ARCHIVO_JUEGO = 4_000_000;
