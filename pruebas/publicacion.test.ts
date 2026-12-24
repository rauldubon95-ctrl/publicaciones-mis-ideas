// Prueba la regla que decide si Vercel publica (scripts/omitir-publicacion.sh). Un error aquí dejaría
// cambios sin publicar y sin ningún aviso. Usa un repositorio temporal: no necesita base ni compilar.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";

const GUION = path.resolve("scripts/omitir-publicacion.sh");
const PUBLICA = 1;
const OMITE = 0;
const carpetas: string[] = [];
let repo: string;

const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();

function guardar(...archivos: string[]): string {
  for (const archivo of archivos) {
    mkdirSync(path.dirname(path.join(repo, archivo)), { recursive: true });
    writeFileSync(path.join(repo, archivo), `${archivo} ${Math.random()}`);
  }
  git("add", "-A");
  git("commit", "-qm", "cambio");
  return git("rev-parse", "HEAD");
}

function decidir(anterior: string | undefined, cwd = repo): number | null {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.VERCEL_GIT_PREVIOUS_SHA;
  if (anterior !== undefined) env.VERCEL_GIT_PREVIOUS_SHA = anterior;
  return spawnSync("bash", [GUION], { cwd, env }).status;
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "publicacion-"));
  carpetas.push(repo);
  git("init", "-q");
  git("config", "user.name", "prueba");
  git("config", "user.email", "prueba@example.com");
  git("config", "commit.gpgsign", "false");
});
after(() => carpetas.forEach((c) => rmSync(c, { recursive: true, force: true })));

test("vercel.json usa el guion", () => {
  assert.equal(JSON.parse(readFileSync("vercel.json", "utf8")).ignoreCommand, "bash scripts/omitir-publicacion.sh");
});

test("no publica si solo cambió la documentación", () => {
  const anterior = guardar("app/page.tsx", "README.md");
  guardar("CLAUDE.md", "docs/decisiones.md", "docs/operacion/revision.md", "workers/sociologia/README.md");
  assert.equal(decidir(anterior), OMITE);
});

test("publica cualquier cambio fuera de la documentación", () => {
  for (const archivo of ["app/page.tsx", "package-lock.json", "vercel.json", "public/leeme.md", "lib/textos/aviso.md", "workers/sociologia/src/config.ts"]) {
    const anterior = guardar("README.md");
    guardar("README.md", archivo);
    assert.equal(decidir(anterior), PUBLICA, archivo);
  }
});

test("publica el código que llegó antes que un documento", () => {
  const anterior = guardar("app/page.tsx");
  guardar("app/page.tsx");
  guardar("docs/decisiones.md");
  assert.equal(decidir(anterior), PUBLICA);
});

test("publica si se borra código o un documento pasa a ser parte del sitio", () => {
  const conCodigo = guardar("app/page.tsx", "docs/guia.md");
  rmSync(path.join(repo, "app/page.tsx"));
  const sinCodigo = guardar("README.md");
  assert.equal(decidir(conCodigo), PUBLICA);
  mkdirSync(path.join(repo, "app"), { recursive: true });
  renameSync(path.join(repo, "docs/guia.md"), path.join(repo, "app/guia.md"));
  guardar("README.md");
  assert.equal(decidir(sinCodigo), PUBLICA);
});

test("publica al repetir la misma versión a mano", () => {
  assert.equal(decidir(guardar("README.md")), PUBLICA);
});

test("ante la duda, publica", () => {
  const anterior = guardar("app/page.tsx");
  guardar("README.md");
  assert.equal(decidir(undefined), PUBLICA, "sin última publicación");
  assert.equal(decidir(""), PUBLICA, "última publicación vacía");
  assert.equal(decidir("0".repeat(40)), PUBLICA, "commit desconocido");

  const corto = mkdtempSync(path.join(tmpdir(), "publicacion-corta-"));
  carpetas.push(corto);
  execFileSync("git", ["clone", "-q", "--depth=1", `file://${repo}`, corto]);
  assert.equal(decidir(anterior, corto), PUBLICA, "historial incompleto");
  assert.equal(decidir(anterior), OMITE, "el mismo caso con el historial completo");
});
