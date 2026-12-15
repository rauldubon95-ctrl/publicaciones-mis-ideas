-- Series editables (sesión 46, 2026-12-15)
--
-- Mueve las series de lib/series.ts (código fijo) a la base de datos para poder
-- crearlas, ordenarlas y asignar artículos desde /admin/series y desde el editor.
--
-- ES ADITIVA E IDEMPOTENTE: solo crea una tabla nueva y 4 columnas nulas. El
-- código anterior las ignora, así que se puede aplicar ANTES de desplegar sin
-- romper nada, y se puede volver a ejecutar sin efecto. No borra ni modifica
-- datos existentes salvo rellenar las columnas nuevas de los capítulos de las 6
-- series actuales (y solo si todavía no tienen serie asignada).
--
-- Reversión (si hiciera falta): ver el final de este archivo.

CREATE TABLE IF NOT EXISTS "Serie" (
  "id"            TEXT NOT NULL,
  "slug"          TEXT NOT NULL,
  "titulo"        TEXT NOT NULL,
  "descripcion"   TEXT NOT NULL DEFAULT '',
  "unidad"        TEXT NOT NULL DEFAULT 'Artículo',
  "visible"       BOOLEAN NOT NULL DEFAULT true,
  "orden"         INTEGER NOT NULL DEFAULT 0,
  "creadoAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Serie_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Serie_slug_key" ON "Serie"("slug");

ALTER TABLE "Publicacion"
  ADD COLUMN IF NOT EXISTS "serieId"       TEXT,
  ADD COLUMN IF NOT EXISTS "serieOrden"    INTEGER,
  ADD COLUMN IF NOT EXISTS "serieEtiqueta" TEXT,
  ADD COLUMN IF NOT EXISTS "serieSeccion"  TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Publicacion_serieId_fkey') THEN
    ALTER TABLE "Publicacion"
      ADD CONSTRAINT "Publicacion_serieId_fkey"
      FOREIGN KEY ("serieId") REFERENCES "Serie"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Publicacion_serieId_serieOrden_idx" ON "Publicacion"("serieId", "serieOrden");

-- Igual que el resto de tablas: RLS activo y sin políticas (solo el servidor,
-- con el rol dueño, accede; la clave pública anónima no ve nada).
ALTER TABLE "Serie" ENABLE ROW LEVEL SECURITY;

-- ── Datos: las 6 series que existían en lib/series.ts ─────────────────────
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_la-ideologia-en-disputa', 'la-ideologia-en-disputa', 'La ideología en disputa', 'Libro publicado por capítulos: la historia del concepto de ideología y de las tradiciones que lo disputaron, de Marx al análisis crítico del discurso.', 'Capítulo', 0)
  ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_clases-y-sujeto-politico', 'clases-y-sujeto-politico', 'Clases y sujeto político en América Latina (2008–2026)', 'Investigación en dos partes: por qué las clases son hoy más nítidas en la cúspide y por qué eso no se traduce en sujetos políticos.', 'Parte', 1)
  ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_sujeto-historico-y-pensamiento-critico', 'sujeto-historico-y-pensamiento-critico', 'Sujeto histórico y pensamiento crítico', 'Seis artículos sobre cómo el pensamiento crítico latinoamericano reformuló la pregunta por el sujeto de la transformación social.', 'Artículo', 2)
  ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_teologia-politica-critica', 'teologia-politica-critica', 'Teología política crítica', 'Serie en cuatro partes sobre religión, poder y autoritarismo en América Latina. La Parte III aún no está publicada en este sitio.', 'Parte', 3)
  ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_trilogia-metodologica', 'trilogia-metodologica', 'Trilogía metodológica', 'Tres artículos sobre rigor, innovación y ética en la investigación social aplicada.', 'Artículo', 4)
  ON CONFLICT ("slug") DO NOTHING;
INSERT INTO "Serie" ("id", "slug", "titulo", "descripcion", "unidad", "orden") VALUES ('seed_ciudad-y-desigualdad-en-san-salvador', 'ciudad-y-desigualdad-en-san-salvador', 'Ciudad y desigualdad en San Salvador', 'Tres artículos sobre el Centro Histórico, el comercio informal y el derecho a la vivienda.', 'Artículo', 5)
  ON CONFLICT ("slug") DO NOTHING;

-- Capítulos → serie. Solo toca artículos que existen (por slug) y que todavía no
-- tienen serie, de modo que NUNCA pisa una decisión tomada después desde el admin.
UPDATE "Publicacion" p
SET "serieId" = s."id",
    "serieOrden" = v.orden,
    "serieEtiqueta" = v.etiqueta,
    "serieSeccion" = v.seccion
FROM (VALUES
  ('la-ideologia-en-disputa', 'genealogia-de-un-concepto-en-disputa-capitulo-1', 0, NULL, 'Parte I · El problema y el punto de observación'),
  ('la-ideologia-en-disputa', 'el-observador-observado-vigilancia-epistemologica-y-reflexividad-cap-2', 1, NULL, 'Parte I · El problema y el punto de observación'),
  ('la-ideologia-en-disputa', 'la-ideologia-en-disputa-cap-3', 2, NULL, 'Parte II · Máscara: la tradición crítica'),
  ('la-ideologia-en-disputa', 'la-ideologia-en-disputa-cap-4-lukacs-y-gramsci-cosificacion-y-hegemonia', 3, NULL, 'Parte II · Máscara: la tradición crítica'),
  ('la-ideologia-en-disputa', 'la-ideologia-en-disputa-la-escuela-de-frankfurt-industria-cultural-y-razon-instrumental', 4, NULL, 'Parte II · Máscara: la tradición crítica'),
  ('la-ideologia-en-disputa', 'la-ideologia-en-disputa-cap-6-althusser-aparatos-ideologicos-e-interpelacion-del-sujeto', 5, NULL, 'Parte II · Máscara: la tradición crítica'),
  ('la-ideologia-en-disputa', 'la-ideologia-en-disputa-mannheim-sociologia-del-conocimiento-y-reflexividad-cap-7', 6, NULL, 'Parte III · Desplazamientos: del saber al discurso'),
  ('la-ideologia-en-disputa', 'foucault-del-poder-saber-al-abandono-del-concepto-de-ideologia-cap-8', 7, NULL, 'Parte III · Desplazamientos: del saber al discurso'),
  ('la-ideologia-en-disputa', 'laclau-mouffe-y-zizek-hegemonia-discursiva-y-el-retorno-psicoanalitico-de-la-ideologia-cap-9', 8, NULL, 'Parte III · Desplazamientos: del saber al discurso'),
  ('la-ideologia-en-disputa', 'thompson-fairclough-y-van-dijk-hermeneutica-profunda-y-analisis-critico-del-discurso-cap-10', 9, NULL, 'Parte III · Desplazamientos: del saber al discurso'),
  ('clases-y-sujeto-politico', 'dubon-clases-mas-nitidas-democracias-mas-fragiles', 0, NULL, NULL),
  ('clases-y-sujeto-politico', 'dubon-parte2-clases-nitidas-sujetos-opacos', 1, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'la-crisis-del-sujeto-historico-clasico-laclau-gorz-y-hardt-negri-ante-el-agotamiento-del-proletariado-fordista', 0, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'articulo-02-anclaje-material-wood', 1, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'articulo-03-mutaciones-pensamiento-critico', 2, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'articulo-04-colonialidad-poder-quijano', 3, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'epistemicidio-ecologias-de-saberes-y-la-dimension-epistemica-del-sujeto-historico', 4, NULL, NULL),
  ('sujeto-historico-y-pensamiento-critico', 'articulo-06-desposesion-centroamerica', 5, NULL, NULL),
  ('teologia-politica-critica', 'el-dios-sustantivo', 0, 'Parte I', NULL),
  ('teologia-politica-critica', 'el-cesar-dios', 1, 'Parte II', NULL),
  ('teologia-politica-critica', 'el-pueblo-creyente-como-sujeto-recepcion-activa-resistencia-cotidiana-y-agencia-popular-en-el-dispositivo-teologico-politico-latinoamericano', 2, 'Parte IV', NULL),
  ('trilogia-metodologica', 'el-rigor-como-postura-epistemica', 0, NULL, NULL),
  ('trilogia-metodologica', 'innovar-sin-improvisar', 1, NULL, NULL),
  ('trilogia-metodologica', 'la-etica-no-va-al-final', 2, NULL, NULL),
  ('ciudad-y-desigualdad-en-san-salvador', 'reorganizacion-espacial-de-la-desigualdad-gentrificacion-acumulacion-por-desposesion-y-periferizacion-urbana-en-el-area-metropolitana-de-san-salvador', 0, NULL, NULL),
  ('ciudad-y-desigualdad-en-san-salvador', 'economia-moral-genero-y-derechos-del-comercio-informal-en-el-centro-historico-de-san-salvador', 1, NULL, NULL),
  ('ciudad-y-desigualdad-en-san-salvador', 'derecho-a-la-vivienda-en-el-salvador', 2, NULL, NULL)
) AS v(serie_slug, pub_slug, orden, etiqueta, seccion)
JOIN "Serie" s ON s."slug" = v.serie_slug
WHERE p."slug" = v.pub_slug
  AND p."serieId" IS NULL;

-- ── Reversión ─────────────────────────────────────────────────────────────
-- (Las series se vuelven a leer de lib/series.ts solo en versiones anteriores
--  del código; esto solo deshace la estructura.)
--   ALTER TABLE "Publicacion" DROP CONSTRAINT IF EXISTS "Publicacion_serieId_fkey";
--   DROP INDEX IF EXISTS "Publicacion_serieId_serieOrden_idx";
--   ALTER TABLE "Publicacion" DROP COLUMN IF EXISTS "serieId", DROP COLUMN IF EXISTS "serieOrden",
--     DROP COLUMN IF EXISTS "serieEtiqueta", DROP COLUMN IF EXISTS "serieSeccion";
--   DROP TABLE IF EXISTS "Serie";
