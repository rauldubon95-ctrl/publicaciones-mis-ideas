# Despliegue del Worker `sociologia`

El Worker de IA vive en `workers/sociologia/`. Arquitectura y rol dentro del sistema:
[`../../docs/arquitectura.md`](../../docs/arquitectura.md).

## Despliegue normal

Cloudflare está conectado al repositorio y **despliega solo** cuando llega a `main` un
cambio dentro de `workers/sociologia/**`. Por eso ese cambio se revisa y aprueba a mano
antes de integrarse (ver [`../../AGENTS.md`](../../AGENTS.md)).

Antes de proponer el cambio:

```bash
cd workers/sociologia
npm ci
npx tsc --noEmit
npx wrangler deploy --dry-run     # valida la configuración sin desplegar
```

## Despliegue manual (primera vez o recuperación)

```bash
cd workers/sociologia
npm ci
npx wrangler login
npx wrangler deploy
```

## Recursos que necesita

Se crean una vez en tu cuenta de Cloudflare y sus identificadores se anotan en
`wrangler.toml` (esos identificadores no son secretos):

| Recurso | Binding | Para qué |
|---|---|---|
| Workers AI | `AI` | Chat y embeddings |
| D1 | `DB` | Corpus del asistente (FTS5) |
| KV | `RATE_LIMIT` | Límites de uso y telemetría |
| Vectorize (por fragmentos) | `VECTORIZE_FRAG` | Recuperación semántica de pasajes (1024 dimensiones, métrica coseno) |
| Vectorize (por documento) | `VECTORIZE` | Respaldo del método anterior |

```bash
npx wrangler vectorize create <nombre-del-indice> --dimensions=1024 --metric=cosine
```

Además, en D1 deben existir las tablas `fragmentos` y `fragmentos_fts` con sus *triggers* (ver el
esquema en [`../../docs/arquitectura.md`](../../docs/arquitectura.md)). Se crean **antes** de
desplegar el código que las usa.

## Secretos

Se configuran con Wrangler (o en el panel de Cloudflare), **nunca en el repositorio**:

```bash
npx wrangler secret put SESSION_SIGNING_SECRET
npx wrangler secret put D1_SYNC_SECRET
```

`SESSION_SIGNING_SECRET` y `D1_SYNC_SECRET` deben tener **el mismo valor** que las variables
del mismo nombre en Vercel: son dos almacenes independientes y configurar uno no propaga al
otro.

## Poblar el índice semántico

Tras publicar o editar artículos, o al cambiar el modelo de embeddings o el corpus, hay que
**fragmentar y vectorizar**. Se hace desde el panel de administración del sitio
(`/admin/embed-backfill`), con la sesión del administrador: llama a `/embed` en bucle hasta
«completo». Es reanudable y autorreparable (mira el estado real de la base en cada llamada).

## Verificar

```bash
curl -s -X POST "$WORKER_URL" \
  -H "Content-Type: application/json" \
  -d '{"pregunta":"hola"}'
```

## Volver atrás

Revierte el *commit* en `main` (el despliegue se repite solo) o, en emergencia, usa
`npx wrangler rollback` para volver a una versión anterior del Worker.
