#!/usr/bin/env bash
# Vercel lo ejecuta antes de compilar (`ignoreCommand` en vercel.json) para no guardar otra copia del
# sitio cuando solo cambió la documentación. Salida 0 = no publicar; 1 = publicar.
#
# Compara con la última publicación CORRECTA, no con el commit anterior: así no se salta código que
# llegó junto con un documento o cuya publicación falló. Ante cualquier duda, publica.

publicar() { echo "Se publica: $1"; exit 1; }

anterior="${VERCEL_GIT_PREVIOUS_SHA:-}"
[ -n "$anterior" ] || publicar "no se sabe cuál fue la última publicación correcta."

actual="$(git rev-parse HEAD)" || publicar "no se pudo leer el commit."
# Repetir la misma versión es volver a publicar a mano (por ejemplo, tras cambiar una variable de entorno).
[ "$actual" != "$anterior" ] || publicar "es la misma versión, pedida a mano."

# Vercel descarga pocos commits: la última publicación puede no estar entre ellos.
git cat-file -e "$anterior^{commit}" 2>/dev/null || publicar "la última publicación no está en el historial descargado."

# Documentación: docs/, los .md de la raíz y los .md del Worker. Lo demás se publica.
git diff --quiet "$anterior" "$actual" -- . ':(exclude)docs' ':(exclude,glob)*.md' ':(exclude,glob)workers/**/*.md' \
  || publicar "hay cambios fuera de la documentación."

echo "No se publica: solo cambió la documentación."
exit 0
