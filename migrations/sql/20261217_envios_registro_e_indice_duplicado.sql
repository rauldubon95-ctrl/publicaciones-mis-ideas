-- Registro de envíos más útil + un índice duplicado (sesión 47, 2026-12-17)
--
-- 1) EmailEnvio: guarda cuántos correos FALLARON y de dónde salió el envío
--    ("automatico" al publicar, "manual" desde el botón del editor). Antes la
--    tabla solo guardaba los enviados y ninguna pantalla la leía.
-- 2) RateLimitDb: la columna "clave" ya es UNIQUE (RateLimitDb_clave_key); el
--    índice normal RateLimitDb_clave_idx es redundante y solo cuesta escrituras.
--
-- ES ADITIVA E IDEMPOTENTE: dos columnas nuevas con valor por defecto y un
-- DROP INDEX IF EXISTS. No borra ni modifica datos. Se aplica ANTES de
-- desplegar el código que escribe "totalFallidos" / "origen" (CLAUDE.md, regla 3);
-- el código anterior simplemente ignora las columnas nuevas.
--
-- Reversión (si hiciera falta):
--   ALTER TABLE "EmailEnvio" DROP COLUMN IF EXISTS "totalFallidos", DROP COLUMN IF EXISTS "origen";
--   CREATE INDEX IF NOT EXISTS "RateLimitDb_clave_idx" ON "RateLimitDb"("clave");

ALTER TABLE "EmailEnvio"
  ADD COLUMN IF NOT EXISTS "totalFallidos" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "origen"        TEXT    NOT NULL DEFAULT 'manual';

DROP INDEX IF EXISTS "RateLimitDb_clave_idx";
