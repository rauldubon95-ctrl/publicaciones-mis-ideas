-- Infografías dentro de Cómics (sesión 51, 2026-12-23)
--
-- "Comic" guarda también las infografías ("tipo" = 'infografia'), con su tema, su número de serie, el texto
-- que acompaña a la imagen, la descripción para lectores de pantalla y la fecha en que se hacen visibles.
-- "publicarAt" NULL = visible en cuanto se publica (así siguen los cómics que ya existen).
--
-- ES ADITIVA E IDEMPOTENTE: solo añade columnas; la única con valor por defecto es una constante, que
-- PostgreSQL no reescribe. Se aplica ANTES de desplegar el código que la usa (CLAUDE.md, regla 3); el
-- código anterior la ignora.
--
-- Reversión (si hiciera falta; borra los textos de las infografías):
--   ALTER TABLE "Comic" DROP COLUMN IF EXISTS "tipo", DROP COLUMN IF EXISTS "tema", DROP COLUMN IF EXISTS "numero",
--     DROP COLUMN IF EXISTS "publicarAt", DROP COLUMN IF EXISTS "contenido", DROP COLUMN IF EXISTS "textoAlternativo";

ALTER TABLE "Comic"
  ADD COLUMN IF NOT EXISTS "tipo" TEXT NOT NULL DEFAULT 'comic',
  ADD COLUMN IF NOT EXISTS "tema" TEXT,
  ADD COLUMN IF NOT EXISTS "numero" INTEGER,
  ADD COLUMN IF NOT EXISTS "publicarAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "contenido" TEXT,
  ADD COLUMN IF NOT EXISTS "textoAlternativo" TEXT;
