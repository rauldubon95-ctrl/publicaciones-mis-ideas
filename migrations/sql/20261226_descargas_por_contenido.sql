-- Qué se descarga y desde dónde (decisión 45 de docs/decisiones.md)
--
-- 1) "desdeEnlace" en "DescargaPdf" y "DescargaLibro": true = alguien pulsó un enlace o botón de este sitio;
--    false = se pidió el archivo directamente (un programa, o un enlace directo compartido);
--    NULL = descarga anterior a esta medición (no se puede saber).
-- 2) "DescargaRecurso" y "DescargaTablero": las descargas de recursos y de Excel no se registraban.
--
-- ES ADITIVA E IDEMPOTENTE: dos columnas que admiten NULL y dos tablas nuevas; no cambia datos. Se aplica
-- ANTES de desplegar el código que las usa (CLAUDE.md, regla 3); el código anterior las ignora.
-- Las tablas nuevas quedan con RLS y sin políticas, como el resto: solo las usa el servidor (decisión 11).
--
-- Reversión (si hiciera falta):
--   DROP TABLE IF EXISTS "DescargaRecurso", "DescargaTablero";
--   ALTER TABLE "DescargaPdf" DROP COLUMN IF EXISTS "desdeEnlace";
--   ALTER TABLE "DescargaLibro" DROP COLUMN IF EXISTS "desdeEnlace";

ALTER TABLE "DescargaPdf"   ADD COLUMN IF NOT EXISTS "desdeEnlace" BOOLEAN;
ALTER TABLE "DescargaLibro" ADD COLUMN IF NOT EXISTS "desdeEnlace" BOOLEAN;

CREATE TABLE IF NOT EXISTS "DescargaRecurso" (
  "id"          TEXT NOT NULL,
  "recursoId"   TEXT NOT NULL,
  "pais"        TEXT,
  "desdeEnlace" BOOLEAN NOT NULL,
  "creadoAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DescargaRecurso_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DescargaRecurso_recursoId_fkey" FOREIGN KEY ("recursoId")
    REFERENCES "RecursoHtml"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "DescargaRecurso_recursoId_idx" ON "DescargaRecurso"("recursoId");
CREATE INDEX IF NOT EXISTS "DescargaRecurso_creadoAt_idx"  ON "DescargaRecurso"("creadoAt");
ALTER TABLE "DescargaRecurso" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "DescargaTablero" (
  "id"          TEXT NOT NULL,
  "tableroId"   TEXT NOT NULL,
  "pais"        TEXT,
  "desdeEnlace" BOOLEAN NOT NULL,
  "creadoAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DescargaTablero_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DescargaTablero_tableroId_fkey" FOREIGN KEY ("tableroId")
    REFERENCES "Tablero"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "DescargaTablero_tableroId_idx" ON "DescargaTablero"("tableroId");
CREATE INDEX IF NOT EXISTS "DescargaTablero_creadoAt_idx"  ON "DescargaTablero"("creadoAt");
ALTER TABLE "DescargaTablero" ENABLE ROW LEVEL SECURITY;
