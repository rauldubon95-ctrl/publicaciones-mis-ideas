-- Acceso a las tablas solo desde el servidor (decisión 11 de docs/decisiones.md).
-- El sitio lee y escribe con Prisma, como dueño de las tablas, y no usa la API de datos de Supabase:
-- los roles públicos (anon, authenticated) no necesitan permisos ni políticas en el esquema public.
-- Idempotente. No cambia datos.
DROP POLICY IF EXISTS "lectura_publica_categoria" ON public."Categoria";
DROP POLICY IF EXISTS "lectura_publica_comentario" ON public."Comentario";
DROP POLICY IF EXISTS "lectura_publica_comic" ON public."Comic";
DROP POLICY IF EXISTS "pub_descarga" ON public."DescargaLibro";
DROP POLICY IF EXISTS "lectura_publica_etiqueta" ON public."Etiqueta";
DROP POLICY IF EXISTS "pub_libro" ON public."Libro";
DROP POLICY IF EXISTS "lectura_publica_pagina_comic" ON public."PaginaComic";
DROP POLICY IF EXISTS "lectura_publica_publicacion" ON public."Publicacion";
DROP POLICY IF EXISTS "lectura_publica_publicacion_etiqueta" ON public."PublicacionEtiqueta";
DROP POLICY IF EXISTS "lectura_publica_reaccion" ON public."Reaccion";
DROP POLICY IF EXISTS "lectura_publica_servicio" ON public."Servicio";
DROP POLICY IF EXISTS "lectura_publica_tablero" ON public."Tablero";
DROP POLICY IF EXISTS "lectura_publica_vista_comic" ON public."VistaComic";
DROP POLICY IF EXISTS "lectura_publica_vista_publicacion" ON public."VistaPublicacion";
DROP POLICY IF EXISTS "lectura_publica_vista_recurso" ON public."VistaRecurso";

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
