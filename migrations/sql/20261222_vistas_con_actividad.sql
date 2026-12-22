-- Visitas con señales de una persona (sesión 50, 2026-12-22)
--
-- "VistaPublicacion"."conActividad": true = la página estuvo a la vista al menos 10 s y hubo ratón, dedo o
-- teclado; false = solo se abrió; NULL = visita anterior a esta medición (no se puede saber).
-- Permite separar en /admin/metricas las lecturas de las aperturas automáticas sin borrar ninguna visita.
--
-- ES ADITIVA E IDEMPOTENTE: una columna nueva que admite NULL y sin valor por defecto; no reescribe la
-- tabla ni cambia datos. Se aplica ANTES de desplegar el código que la usa (CLAUDE.md, regla 3); el código
-- anterior la ignora.
--
-- Reversión (si hiciera falta):
--   ALTER TABLE "VistaPublicacion" DROP COLUMN IF EXISTS "conActividad";

ALTER TABLE "VistaPublicacion"
  ADD COLUMN IF NOT EXISTS "conActividad" BOOLEAN;
