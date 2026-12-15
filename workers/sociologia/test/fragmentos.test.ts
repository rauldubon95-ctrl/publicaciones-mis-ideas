// Pruebas de la fragmentación. Ejecutar:  npx tsx workers/sociologia/test/fragmentos.test.ts
import assert from "node:assert/strict";
import { fragmentar, normalizarTexto, MAXIMO, OBJETIVO, SOLAPE } from "../src/fragmentos";

let n = 0;
const t = (nombre: string, fn: () => void) => { fn(); n++; console.log("  ✔", nombre); };

const frase = (i: number) =>
  `La categoría ${i} articula la crítica de la ideología con la reproducción material de las clases sociales en la periferia, y exige leer el texto con cuidado.`;
const parrafo = (i: number, k = 6) => Array.from({ length: k }, (_, j) => frase(i * 10 + j)).join(" ");

t("texto vacío → sin fragmentos", () => {
  assert.deepEqual(fragmentar(""), []);
  assert.deepEqual(fragmentar("   \n\n  "), []);
});

t("texto corto → un solo fragmento", () => {
  const r = fragmentar("Una idea breve. Otra idea breve.");
  assert.equal(r.length, 1);
  assert.equal(r[0].orden, 0);
});

t("con párrafos: ningún fragmento supera el máximo", () => {
  const texto = Array.from({ length: 80 }, (_, i) => parrafo(i)).join("\n\n");
  const r = fragmentar(texto);
  assert.ok(r.length > 20, `esperaba muchos fragmentos, hubo ${r.length}`);
  for (const f of r) assert.ok(f.texto.length <= MAXIMO, `fragmento de ${f.texto.length} caracteres`);
  assert.deepEqual(r.map((f) => f.orden), r.map((_, i) => i), "órdenes correlativos desde 0");
});

t("texto SIN saltos de línea (como el que hoy está en D1) también se parte", () => {
  const texto = Array.from({ length: 200 }, (_, i) => frase(i)).join(" ");
  assert.ok(!texto.includes("\n"));
  const r = fragmentar(texto);
  assert.ok(r.length > 15, `hubo ${r.length}`);
  for (const f of r) assert.ok(f.texto.length <= MAXIMO);
  // los fragmentos medianos rondan el objetivo
  const medio = r.reduce((a, f) => a + f.texto.length, 0) / r.length;
  assert.ok(medio > OBJETIVO * 0.6 && medio < MAXIMO, `largo medio ${Math.round(medio)}`);
});

t("no se pierde texto: cada oración original aparece en algún fragmento", () => {
  const frases = Array.from({ length: 300 }, (_, i) => frase(i));
  const texto = frases.join(" ");
  const fr = fragmentar(texto).map((f) => f.texto).join("\n");
  for (const f of frases) assert.ok(fr.includes(f), "oración perdida: " + f.slice(0, 40));
});

t("solape: el inicio de un fragmento repite la última oración corta del anterior", () => {
  const texto = Array.from({ length: 200 }, (_, i) => frase(i)).join(" ");
  const r = fragmentar(texto);
  let con = 0;
  for (let i = 1; i < r.length; i++) {
    const oraciones = r[i - 1].texto.split(/(?<=[.!?…])\s+/);
    const ult = oraciones[oraciones.length - 1].trim();
    if (ult.length <= SOLAPE && r[i].texto.startsWith(ult)) con++;
  }
  assert.ok(con >= (r.length - 1) * 0.8, `solape en ${con}/${r.length - 1}`);
});

t("una «oración» interminable sin puntuación se corta en un espacio", () => {
  const texto = Array.from({ length: 900 }, (_, i) => "palabra" + (i % 7)).join(" ");
  const r = fragmentar(texto);
  assert.ok(r.length >= 3);
  for (const f of r) {
    assert.ok(f.texto.length <= MAXIMO);
    assert.ok(!/\bpalabr$/.test(f.texto), "no corta palabras a la mitad");
  }
});

t("normalizarTexto conserva párrafos y quita la sintaxis de Markdown/HTML", () => {
  const md = "# Título\n\nPrimer **párrafo** con [un enlace](http://x.org) y *énfasis*.\n\n![img](a.png)\n\n- punto uno\n- punto dos\n\n<p>Texto <b>HTML</b>&nbsp;aquí</p>";
  const r = normalizarTexto(md);
  assert.ok(r.includes("Título"));
  assert.ok(r.includes("Primer párrafo con un enlace y énfasis."));
  assert.ok(!r.includes("**") && !r.includes("](") && !r.includes("!["));
  assert.ok(r.includes("• punto uno"));
  assert.ok(r.includes("Texto HTML aquí"));
  assert.ok(r.includes("\n\n"), "conserva separación de párrafos");
  assert.ok(!r.includes("<p>"));
});

t("normalizarTexto no destruye texto con guiones bajos ni asteriscos sueltos", () => {
  const r = normalizarTexto("variable_a y variable_b valen 2 * 3 = 6 y a*b*c");
  assert.ok(r.includes("variable_a") && r.includes("variable_b"));
  assert.ok(r.includes("2 * 3 = 6"));
});

console.log(`\n${n} pruebas OK`);
