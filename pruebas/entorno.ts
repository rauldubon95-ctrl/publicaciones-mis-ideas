// Arranca el sitio YA COMPILADO contra una base local y servicios de mentira.
// Las pruebas hablan con él por HTTP, igual que un navegador: pasan por proxy.ts, las rutas y las páginas.

import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const RAIZ = path.resolve(__dirname, "..");
const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
export const CLAVE_ADMIN = "clave-solo-de-prueba";

// ── Base de datos: solo local, y en un esquema aparte que se crea y se borra en cada corrida ──
function urlLocal(esquema: string): string {
  const cruda = process.env.DATABASE_URL;
  if (!cruda) throw new Error("Falta DATABASE_URL (una base PostgreSQL local).");
  const u = new URL(cruda);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) {
    throw new Error("Las pruebas solo corren contra una base LOCAL (127.0.0.1). No se hizo nada.");
  }
  u.search = `?schema=${esquema}`;
  return u.toString();
}

export async function crearBase(esquema: string): Promise<PrismaClient> {
  const url = urlLocal(esquema);
  const cliente = new PrismaClient({ datasources: { db: { url } } });
  await cliente.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
    cwd: RAIZ,
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: "pipe",
  });
  return cliente;
}

export async function borrarBase(cliente: PrismaClient, esquema: string): Promise<void> {
  await cliente.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${esquema}" CASCADE`);
  await cliente.$disconnect();
}

// ── Servicios de mentira: PayPal, Resend y el almacén de archivos ──
export interface Correo { from: string; to: string | string[]; subject: string; html?: string; reply_to?: string | string[] }
export interface OrdenPayPal {
  purchase_units: { amount: { currency_code: string; value: string }; custom_id?: string }[];
  payment_source: { paypal: { experience_context: { return_url: string } } };
}

export const servicios = {
  ordenes: [] as OrdenPayPal[],
  capturas: [] as string[],
  correos: [] as Correo[],
  /** Lo que el sitio le envía al asistente. */
  preguntas: [] as { cabeceras: http.IncomingHttpHeaders; cuerpo: unknown }[],
  llamadasPaypalReal: 0,
  paypalCaido: false,
  resendCaido: false,
  estadoCaptura: "COMPLETED",
  /** Lo que PayPal dice del dinero, aparte del estado de la orden. */
  cobro: {} as { status?: string; value?: string; currency_code?: string },
  /** bucket → ruta → contenido */
  archivos: {} as Record<string, Record<string, Buffer>>,
  archivoIlegible: "",
};
export const FIRMA_BUENA = "firma-buena";
export const CLAVE_ASISTENTE = "clave-solo-de-prueba-del-asistente";
export const CLAVE_AVISOS_CORREO = `whsec_${Buffer.from("clave-solo-de-prueba-0123456789").toString("base64")}`;
let numeroDeOrden = 0;
const montoDeOrden = new Map<string, { currency_code: string; value: string }>();

async function cuerpo(req: http.IncomingMessage): Promise<string> {
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  return Buffer.concat(partes).toString("utf8");
}

const falsos = http.createServer(async (req, res) => {
  const ruta = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  const texto = await cuerpo(req);
  const json = (codigo: number, dato: unknown) => {
    res.writeHead(codigo, { "Content-Type": "application/json" });
    res.end(JSON.stringify(dato));
  };

  if (ruta.startsWith("/paypal-real")) {
    servicios.llamadasPaypalReal++;
    return json(500, {});
  }
  if (ruta.startsWith("/paypal/")) {
    if (servicios.paypalCaido) return json(503, {});
    if (ruta.endsWith("/v1/oauth2/token")) return json(200, { access_token: "token" });
    if (ruta.endsWith("/verify-webhook-signature")) {
      const ok = (JSON.parse(texto) as { transmission_sig: string }).transmission_sig === FIRMA_BUENA;
      return json(200, { verification_status: ok ? "SUCCESS" : "FAILURE" });
    }
    const captura = ruta.match(/\/orders\/([^/]+)\/capture$/);
    if (captura) {
      servicios.capturas.push(captura[1]);
      return json(201, {
        status: servicios.estadoCaptura,
        purchase_units: [{ payments: { captures: [{
          status: servicios.cobro.status ?? servicios.estadoCaptura,
          amount: {
            currency_code: servicios.cobro.currency_code ?? montoDeOrden.get(captura[1])?.currency_code ?? "USD",
            value: servicios.cobro.value ?? montoDeOrden.get(captura[1])?.value ?? "5.00",
          },
        }] } }],
      });
    }
    if (ruta.endsWith("/v2/checkout/orders")) {
      const orden = JSON.parse(texto) as OrdenPayPal;
      servicios.ordenes.push(orden);
      const id = `ORDEN-${++numeroDeOrden}`;
      montoDeOrden.set(id, orden.purchase_units[0].amount);
      return json(201, { id, links: [{ rel: "payer-action", href: `https://www.sandbox.paypal.com/pagar/${id}` }] });
    }
  }
  if (ruta === "/asistente") {
    servicios.preguntas.push({ cabeceras: req.headers, cuerpo: JSON.parse(texto) });
    return json(200, { respuesta: "Respuesta de prueba", fuentes: [], esPremium: false });
  }
  if (ruta === "/resend/emails") {
    if (servicios.resendCaido) return json(500, { name: "internal_server_error", message: "caído", statusCode: 500 });
    servicios.correos.push(JSON.parse(texto) as Correo);
    return json(200, { id: `correo-${servicios.correos.length}` });
  }

  const lista = ruta.match(/^\/storage\/v1\/object\/list\/([^/]+)$/);
  if (lista) {
    const prefijo = (JSON.parse(texto) as { prefix: string }).prefix;
    const base = prefijo ? `${prefijo}/` : "";
    const nombres = new Map<string, boolean>();
    for (const r of Object.keys(servicios.archivos[lista[1]] ?? {})) {
      if (!r.startsWith(base)) continue;
      const [primero, ...resto] = r.slice(base.length).split("/");
      nombres.set(primero, resto.length > 0);
    }
    return json(200, [...nombres].map(([name, carpeta]) => ({ name, id: carpeta ? null : name, metadata: null })));
  }
  const objeto = ruta.match(/^\/storage\/v1\/object\/(?!public|sign)([^/]+)\/(.+)$/);
  if (objeto) {
    const datos = servicios.archivos[objeto[1]]?.[objeto[2]];
    if (!datos || servicios.archivoIlegible === objeto[2]) return json(400, { statusCode: "404", message: "not found" });
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    return res.end(datos);
  }
  return json(404, { error: `sin respuesta preparada para ${req.method} ${ruta}` });
});

// ── El sitio ──
let sitio: ChildProcess | undefined;
let base = "";
let registro = "";

export async function arrancar(esquema: string): Promise<PrismaClient> {
  if (!existsSync(path.join(RAIZ, ".next/BUILD_ID"))) throw new Error("Falta compilar: corre antes `npm run build`.");
  // Next guarda en disco lo que memoriza: sin esto, una corrida leería datos de la anterior.
  rmSync(path.join(RAIZ, ".next/cache/fetch-cache"), { recursive: true, force: true });
  const cliente = await crearBase(esquema);
  await new Promise<void>((r) => falsos.listen(0, "127.0.0.1", r));
  const dirFalsos = `http://127.0.0.1:${(falsos.address() as AddressInfo).port}`;

  const libre = http.createServer();
  await new Promise<void>((r) => libre.listen(0, "127.0.0.1", r));
  const puerto = (libre.address() as AddressInfo).port;
  await new Promise((r) => libre.close(r));
  base = `http://127.0.0.1:${puerto}`;

  const url = urlLocal(esquema);
  sitio = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(puerto)], {
    cwd: RAIZ,
    // Lista cerrada: nada del equipo (llaves reales incluidas) llega al servidor de pruebas.
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      NODE_OPTIONS: `--require ${JSON.stringify(path.join(__dirname, "sin-internet.cjs"))}`,
      PRUEBAS_SERVICIOS: dirFalsos,
      DATABASE_URL: url,
      DIRECT_URL: url,
      POSTGRES_PRISMA_URL: "",
      ADMIN_PASSWORD: CLAVE_ADMIN,
      SESSION_SIGNING_SECRET: "secreto-solo-de-prueba-0123456789abcdef",
      NEXT_PUBLIC_APP_URL: base,
      PAYPAL_ENV: "sandbox",
      PAYPAL_CLIENT_ID: "cliente-de-prueba",
      PAYPAL_CLIENT_SECRET: "secreto-de-prueba",
      PAYPAL_WEBHOOK_ID: "webhook-de-prueba",
      RESEND_API_KEY: "re_de_prueba",
      RESEND_WEBHOOK_SECRET: CLAVE_AVISOS_CORREO,
      ADMIN_EMAIL: "administracion@ejemplo.org",
      SUPABASE_URL: dirFalsos,
      NEXT_PUBLIC_SUPABASE_URL: dirFalsos,
      SUPABASE_SERVICE_ROLE_KEY: "llave-de-prueba",
      WORKER_URL: `${dirFalsos}/asistente`,
      D1_SYNC_SECRET: CLAVE_ASISTENTE,
    } as NodeJS.ProcessEnv,
    stdio: "pipe",
  });
  sitio.stdout?.on("data", (d) => (registro += d));
  sitio.stderr?.on("data", (d) => (registro += d));

  for (let i = 0; i < 100; i++) {
    if (sitio.exitCode !== null) throw new Error(`El sitio no arrancó:\n${registro}`);
    if (await fetch(`${base}/api/health`, { headers: { "User-Agent": NAVEGADOR } }).then((r) => r.ok, () => false)) return cliente;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`El sitio no respondió a tiempo:\n${registro}`);
}

export async function apagar(cliente: PrismaClient, esquema: string): Promise<void> {
  if (sitio && sitio.exitCode === null) {
    const fin = new Promise((r) => sitio?.once("exit", r));
    sitio.kill();
    await fin;
  }
  falsos.closeAllConnections();
  falsos.close();
  await borrarBase(cliente, esquema);
}

export const registroDelSitio = () => registro;

// ── Peticiones ──
let siguienteIp = 0;
/** Cada visitante tiene su propia IP, para que los límites por IP no mezclen pruebas. */
export function visitante() {
  const n = ++siguienteIp;
  const ip = `10.0.${Math.floor(n / 250)}.${(n % 250) + 1}`;
  const galletas = new Map<string, string>();
  return {
    galletas,
    async pedir(ruta: string, opciones: RequestInit & { json?: unknown } = {}): Promise<Response> {
      const { json, headers, ...resto } = opciones;
      const r = await fetch(base + ruta, {
        redirect: "manual",
        ...resto,
        ...(json !== undefined && { method: resto.method ?? "POST", body: JSON.stringify(json) }),
        headers: {
          "User-Agent": NAVEGADOR,
          "x-forwarded-for": ip,
          ...(json !== undefined && { "Content-Type": "application/json" }),
          ...(galletas.size > 0 && { Cookie: [...galletas].map(([k, v]) => `${k}=${v}`).join("; ") }),
          ...headers,
        },
      });
      for (const c of r.headers.getSetCookie()) {
        const [par] = c.split(";");
        const i = par.indexOf("=");
        galletas.set(par.slice(0, i), par.slice(i + 1));
      }
      return r;
    },
  };
}
export type Visitante = ReturnType<typeof visitante>;

/** Destino de una redirección, sin el dominio. */
export function destino(r: Response): string {
  const l = r.headers.get("location");
  if (!l) return `(sin redirección: ${r.status})`;
  const u = new URL(l, base);
  return u.pathname + u.search;
}

/** Espera a que se cumpla algo que el sitio hace después de responder. */
export async function esperar(condicion: () => boolean | Promise<boolean>, ms = 3000): Promise<boolean> {
  for (const fin = Date.now() + ms; Date.now() < fin; ) {
    if (await condicion()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}
