// Pruebas de la retroalimentación. Ejecutar:  npx tsx workers/sociologia/test/feedback.test.ts
import assert from "node:assert/strict";
import {
  validarAporte,
  redactarDatosPersonales,
  generarCodigo,
  normalizarCodigo,
  limpiarTexto,
  esValor,
  handleAporte,
  handleValoracion,
  handleBorrarAporte,
  handleAportesAdmin,
  MAX_PREGUNTA,
  MAX_COMENTARIO,
} from "../src/feedback";
import { hmacHex } from "../src/telemetry";

let n = 0;
const t = async (nombre: string, fn: () => void | Promise<void>) => {
  await fn();
  n++;
  console.log("  ✔", nombre);
};

const base = {
  acepto: true,
  avisoVersion: "2026-12-15",
  valor: "no_util",
  contexto: "home",
  pregunta: "¿Qué es la anomia en Durkheim?",
  respuesta: "La anomia describe la pérdida de normas compartidas.",
};

// ── Doble de D1 y KV para probar los handlers sin Cloudflare ─────────────────
interface Fila { id: number; codigo_hash: string; expira_at: number; [k: string]: unknown }
function entornoFalso(secreto?: string) {
  const aportes: Fila[] = [];
  const valoraciones = new Map<string, number>();
  const kv = new Map<string, string>();
  let sigId = 1;
  const sentencias: string[] = [];
  const DB = {
    batch: async () => [],
    prepare(sql: string) {
      let args: unknown[] = [];
      const api = {
        bind(...a: unknown[]) { args = a; return api; },
        async run() {
          sentencias.push(sql);
          if (sql.startsWith("INSERT INTO aportes")) {
            aportes.push({ id: sigId++, codigo_hash: args[0] as string, creado_at: args[1], expira_at: args[2] as number,
              valor: args[3], contexto: args[4], pregunta: args[5], respuesta: args[6], comentario: args[7], aviso_version: args[8], revisado: 0 });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO valoraciones")) {
            const k = `${args[0]}|${args[1]}`;
            valoraciones.set(k, (valoraciones.get(k) ?? 0) + 1);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("DELETE FROM aportes WHERE codigo_hash")) {
            const i = aportes.findIndex((f) => f.codigo_hash === args[0]);
            if (i >= 0) aportes.splice(i, 1);
            return { meta: { changes: i >= 0 ? 1 : 0 } };
          }
          if (sql.startsWith("DELETE FROM aportes WHERE expira_at")) {
            const antes = aportes.length;
            for (let i = aportes.length - 1; i >= 0; i--) if (aportes[i].expira_at < (args[0] as number)) aportes.splice(i, 1);
            return { meta: { changes: antes - aportes.length } };
          }
          if (sql.startsWith("DELETE FROM aportes WHERE id")) {
            const i = aportes.findIndex((f) => f.id === args[0]);
            if (i >= 0) aportes.splice(i, 1);
            return { meta: { changes: i >= 0 ? 1 : 0 } };
          }
          return { meta: { changes: 0 } };
        },
        async first() { return { n: aportes.length }; },
        async all() {
          if (sql.includes("FROM valoraciones")) return { results: [] };
          return { results: [...aportes].reverse().map((f) => ({ ...f, contexto: f.contexto ?? null })) };
        },
      };
      return api;
    },
  };
  const RATE_LIMIT = {
    async get(k: string) { return kv.get(k) ?? null; },
    async put(k: string, v: string) { kv.set(k, v); },
  };
  const env = { DB, RATE_LIMIT, D1_SYNC_SECRET: secreto } as never;
  return { env, aportes, valoraciones, sentencias, kv };
}
const CORS = { "Content-Type": "application/json" };
const post = (cuerpo: unknown) =>
  new Request("https://x.test/feedback/aporte", { method: "POST", body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) });

(async () => {
  // ── Consentimiento: la regla central ──────────────────────────────────────
  await t("sin `acepto: true` no hay aporte", () => {
    for (const acepto of [undefined, false, "true", 1, null]) {
      const r = validarAporte({ ...base, acepto });
      assert.equal(r.ok, false, `acepto=${String(acepto)} debió rechazarse`);
    }
  });
  await t("sin versión del aviso no hay aporte (prueba de consentimiento)", () => {
    assert.equal(validarAporte({ ...base, avisoVersion: undefined }).ok, false);
    assert.equal(validarAporte({ ...base, avisoVersion: "ayer" }).ok, false);
  });
  await t("con consentimiento y versión: se acepta", () => {
    const r = validarAporte(base);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.aporte.avisoVersion, "2026-12-15");
  });
  await t("el handler NO escribe nada en D1 sin consentimiento", async () => {
    const { env, aportes, sentencias } = entornoFalso();
    const res = await handleAporte(post({ ...base, acepto: false }), env, CORS);
    assert.equal(res.status, 400);
    assert.equal(aportes.length, 0);
    assert.ok(!sentencias.some((s) => s.startsWith("INSERT")), "no debe haber INSERT");
  });
  await t("cuerpo que no es JSON o demasiado grande → 400 sin escribir", async () => {
    const { env, aportes } = entornoFalso();
    assert.equal((await handleAporte(post("no es json"), env, CORS)).status, 400);
    assert.equal((await handleAporte(post("x".repeat(30_000)), env, CORS)).status, 400);
    assert.equal(aportes.length, 0);
  });

  // ── Guardado correcto ─────────────────────────────────────────────────────
  await t("con consentimiento se guarda sin IP ni identificadores y se entrega un código", async () => {
    const { env, aportes } = entornoFalso();
    const res = await handleAporte(post({ ...base, comentario: "Faltó un ejemplo" }), env, CORS);
    assert.equal(res.status, 201);
    const data = (await res.json()) as { ok: boolean; codigo: string; expiraAt: number };
    assert.match(data.codigo, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.equal(aportes.length, 1);
    const fila = aportes[0];
    assert.ok(!Object.keys(fila).some((k) => /ip|usuario|nombre|correo|email|agent/i.test(k)), "sin columnas de identidad");
    assert.notEqual(fila.codigo_hash, data.codigo, "se guarda el hash, no el código");
    const dias = (data.expiraAt - Date.now()) / 86_400_000;
    assert.ok(dias > 179 && dias <= 180, `caduca en ~180 días (${dias.toFixed(2)})`);
  });
  await t("el código borra el aporte (y un código ajeno no borra nada)", async () => {
    const { env, aportes } = entornoFalso();
    const { codigo } = (await (await handleAporte(post(base), env, CORS)).json()) as { codigo: string };
    const mal = await handleBorrarAporte(new Request("https://x.test/feedback/borrar", { method: "POST", body: JSON.stringify({ codigo: generarCodigo() }) }), env, CORS);
    assert.equal(((await mal.json()) as { borrados: number }).borrados, 0);
    assert.equal(aportes.length, 1);
    // tolera minúsculas, espacios y guiones distintos
    const escrito = codigo.toLowerCase().replace(/-/g, " ");
    const bien = await handleBorrarAporte(new Request("https://x.test/feedback/borrar", { method: "POST", body: JSON.stringify({ codigo: escrito }) }), env, CORS);
    assert.equal(((await bien.json()) as { borrados: number }).borrados, 1);
    assert.equal(aportes.length, 0);
  });
  await t("código mal formado → 400", async () => {
    const { env } = entornoFalso();
    const r = await handleBorrarAporte(new Request("https://x.test/feedback/borrar", { method: "POST", body: JSON.stringify({ codigo: "123" }) }), env, CORS);
    assert.equal(r.status, 400);
  });
  await t("la valoración anónima solo suma un contador (no guarda texto)", async () => {
    const { env, valoraciones, aportes } = entornoFalso();
    const r = await handleValoracion(new Request("https://x.test/feedback", { method: "POST", body: JSON.stringify({ valor: "util", pregunta: "esto no debe guardarse" }) }), env, CORS);
    assert.equal(r.status, 200);
    assert.equal(aportes.length, 0);
    assert.equal([...valoraciones.values()].reduce((a, b) => a + b, 0), 1);
    const mala = await handleValoracion(new Request("https://x.test/feedback", { method: "POST", body: JSON.stringify({ valor: "quizá" }) }), env, CORS);
    assert.equal(mala.status, 400);
  });
  await t("tope por minuto: el exceso se rechaza", async () => {
    const { env } = entornoFalso();
    let ultimo = 200;
    for (let i = 0; i < 70; i++) {
      ultimo = (await handleValoracion(new Request("https://x.test/feedback", { method: "POST", body: JSON.stringify({ valor: "util" }) }), env, CORS)).status;
    }
    assert.equal(ultimo, 429);
  });

  // ── Administración ────────────────────────────────────────────────────────
  await t("la administración exige el token firmado", async () => {
    const { env } = entornoFalso("secreto-de-prueba");
    const sin = await handleAportesAdmin(new Request("https://x.test/aportes"), env, CORS);
    assert.equal(sin.status, 401);
    const falso = await handleAportesAdmin(new Request("https://x.test/aportes", { headers: { "X-Sync-Token": "abc" } }), env, CORS);
    assert.equal(falso.status, 401);
    const ok = await handleAportesAdmin(new Request("https://x.test/aportes", { headers: { "X-Sync-Token": await hmacHex("secreto-de-prueba", "aportes-v1") } }), env, CORS);
    assert.equal(ok.status, 200);
  });
  await t("sin secreto configurado se rechaza todo (falla cerrado)", async () => {
    const { env } = entornoFalso(undefined);
    // Aunque alguien calcule «el token que saldría con una clave vacía», no hay secreto → 401.
    for (const token of ["", "0".repeat(64), await hmacHex("cualquiera", "aportes-v1")]) {
      const r = await handleAportesAdmin(new Request("https://x.test/aportes", { headers: { "X-Sync-Token": token } }), env, CORS);
      assert.equal(r.status, 401);
    }
  });
  await t("el admin puede borrar un aporte por id", async () => {
    const { env, aportes } = entornoFalso("s");
    await handleAporte(post(base), env, CORS);
    const token = await hmacHex("s", "aportes-v1");
    const r = await handleAportesAdmin(new Request("https://x.test/aportes", { method: "POST", headers: { "X-Sync-Token": token }, body: JSON.stringify({ accion: "borrar", id: aportes[0].id }) }), env, CORS);
    assert.equal(r.status, 200);
    assert.equal(aportes.length, 0);
  });

  // ── Redacción de datos personales ─────────────────────────────────────────
  await t("tacha correos, teléfonos, DUI y tarjetas", () => {
    const r = redactarDatosPersonales(
      "Escríbeme a juana.perez@correo.com o al 7123-4567, también +503 7123 4567 y +50371234567. Mi DUI es 01234567-8 y mi tarjeta 4111 1111 1111 1111."
    );
    assert.ok(!/juana|@/.test(r), r);
    assert.ok(!/7123|4567/.test(r), r);
    assert.ok(!/01234567/.test(r), r);
    assert.ok(!/4111/.test(r), r);
    assert.match(r, /\[correo\]/);
    assert.match(r, /\[teléfono\]/);
    assert.match(r, /\[DUI\]/);
    assert.match(r, /\[tarjeta\]/);
  });
  await t("NO daña rangos de años ni cifras de texto académico", () => {
    for (const s of [
      "El período 1980-1992 fue de guerra civil, y entre 2000-2005 hubo reformas.",
      "Entre 1932 y 1979 se consolidó el régimen; en 2012 2013 cambió la política.",
      "La población era de 6 143 000 personas y el PIB de 24.5 mil millones.",
      "Véase Marx (1867), p. 123-145, y Weber (1922).",
    ]) {
      assert.equal(redactarDatosPersonales(s), s, `se alteró: ${s}`);
    }
  });

  // ── Códigos y limpieza ────────────────────────────────────────────────────
  await t("los códigos tienen 60 bits y no se repiten", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const c = generarCodigo();
      assert.ok(normalizarCodigo(c), c);
      vistos.add(c);
    }
    assert.equal(vistos.size, 2000);
  });
  await t("normalizarCodigo tolera confusiones típicas y rechaza basura", () => {
    assert.equal(normalizarCodigo("0000-0000-0000"), "000000000000");
    assert.equal(normalizarCodigo("oooo-ooo0-iiil"), "000000001111"); // O→0, I/L→1
    assert.equal(normalizarCodigo("corto"), null);
    assert.equal(normalizarCodigo(undefined), null);
    assert.equal(normalizarCodigo("ZZZZ-ZZZZ-ZZZZ-ZZZZ"), null);
  });
  await t("limpiarTexto: límites y caracteres de control", () => {
    assert.equal(limpiarTexto("a\u0000b\u0007c", 50), "abc");
    assert.equal(limpiarTexto("x".repeat(5000), MAX_PREGUNTA).length, MAX_PREGUNTA);
    assert.equal(limpiarTexto("y".repeat(900), MAX_COMENTARIO).length, MAX_COMENTARIO);
    assert.equal(limpiarTexto(42, 10), "");
    assert.equal(limpiarTexto("línea1\r\nlínea2", 50), "línea1\nlínea2");
  });
  await t("esValor y contexto inválido → general", () => {
    assert.equal(esValor("util"), true);
    assert.equal(esValor("otro"), false);
    const r = validarAporte({ ...base, contexto: "<script>" });
    assert.ok(r.ok && r.aporte.contexto === "general");
  });
  await t("la redacción se aplica a pregunta, respuesta y comentario", () => {
    const r = validarAporte({ ...base, pregunta: "Mi correo es a@b.com, ¿qué es anomia?", comentario: "llámame al 7123-4567" });
    assert.ok(r.ok);
    if (r.ok) {
      assert.ok(!r.aporte.pregunta.includes("@"));
      assert.ok(!r.aporte.comentario!.includes("7123"));
    }
  });

  console.log(`\n${n} pruebas OK`);
})().catch((e) => {
  console.error("✘ FALLÓ:", e);
  process.exit(1);
});
