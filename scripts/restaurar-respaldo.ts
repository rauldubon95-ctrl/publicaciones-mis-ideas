// Restaura el ZIP «Textos y datos» en una base NUEVA y VACÍA. Instrucciones: docs/operacion/respaldo.md
//
//   DATABASE_URL="postgresql://…" npx tsx scripts/restaurar-respaldo.ts respaldo-rauldubon-datos-AAAA-MM-DD.zip
//
// No borra ni reemplaza nada: si la base ya tiene filas, se detiene. Todo entra en una sola operación:
// si algo falla, la base queda como estaba.

import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { Prisma, PrismaClient } from "@prisma/client";

const TAMANO_LOTE = 500;

type Fila = Record<string, unknown>;
interface Delegado {
  count(): Promise<number>;
  createMany(a: { data: Fila[] }): Promise<{ count: number }>;
}

/** Tablas en un orden en que cada una llega después de las que necesita. */
export function ordenDeCarga(): Prisma.DMMF.Model[] {
  const pendientes = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]));
  const orden: Prisma.DMMF.Model[] = [];
  while (pendientes.size > 0) {
    const listas = [...pendientes.values()].filter((m) =>
      m.fields.every((f) => !f.relationFromFields?.length || f.type === m.name || !pendientes.has(f.type)),
    );
    if (listas.length === 0) throw new Error(`Relación circular entre: ${[...pendientes.keys()].join(", ")}`);
    for (const m of listas) {
      orden.push(m);
      pendientes.delete(m.name);
    }
  }
  return orden;
}

export async function restaurar(prisma: PrismaClient, zipBytes: Buffer): Promise<Record<string, number>> {
  const zip = await JSZip.loadAsync(zipBytes);
  const indice = zip.file("indice.json");
  if (!indice) throw new Error("Este ZIP no es un respaldo de «Textos y datos».");
  const { formato, filas: esperadas } = JSON.parse(await indice.async("string")) as {
    formato: number;
    filas: Record<string, number>;
  };
  if (formato !== 1) throw new Error(`Formato de respaldo desconocido: ${formato}`);

  const modelos = ordenDeCarga();
  const tablas = new Map<string, Fila[]>();
  for (const nombre of Object.keys(esperadas)) {
    if (!modelos.some((m) => m.name === nombre)) throw new Error(`El esquema actual no tiene la tabla ${nombre}.`);
    const filas = JSON.parse((await zip.file(`tablas/${nombre}.json`)?.async("string")) ?? "null") as Fila[] | null;
    if (filas?.length !== esperadas[nombre]) throw new Error(`La tabla ${nombre} está incompleta en el respaldo.`);
    tablas.set(nombre, filas);
  }

  return prisma.$transaction(
    async (tx) => {
      const delegado = (m: Prisma.DMMF.Model) =>
        (tx as unknown as Record<string, Delegado>)[m.name[0].toLowerCase() + m.name.slice(1)];
      for (const m of modelos) {
        if ((await delegado(m).count()) > 0) throw new Error(`La base no está vacía (${m.name}). No se restauró nada.`);
      }
      const cargadas: Record<string, number> = {};
      for (const m of modelos) {
        const filas = tablas.get(m.name) ?? [];
        // Una respuesta debe entrar después del comentario al que responde.
        if (m.fields.some((f) => f.type === m.name)) {
          filas.sort((a, b) => String(a.creadoAt).localeCompare(String(b.creadoAt)));
        }
        for (let i = 0; i < filas.length; i += TAMANO_LOTE) {
          await delegado(m).createMany({ data: filas.slice(i, i + TAMANO_LOTE) });
        }
        cargadas[m.name] = filas.length;
      }
      return cargadas;
    },
    { timeout: 120_000 },
  );
}

async function main() {
  const [ruta] = process.argv.slice(2);
  if (!ruta) throw new Error("Falta la ruta del ZIP.");
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL (la base nueva y vacía).");
  const prisma = new PrismaClient();
  try {
    console.table(await restaurar(prisma, await readFile(ruta)));
    console.log("Listo.");
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("restaurar-respaldo.ts")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
