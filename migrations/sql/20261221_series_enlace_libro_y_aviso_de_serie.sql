-- Enlace del libro en cada serie + aviso de serie completa (sesión 48, 2026-12-21)
--
-- 1) "Serie"."amazonUrl": enlace directo a la ficha del libro completo en Amazon
--    (opcional). La serie es la versión por capítulos del libro; desde ella se
--    invita a comprarlo. Se valida en lib/enlaceLibro.ts antes de guardarse.
-- 2) "EmailEnvio"."serieId": cuando se avisa a los suscriptores de una SERIE nueva
--    (un solo correo para toda la serie, no uno por capítulo) se reserva una fila
--    con este id para no avisar dos veces. Sin clave foránea a propósito: es solo
--    un registro de envíos y debe sobrevivir si la serie se borra.
--
-- ES ADITIVA E IDEMPOTENTE: dos columnas nulas y un índice. No borra ni modifica
-- datos. Se aplica ANTES de desplegar el código que las lee (CLAUDE.md, regla 3);
-- el código anterior simplemente las ignora.
--
-- Reversión (si hiciera falta):
--   DROP INDEX IF EXISTS "EmailEnvio_serieId_idx";
--   ALTER TABLE "EmailEnvio" DROP COLUMN IF EXISTS "serieId";
--   ALTER TABLE "Serie" DROP COLUMN IF EXISTS "amazonUrl";

ALTER TABLE "Serie"      ADD COLUMN IF NOT EXISTS "amazonUrl" TEXT;
ALTER TABLE "EmailEnvio" ADD COLUMN IF NOT EXISTS "serieId"   TEXT;

CREATE INDEX IF NOT EXISTS "EmailEnvio_serieId_idx" ON "EmailEnvio"("serieId");
