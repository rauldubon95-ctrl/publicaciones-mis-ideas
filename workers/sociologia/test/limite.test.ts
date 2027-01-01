// Pruebas del límite de consultas.  Ejecutar:  npx tsx workers/sociologia/test/limite.test.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import worker from "../src/index";
import type { Env } from "../src/types";

let n = 0;
const t = async (nombre: string, fn: () => Promise<void>) => { await fn(); n++; console.log("  ✔", nombre); };

const CLAVE = "clave-solo-de-prueba";
const kv = new Map<string, string>();
const env = {
  RATE_LIMIT: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v) },
  D1_SYNC_SECRET: CLAVE,
  SESSION_SIGNING_SECRET: "otra-clave-de-prueba",
} as unknown as Env;
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const firma = (mensaje: string, clave = CLAVE) => createHmac("sha256", clave).update(mensaje).digest("hex");

const pedir = async (ip: string, cabeceras: Record<string, string> = {}, ruta = "/", cuerpo: unknown = { pregunta: "hola" }) => {
  const r = await worker.fetch(
    new Request(`https://asistente.example${ruta}`, { method: "POST", headers: { "CF-Connecting-IP": ip, ...cabeceras }, body: JSON.stringify(cuerpo) }),
    env, ctx,
  );
  return { status: r.status, traza: r.headers.get("X-Trace-Id") ?? "", datos: (await r.json()) as Record<string, unknown> };
};
const estados = async (veces: number, ...args: Parameters<typeof pedir>) => {
  const lista: number[] = [];
  for (let i = 0; i < veces; i++) lista.push((await pedir(...args)).status);
  return lista;
};

(async () => {
  await t("sin la firma del sitio: 5 consultas por dirección", async () => {
    assert.deepEqual(await estados(6, "203.0.113.7"), [200, 200, 200, 200, 200, 429]);
    assert.equal((await pedir("203.0.113.8")).status, 200);
  });
  await t("la dirección nunca se guarda en claro", async () => {
    assert.ok(kv.size > 1);
    for (const k of kv.keys()) assert.ok(!k.includes("203.0.113"), k);
  });
  await t("con la firma del sitio no cuenta aquí: ya lo hizo el sitio", async () => {
    assert.deepEqual(await estados(8, "198.51.100.1", { "X-Sitio": firma("chat-sitio-v1") }), Array(8).fill(200));
  });
  await t("una firma inventada, de otro uso o de otra clave no vale", async () => {
    for (const [i, f] of ["x", firma("aportes-v1"), firma("chat-sitio-v1", "otra")].entries()) {
      assert.equal((await estados(6, `198.51.100.${10 + i}`, { "X-Sitio": f })).at(-1), 429);
    }
  });
  await t("sin la clave configurada, ninguna firma vale", async () => {
    const sin = { ...env, D1_SYNC_SECRET: undefined } as unknown as Env;
    const { vieneDelSitio } = await import("../src/ratelimit");
    assert.equal(await vieneDelSitio(new Request("https://a.example", { headers: { "X-Sitio": firma("chat-sitio-v1") } }), sin), false);
  });
  await t("el análisis directo usa el mismo límite, y cada consulta cuenta una vez", async () => {
    const cuerpo = { skill: "no-existe", query: "hegemonía" };
    assert.deepEqual(await estados(6, "192.0.2.1", {}, "/skill", cuerpo), [404, 404, 404, 404, 404, 429]);
  });
  await t("el identificador de traza ajeno solo se acepta si es corto y simple", async () => {
    const sitio = { "X-Sitio": firma("chat-sitio-v1") };
    assert.equal((await pedir("192.0.2.2", { ...sitio, "X-Trace-Id": "abc-123" })).traza, "abc-123");
    for (const raro of ["a".repeat(5000), "<b>x</b>"]) assert.match((await pedir("192.0.2.2", { ...sitio, "X-Trace-Id": raro })).traza, /^[0-9a-f-]{36}$/);
  });
  console.log(`\n${n} pruebas OK`);
})().catch((e) => { console.error(e); process.exit(1); });
