// Pruebas del extractor de respuestas de Workers AI.  Ejecutar:  npx tsx workers/sociologia/test/extraer-respuesta.test.ts
import assert from "node:assert/strict";
import { extraerRespuestaIA } from "../src/config";

let n = 0;
const t = (nombre: string, fn: () => void) => { fn(); n++; console.log("  ✔", nombre); };

t("modelos instruct clásicos: { response }", () => assert.equal(extraerRespuestaIA({ response: " Hola " }), "Hola"));
t("anidado: { response: { response } }", () => assert.equal(extraerRespuestaIA({ response: { response: "X" } }), "X"));
t("envuelto: { result: { response } }", () => assert.equal(extraerRespuestaIA({ result: { response: "Y" } }), "Y"));
t("formato OpenAI: choices[0].message.content", () =>
  assert.equal(extraerRespuestaIA({ choices: [{ message: { role: "assistant", content: "Respuesta" } }] }), "Respuesta"));
t("formato OpenAI envuelto en result", () =>
  assert.equal(extraerRespuestaIA({ result: { choices: [{ message: { content: "Z" } }] } }), "Z"));
t("formato OpenAI antiguo: choices[0].text", () => assert.equal(extraerRespuestaIA({ choices: [{ text: "T" }] }), "T"));
t("output_text", () => assert.equal(extraerRespuestaIA({ output_text: "O" }), "O"));
t("descarta el bloque <think> de modelos de razonamiento", () =>
  assert.equal(extraerRespuestaIA({ choices: [{ message: { content: "<think>pienso…</think>Final" } }] }), "Final"));
t("entradas inválidas → cadena vacía (nunca lanza)", () => {
  for (const x of [null, undefined, 5, "x", {}, { choices: [] }, { choices: [null] }]) assert.equal(extraerRespuestaIA(x), "");
});

console.log(`\n${n} pruebas OK`);
