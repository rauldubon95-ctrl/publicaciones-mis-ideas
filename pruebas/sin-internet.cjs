// Se carga dentro del servidor de pruebas, antes que el sitio (NODE_OPTIONS=--require).
// Desvía PayPal y Resend a los servicios de mentira y BLOQUEA cualquier otra salida a Internet:
// una prueba nunca puede cobrar, enviar un correo ni tocar un servicio real.
const real = globalThis.fetch;
const falso = process.env.PRUEBAS_SERVICIOS;
const DESVIOS = {
  "api-m.sandbox.paypal.com": "/paypal",
  "api-m.paypal.com": "/paypal-real",
  "api.resend.com": "/resend",
};

globalThis.fetch = function fetchDePrueba(entrada, opciones) {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return real(entrada, opciones);
  const desvio = falso && DESVIOS[url.hostname];
  if (!desvio) return Promise.reject(new Error(`Prueba: salida a Internet bloqueada (${url.hostname})`));
  const destino = `${falso}${desvio}${url.pathname}${url.search}`;
  return entrada instanceof Request ? real(new Request(destino, entrada), opciones) : real(destino, opciones);
};
