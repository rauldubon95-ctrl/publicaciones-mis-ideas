// Huella con clave secreta de un dato personal (IP, correo) para usarlo como
// identificador interno SIN guardar el dato en claro.
//
// Por qué no un SHA-256 simple: el espacio de direcciones IPv4 es de apenas
// 2^32 valores, así que un hash sin clave se invierte probando todas. Con HMAC y
// una clave que solo vive en el servidor, quien obtenga la base de datos no puede
// recuperar la IP ni el correo por fuerza bruta.
//
// Qué NO es: no es anonimización. Es un seudónimo: con acceso a la clave del
// servidor se puede recalcular la huella de una IP conocida. Por eso, además, las
// huellas se borran en plazos cortos (ver `limpiarDatosVencidos` en security.ts).
//
// Funciona igual en Node y en el runtime Edge (usa Web Crypto).

const encoder = new TextEncoder();

/**
 * @param valor    dato a seudonimizar (IP, correo…)
 * @param dominio  separa usos distintos: la huella de la misma IP en «vistas» y en
 *                 «límite de uso» es diferente, así no se pueden cruzar entre sí
 * @param largo    caracteres hexadecimales que se conservan (máx. 64)
 */
export async function huella(valor: string, dominio: string, largo = 32): Promise<string> {
  // La clave nunca queda vacía (Web Crypto no admite claves de largo cero), incluso
  // si la variable de entorno faltara: en ese caso la huella es más débil, no falla.
  const clave = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(`huella-v1:${process.env.SESSION_SIGNING_SECRET ?? ""}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const firma = await globalThis.crypto.subtle.sign("HMAC", clave, encoder.encode(`${dominio}:${valor}`));
  return Array.from(new Uint8Array(firma), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, Math.min(Math.max(largo, 8), 64));
}
