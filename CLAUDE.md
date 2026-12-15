# CLAUDE.md — Contexto de sesión para desarrollo asistido por IA

Este archivo es la fuente de verdad para cualquier sesión IA nueva.
Léelo completo antes de tocar cualquier archivo del proyecto.

---

## 1. Qué es este proyecto

Plataforma académica personal de Raúl Dubón. Publicaciones, recursos, cómics y un asistente de IA sobre ciencias sociales latinoamericanas.

**Dominio:** `rauldubon.org` (comprado en Cloudflare, conectado a Vercel — confirmado sesión 21)
**Marca:** "Raúl Dubón" — aplicada en layout, Header, Footer, AsistenteChat, Worker CORS, metadata.

**Stack (verificado sesión 34, 2026-09-05):**
- Frontend: **Next.js 16.4.6** (subido desde 16.2.9 en sesión 45 por CVEs críticos) + **React 19.2.8** (App Router, Turbopack) desplegado en Vercel
- Runtime Node: **24.x** (subido desde 20.x en sesión 31; Node 20 se depreca 2026-10-01)
- CSS: **Tailwind 4.3.1** (sin `tailwind.config.ts`; tokens en `@theme` dentro de `globals.css`; plugin de typography)
- Base de datos principal: PostgreSQL en Supabase, accedida vía Prisma 5.14
- Storage: Supabase Storage — bucket `comics` (imágenes cómics + PDFs + imágenes de artículos importados de Word bajo `articulos/`, sesión 43) + bucket `libros` (PDFs y portadas) + bucket `datos` (dashboards Excel)
- IA: Cloudflare Worker (`workers/sociologia/`) con D1 + KV + Workers AI. Wrangler 4.165 (sesión 45). Modelo: **Llama 3.1 8B Instruct FP8 fast** (`@cf/meta/llama-3.1-8b-instruct-fp8-fast`). En sesión 37 se migró a Gemma 4 26B pero **rompió el chat** (Gemma 4 es reasoning: agotaba `max_tokens` razonando → `response` vacío). Revertido en sesión 38.
- Visor PDF: `pdfjs-dist@^4.10.38` (Mozilla, con fix CVE-2024-4367)

**Repositorio:** `rauldubon95-ctrl/publicaciones-mis-ideas`
**Rama de desarrollo activa:** ver `git branch --show-current` al inicio de cada sesión

---

## 2. Estado actual por componente

| Componente | Estado | Notas |
|---|---|---|
| ✅ Next.js app | Producción | Vercel, `main`. **Next.js 16.4.6** (migrado a la línea 16 en sesión 24; Turbopack por defecto) + React 19.2.x + **Tailwind 4.3.1**. El middleware ahora es **`proxy.ts`** (renombrado oficial de Next 16; misma lógica CSP/nonce + guard `/api/admin` + anti-bot, runtime Node). |
| ✅ Cloudflare Worker `sociologia` | Producción | Auto-deploy via Git integration. root dir: `workers/sociologia`. 3 skills activas. Modelo de chat: `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (instruct, no-reasoning; el Gemma 4 de sesión 37 se revirtió en sesión 38 por romper el chat). Constante única `CHAT_MODEL` + helper `extraerRespuestaIA()` en `src/config.ts`. |
| ✅ Skills: sociológica, histórica, política | Producción | `sociological-analysis`, `historical-analysis`, `political-analysis` en SkillRegistry |
| ✅ Sync Supabase → D1 | Producción | Automático al publicar/despublicar + botón sync masivo en admin |
| ✅ Token premium (admin sin límite IA) | Producción | HMAC(SESSION_SIGNING_SECRET \|\| ADMIN_SECRET, "premium-bypass-v1") |
| ✅ Secretos separados | Producción sesión 12 | `ADMIN_PASSWORD` + `SESSION_SIGNING_SECRET` + `D1_SYNC_SECRET`. `lib/secrets.ts` con fallback a `ADMIN_SECRET`. |
| ✅ Telemetría IA | Producción | KV, 7 días historial. Panel `/admin/observabilidad`. Requiere `D1_SYNC_SECRET` igual en Vercel y Worker. |
| ✅ Monetización artículos premium | Producción sesión 12 | `MuroPago.tsx`, PayPal, magic link correo, cookie `acc_<id[:16]>` 1 año |
| ✅ Libros en venta | Producción sesión 13 | `MuroLibro.tsx`, PayPal, magic link `/leer/libro/[token]`, cookie `lib_<id[:16]>` 1 año |
| ✅ PayPal Orders API v2 — Donaciones | Producción | `FormularioDonacion.tsx`: montos $3/$5/$10/$25 + personalizado. Webhook firmado. |
| ✅ PayPal Orders API v2 — Artículos | Producción sesión 12 | `custom_id="contenido:<pedidoId>"` en webhook. |
| ✅ PayPal Orders API v2 — Libros | Producción sesión 13 | `custom_id="libro:<pedidoId>"` en webhook. |
| ✅ Notificación admin por donación/compra | Producción | Resend envía correo a `ADMIN_EMAIL` al capturar cada pago. |
| ✅ Webhook PayPal con firma criptográfica | Producción sesión 12 | `verificarFirmaWebhookPayPal()`. Idempotencia via `WebhookEventoProcesado`. |
| ✅ Sección Libros | Producción sesión 13 | Grid público, página individual, CRUD admin, upload PDF+portada a Supabase Storage |
| ✅ Paginación | Producción | `Paginacion.tsx`: home (4/pág) + `/publicaciones` (8/pág) |
| ✅ Servicios de Consultoría | Producción | `/servicios` + modal cotización + CRUD admin |
| ✅ Suscripción por correo | Producción | Double Opt-In, Resend, panel `/admin/suscriptores` |
| ✅ Categorías dinámicas | Producción | Grid automático, `icono`+`imagen`, SEO en `/categorias/[slug]` |
| ✅ Security hardening fases 1–5 | Producción | RLS 21 tablas Supabase, IPs hasheadas, secretos separados, middleware, scan paths |
| ✅ Agentes IA GitHub Actions | Producción | `code-review.yml` + `prioritize.yml` — GitHub Models (gratis) |
| ✅ Botones compartir redes sociales | Producción sesión 15 | `BotonesCompartir.tsx` en `/publicaciones/[slug]`. WhatsApp, Facebook, X, LinkedIn, copiar enlace. Share intents nativos, sin API keys. |
| ✅ SEO/GEO correcciones | Producción sesión 16 | `lib/seo.ts` central. Canonical propio por página (fin del bug heredado). JSON-LD Person/WebSite/Article/Book. og:image fallback. robots.txt permite ChatGPT-User/OAI-SearchBot/PerplexityBot/ClaudeBot, bloquea entrenamiento. Sitemap incluye libros. Noindex en rutas transaccionales. Artículos relacionados automáticos. |
| ✅ og:image objeto explícito | Producción sesión 17 | `app/layout.tsx`: `images` como `[{url,width:1200,height:630,alt,type}]`. Facebook deja de marcar "propiedad inferida". |
| ✅ Botones compartir universales | Producción sesión 17 | `BotonesCompartir` acepta `path` (no `slug` hardcoded). Integrado en libros, recursos, dashboards. JSON-LD `CreativeWork` en recursos. Pendiente integrar en dashboard individual junto al refactor server+client. |
| ✅ Respuesta a cotizaciones | Producción sesión 17 | `RespuestaCotizacion` + estado `RESPONDIDA` + `respondidaAt`. Endpoint `POST /api/admin/cotizaciones/[id]/responder` (rate-limit 30/h, máx 5 respuestas/cot). UI con form inline + historial. Envía Resend. |
| ✅ Monetización recursos HTML | Producción sesión 17 | `MuroRecurso.tsx`, PayPal, magic link `/leer/recurso/[token]`, cookie `rec_<id[:16]>` 1 año. Endpoints `/api/recursos/[slug]/html` y `/descargar` devuelven 402 si premium sin acceso. Admin ve completo + barra azul. |
| ✅ Monetización dashboards Excel | Producción sesión 17 | `MuroDashboard.tsx`, PayPal, magic link `/leer/dashboard/[token]`, cookie `dash_<id[:16]>` 1 año. GET `/api/dashboard/[id]` omite `archivoUrl`/`preview` y devuelve `requiereAcceso:true` si premium sin acceso. Proxy `/api/dashboard/[id]/descargar` (302 con acceso, 402 sin). Admin ve completo + barra azul. |
| ✅ PayPal Orders API v2 — Recursos | Producción sesión 17 | `custom_id="recurso:<pedidoId>"` en webhook. |
| ✅ PayPal Orders API v2 — Dashboards | Producción sesión 17 | `custom_id="dashboard:<pedidoId>"` en webhook. |
| ❌ Stripe | Eliminado sesión 12 | Código borrado. Campo `stripeId` en `Donacion` es legacy — ahora guarda `paypalOrderId`. |
| ❌ Multi-worker / orquestación | Pendiente | Ver §17. Solo existe 1 worker hoy. |
| ✅ Vectorize (retrieval semántico) | **Producción sesión 35** | Índice `sociologia-embeddings` con 594 docs vectorizados. Binding activo. Retrieval combina FTS+LIKE+vector. Botón `/admin/embed-backfill` para re-sync futuro. |
| ✅ Rediseño editorial + Series | **Producción sesión 45** | Portada nueva, tarjetas tipográficas, artículo con índice lateral y capítulo anterior/siguiente, `/series` y `/series/[slug]`. **Series editables desde el admin (sesión 46, parte 2)**: viven en la base de datos (tabla `Serie` + campos `serie*` en `Publicacion`), se gestionan en `/admin/series` y con el selector del editor. Tiempo de lectura real (`lib/lectura.ts`). |
| ✅ Flujos por sección web | **Producción sesión 35** | Frontend envía `contexto` según pathname; Worker valida contra whitelist y modula sugerencias por ubicación. |

---

## 3. Variables de entorno requeridas

### Vercel (Next.js)

| Variable | Descripción | Estado |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (pooled) Supabase | ✅ Configurada |
| `DIRECT_URL` | PostgreSQL direct connection string Supabase | ✅ Configurada |
| `ADMIN_SECRET` | **LEGACY** — fallback si no están las nuevas variables separadas | Legacy |
| `ADMIN_PASSWORD` | Contraseña que el humano escribe en `/admin/login` | ✅ Sesión 12 |
| `SESSION_SIGNING_SECRET` | Firma cookies admin + token premium IA. Debe coincidir con Worker. | ✅ Sesión 12 |
| `D1_SYNC_SECRET` | Autentica `/sync` y `/telemetria` del Worker. Debe coincidir con Worker. | ✅ Sesión 12 |
| `NEXT_PUBLIC_APP_URL` | URL pública del sitio | ✅ Configurada |
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyecto Supabase | ✅ Configurada |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase | ✅ Configurada |
| `SUPABASE_URL` | URL Supabase server-side | ✅ Configurada |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key Supabase (solo server) | ✅ Configurada |
| `RESEND_API_KEY` | API Key Resend (correos: suscripciones, notificaciones, magic links) | ✅ Configurada |
| `FROM_EMAIL` | Remitente, ej: `Raúl Dubón <noreply@rauldubon.org>` | ✅ Configurada |
| `ADMIN_EMAIL` | Correo que recibe notificaciones de donaciones/compras. Default: `raul.dubon95@gmail.com` | ✅ Configurada |
| `PAYPAL_CLIENT_ID` | Client ID Business PayPal (server-side) | ✅ Configurada |
| `PAYPAL_CLIENT_SECRET` | Secret Business PayPal. NUNCA `NEXT_PUBLIC_`. | ✅ Configurada |
| `PAYPAL_ENV` | `live` producción / `sandbox` pruebas | ✅ `live` |
| `PAYPAL_WEBHOOK_ID` | ID webhook en PayPal Dashboard | ✅ Sesión 12 |
| `HEALTH_TOKEN` | Token para `/api/health` y `/api/health/deep` con métricas completas | Recomendado |
| `CRON_SECRET` | Autentica el vigilante `/api/cron/health-check`. Vercel lo envía solo al cron diario. Sin él, el endpoint rechaza todo (401). Sesión 21. | Recomendado |
| `INTERNAL_EVENT_TOKEN` | **YA NO SE USA** (sesión 46: el endpoint `/api/seguridad/evento` se eliminó; `proxy.ts` escribe con `registrarEvento`). Se puede borrar de Vercel. | ❌ |
| `WORKER_URL` | URL del Worker de IA (`https://sociologia.raul-dubon95.workers.dev`). Usada por `d1Sync.ts`, `healthChecks.ts`, `/api/chat` proxy y `proxy.ts` CSP. Si no está, fallback hardcoded con warn. **Configurar en Vercel.** Sesión 37. | ✅ Requerida |
| `PREMIUM_TOKEN` | **ELIMINADO** 2026-05-24. No reconfigurar. | ❌ |
| `STRIPE_*` | **ELIMINADOS** sesión 12. Quitar de Vercel. | ❌ |

### Cloudflare Worker (`workers/sociologia/`)

| Variable/Binding | Tipo | Descripción |
|---|---|---|
| `DB` | D1 binding | `llm_sociolog` — ID en `wrangler.toml` |
| `RATE_LIMIT` | KV binding | Rate limiting + telemetría |
| `AI` | Workers AI binding | Chat: `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (sesión 38; modelo central en `workers/sociologia/src/config.ts` → `CHAT_MODEL`). Embeddings: `@cf/baai/bge-m3` (multilingüe, 1024 dims; sesión 39, migrado desde `bge-large-en-v1.5` que era inglés y rendía mal sobre español; constante `EMBEDDING_MODEL` en `config.ts`). **Requiere re-vectorizar** desde `/admin/embed-backfill` tras el deploy. |
| `ADMIN_SECRET` | Worker secret | **LEGACY** — fallback |
| `SESSION_SIGNING_SECRET` | Worker secret | Valida token premium. **Mismo valor que Vercel.** ✅ |
| `D1_SYNC_SECRET` | Worker secret | Autentica `/sync` y `/telemetria`. **Mismo valor que Vercel.** ✅ |

---

## 4. Schema D1 real (producción)

Cloudflare D1: `llm_sociolog`. Tabla activa:

```sql
CREATE TABLE documentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  slug TEXT,
  texto TEXT NOT NULL,
  tipo TEXT DEFAULT 'articulo',   -- 'articulo' = corpus, 'publicacion' = artículos del sitio
  palabras TEXT,
  fuente TEXT
);
CREATE VIRTUAL TABLE documentos_fts USING fts5(titulo, texto, palabras, content='documentos', content_rowid='id');
```

**804 documentos** del corpus académico + artículos del sitio sincronizados (`tipo='publicacion'`).

**NO ejecutar** los scripts de `migrations/d1/` — describen arquitectura futura incompatible con la DB de producción.

---

## 5. Mecanismo de token premium (asistente IA)

1. Admin se loguea → cookie `admin_auth`
2. `AsistenteChat.tsx` llama `/api/asistente/token` en cada cambio de ruta
3. Endpoint verifica cookie → computa `HMAC(SESSION_SIGNING_SECRET || ADMIN_SECRET, "premium-bypass-v1")`
4. Chat envía token en header `X-Premium-Token`
5. Worker valida con mismo HMAC usando `env.SESSION_SIGNING_SECRET ?? env.ADMIN_SECRET`

---

## 6. Artículos: normales y premium

**Normales:** borrador por defecto. Admin → editar → activar "Visible al público" → sync automático a D1.

**Premium:** toggle "Artículo de pago" + precio USD (mínimo $1.00) + resumen público opcional. Al visitar el artículo:
- **Admin:** ve contenido completo + barra azul informativa ("estás viendo como admin")
- **Visitante sin pago:** ve resumen público (o primeros 800 chars) + `MuroPago.tsx`
- **Visitante con pago:** accede via cookie `acc_<publicacionId[:16]>` o magic link `/leer/<token>`

---

## 7. Libros: gratis y de pago (sesión 13)

**Gratis** (`precioCentavos = 0` o `null`): botón "Descargar PDF" visible para todos.

**De pago** (`precioCentavos > 0`): Al visitar `/libros/[slug]`:
- **Admin:** ve botón de descarga + barra azul informativa
- **Visitante sin pago:** ve descripción + `MuroLibro.tsx` (email + nombre → PayPal)
- **Visitante con pago:** ve botón de descarga (cookie `lib_<libroId[:16]>` o magic link `/leer/libro/<token>`)

**Anti-reshare (sesión 20):** el acceso al PDF de pago **caduca a los 30 días** de la compra y permite **hasta 5 descargas** por pedido (constantes `VENTANA_ACCESO_DIAS`/`LIMITE_DESCARGAS` en `lib/accesoLibro.ts`). Campos `PedidoLibro.expiraAccesoAt` (se fija al completar el pago en la página de éxito y en el webhook) y `descargas` (lo incrementa atómicamente `consumirDescargaLibro` en el endpoint de descarga; el admin no consume tope). `expiraAccesoAt == null` = pedido **legacy** (comprado antes de la política): acceso permanente sin tope, para no romper a quien ya pagó. El magic link y `tieneAccesoLibro` rechazan si caducó; el endpoint de descarga redirige con `?acceso=caducado|limite` y la página del libro muestra un aviso. **El botón admin "Reenviar enlace" reinicia `descargas=0` y renueva `expiraAccesoAt`** (restaurar acceso a un comprador legítimo).

**Anti-reshare extendido (sesión 21):** la política se replicó al resto del contenido de pago con una **asimetría intencional** (constantes/helpers compartidos en `lib/accesoComun.ts`: `VENTANA_ACCESO_DIAS`, `LIMITE_DESCARGAS`, `nuevaExpiracionAcceso`, `dentroDeVentana`, `ResultadoDescarga`):
- **Libros** — leer == descargar → la ventana + tope rigen el acceso completo (como antes).
- **Recursos y dashboards** — la **LECTURA en pantalla queda permanente** (visor HTML / tabla + visor Office); **solo la descarga del archivo** caduca (30 d) + tope (5). Helpers `consumirDescargaRecurso`/`consumirDescargaDashboard`; los `tieneAccesoRecurso`/`tieneAccesoDashboard` de lectura NO cambian. Los endpoints `/api/recursos/[slug]/descargar` y `/api/dashboard/[id]/descargar` consumen y redirigen con `?acceso=caducado|limite` (la página muestra aviso; el comprador sigue leyendo en pantalla).
- **Artículos** — no hay archivo → **solo caduca la LECTURA** a 30 d (`tieneAccesoComprado` valida vigencia; `/leer/[token]` rechaza si caducó; aviso en `/publicaciones/[slug]`). Sin tope de descargas (`PedidoContenido` lleva `expiraAccesoAt` pero NO `descargas`).
- En los **4 tipos** se fija `expiraAccesoAt` al completar el pago (página de éxito + webhook) y **"Reenviar enlace"** renueva la ventana (y reinicia `descargas=0` donde aplica). `expiraAccesoAt=null` = legacy permanente. SQL: `migrations/sql/20260605_anti_reshare_recursos_dashboards_articulos.sql` (ya aplicada en Supabase, proyecto `yjgkhqapqiezvsrqoynl`; RLS intacto, 0 políticas).

### Flujo de compra de libro
1. `MuroLibro.tsx` → `POST /api/libros/comprar` → crea `PedidoLibro` PENDIENTE + orden PayPal `custom_id="libro:<pedidoId>"`
2. PayPal aprueba → redirige a `/libros/comprar/exito?pedido_id=...&token=<paypalOrderId>`
3. `/libros/comprar/exito` captura orden → marca COMPLETADO → setea cookie `lib_<libroId[:16]>`
4. Webhook PayPal (en paralelo) → detecta prefijo `"libro:"` → marca COMPLETADO (idempotente) → envía magic link correo + notificación admin
5. Magic link `/leer/libro/<tokenAcceso>` → setea cookie → redirige al libro

### Tabla PedidoLibro — SQL para Supabase (ejecutar si no existe)
```sql
CREATE TABLE "PedidoLibro" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "libroId" TEXT NOT NULL,
  "emailComprador" TEXT NOT NULL,
  "nombreComprador" TEXT,
  "montoCentavos" INTEGER NOT NULL,
  "moneda" TEXT NOT NULL DEFAULT 'USD',
  "paypalOrderId" TEXT UNIQUE,
  "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
  "tokenAcceso" TEXT NOT NULL UNIQUE DEFAULT gen_random_uuid()::TEXT,
  "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completadoAt" TIMESTAMP(3),
  "ultimoAccesoAt" TIMESTAMP(3),
  CONSTRAINT "PedidoLibro_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PedidoLibro_libroId_fkey" FOREIGN KEY ("libroId") REFERENCES "Libro"("id") ON DELETE CASCADE
);
CREATE INDEX "PedidoLibro_emailComprador_idx" ON "PedidoLibro"("emailComprador");
CREATE INDEX "PedidoLibro_estado_idx" ON "PedidoLibro"("estado");
CREATE INDEX "PedidoLibro_libroId_estado_idx" ON "PedidoLibro"("libroId", "estado");
CREATE INDEX "PedidoLibro_creadoAt_idx" ON "PedidoLibro"("creadoAt");
ALTER TABLE "PedidoLibro" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "adm_pedidolibro" ON "PedidoLibro" FOR ALL USING (true) WITH CHECK (true);
```

---

## 8. Rutas críticas

### Next.js — Páginas públicas

| Ruta | Propósito |
|---|---|
| `/` | Home paginado (4/pág) |
| `/publicaciones` | Listado paginado (8/pág) |
| `/publicaciones/[slug]` | Artículo individual (normal o premium) |
| `/categorias/[slug]` | Categoría con artículos |
| `/recursos` | Recursos descargables |
| `/comics` | Tiras cómicas |
| `/series` | Índice de series visibles (sesión 45; desde sesión 46 salen de la BD, tabla `Serie`) |
| `/series/[slug]` | Serie con capítulos en orden, partes y tiempo de lectura (sesión 45) |
| `/libros` | Grid de libros publicados |
| `/libros/[slug]` | Página individual de libro (descarga o muro de pago) |
| `/libros/comprar/exito` | Retorno de PayPal tras compra de libro |
| `/recursos/comprar/exito` | Retorno de PayPal tras compra de recurso premium (sesión 17) |
| `/dashboard` | Listado público de tableros Excel |
| `/dashboard/[id]` | Tablero individual (gratis o muro de pago). Param es slug. |
| `/dashboard/comprar/exito` | Retorno de PayPal tras compra de dashboard premium (sesión 17) |
| `/donar` | Donaciones vía PayPal (`FormularioDonacion.tsx`) |
| `/servicios` | Servicios de consultoría |
| `/privacidad` | Aviso de privacidad (sesión 21). Enlazado en el Footer. |
| `/comprar/exito` | Retorno de PayPal tras compra de artículo premium |
| `/leer/[token]` | Magic link artículo. **Route Handler** (sesión 20): valida token → setea cookie en la respuesta → redirige |
| `/leer/libro/[token]` | Magic link libro. **Route Handler** (sesión 20): valida token → cookie → redirige |
| `/leer/recurso/[token]` | Magic link recurso. **Route Handler** (sesión 20): valida token → cookie → redirige |
| `/leer/dashboard/[token]` | Magic link dashboard. **Route Handler** (sesión 20): valida token → cookie → redirige |
| `/suscribir/*` | Formulario y confirmaciones de suscripción |

### Next.js — Admin (todas requieren cookie `admin_auth`)

| Ruta | Propósito |
|---|---|
| `/admin` | Dashboard principal con accesos rápidos |
| `/admin/nueva` | Crear publicación |
| `/admin/editar/[id]` | Editar publicación (incl. configuración premium) |
| `/admin/comics` + `/nueva` + `/editar/[id]` | CRUD de cómics |
| `/admin/recursos` + `/nueva` + `/editar/[id]` | CRUD de recursos |
| `/admin/libros` + `/nueva` + `/editar/[id]` | CRUD de libros (PDF + portada) |
| `/admin/servicios` | CRUD de servicios de consultoría |
| `/admin/cotizaciones` | Solicitudes de clientes + responder vía Resend (sesión 17) |
| `/admin/donaciones` | Historial de donaciones PayPal |
| `/admin/compras` | Historial de compras de artículos premium |
| `/admin/ventas-libros` | Historial de ventas de libros |
| `/admin/ventas-recursos` | Historial de ventas de recursos HTML premium (sesión 17) |
| `/admin/ventas-dashboards` | Historial de ventas de dashboards Excel premium (sesión 17) |
| `/admin/suscriptores` | Lista de correo + analítica |
| `/admin/metricas` | Dashboard de vistas, descargas, reacciones |
| `/admin/tableros` | Subir/publicar plantillas Excel + edición inline de premium/precio/resumen (sesión 17) |
| `/admin/seguridad` | Log de eventos de seguridad |
| `/admin/observabilidad` | Telemetría del asistente IA (7 días) |
| `/admin/series` | Series (sesión 46): crear, editar, ocultar, reordenar, quitar/sumar textos, rótulos y secciones; lista de textos sin serie |

### Next.js — APIs relevantes

| Ruta | Propósito |
|---|---|
| `app/api/comprar/route.ts` | POST: inicia compra artículo premium → PedidoContenido + orden PayPal |
| `app/api/libros/comprar/route.ts` | POST: inicia compra libro → PedidoLibro + orden PayPal |
| `app/api/libros/[slug]/descargar/route.ts` | GET: descarga PDF (verifica pago si libro es de pago) |
| `app/api/recursos/comprar/route.ts` | POST: inicia compra recurso → PedidoRecurso + orden PayPal (sesión 17) |
| `app/api/recursos/[slug]/html/route.ts` | GET: sirve HTML para iframe. 402 si premium sin acceso (sesión 17) |
| `app/api/recursos/[slug]/descargar/route.ts` | GET: descarga HTML. 402 si premium sin acceso (sesión 17) |
| `app/api/dashboard/comprar/route.ts` | POST: inicia compra dashboard → PedidoDashboard + orden PayPal (sesión 17) |
| `app/api/dashboard/[id]/route.ts` | GET: tablero. Si premium && !admin && !acceso → omite `archivoUrl`/`preview` + `requiereAcceso:true` (sesión 17) |
| `app/api/dashboard/[id]/descargar/route.ts` | GET: proxy gateado al Excel. 302 al bucket con acceso, 402 sin (sesión 17) |
| `app/api/chat/route.ts` | POST (sesión 37): proxy server-side al Worker IA. Rate-limit 30/min, validación input, timeout 15s. AsistenteChat.tsx ya no contacta al Worker directamente. |
| `app/api/donaciones/webhook/route.ts` | POST: webhook PayPal firmado. Discrimina `contenido:`, `libro:`, `recurso:`, `dashboard:`, donación. Idempotente. |
| `app/api/donaciones/checkout/route.ts` | POST: crea orden PayPal para donación |
| `app/api/admin/cotizaciones/[id]/responder/route.ts` | POST admin: responde cotización vía Resend (rate-limit 30/h, máx 5 respuestas/cot) (sesión 17) |
| `app/api/admin/compras/route.ts` | GET admin: lista PedidoContenido + total recaudado |
| `app/api/admin/compras/[id]/reenviar/route.ts` | POST admin (sesión 20): reenvía el enlace de acceso al email del pedido (artículo premium, solo COMPLETADO, rate-limit 30/h) |
| `app/api/admin/ventas-libros/route.ts` | GET admin: lista PedidoLibro + total recaudado |
| `app/api/admin/ventas-libros/[id]/reenviar/route.ts` | POST admin (sesión 20): reenvía el correo con el enlace de descarga al email del pedido (solo COMPLETADO, rate-limit 30/h). Para compradores que perdieron el acceso. |
| `app/api/admin/ventas-recursos/route.ts` | GET admin: lista PedidoRecurso + total recaudado (sesión 17) |
| `app/api/admin/ventas-recursos/[id]/reenviar/route.ts` | POST admin (sesión 20): reenvía el enlace de acceso al email del pedido (recurso premium, solo COMPLETADO, rate-limit 30/h) |
| `app/api/admin/ventas-dashboards/route.ts` | GET admin: lista PedidoDashboard + total recaudado (sesión 17) |
| `app/api/admin/ventas-dashboards/[id]/reenviar/route.ts` | POST admin (sesión 20): reenvía el enlace de acceso al email del pedido (tablero premium, solo COMPLETADO, rate-limit 30/h) |
| `app/api/admin/libros/route.ts` | GET + POST admin: listar y crear libros |
| `app/api/admin/libros/[id]/route.ts` | PUT + DELETE admin: editar y eliminar libro |
| `app/api/admin/libros/upload/route.ts` | POST admin: subir PDF o portada a Supabase Storage bucket `libros` |
| `app/api/admin/telemetria/route.ts` | GET admin: proxy autenticado → Worker `/telemetria` |
| `app/api/admin/sync-d1-all/route.ts` | POST: sincroniza todos los artículos publicados a D1 |
| `app/api/admin/series/route.ts` | GET lista (series + textos sin serie) · POST crea serie vacía · PUT `{orden:[ids]}` reordena series (sesión 46) |
| `app/api/admin/series/[id]/route.ts` | PUT título/descripción/unidad/visible (el slug no cambia nunca) · DELETE (los textos quedan independientes, no se borran) (sesión 46) |
| `app/api/admin/series/[id]/capitulos/route.ts` | PUT `{capitulos:[{id,etiqueta?,seccion?}]}`: lista COMPLETA y en orden de la serie (sesión 46) |
| `app/api/track/route.ts` | POST: registra vista de artículo |
| `app/api/health/deep/route.ts` | GET (sesión 20): health profundo — sondea DB+Worker+Storage con timeouts. `HEALTH_TOKEN`. 200 sano / 503 degradado. Lógica compartida en `lib/healthChecks.ts` (sesión 21) |
| `app/api/cron/health-check/route.ts` | GET (sesión 21): vigilante interno. Vercel Cron diario (vercel.json) → ejecuta `chequearDependencias()` → si algo falla, correo de alerta al admin (Resend). Auth con `CRON_SECRET`. Detecta fallos PARCIALES (no caída total → para eso, monitor externo). |
| `app/api/subscribe/route.ts` | POST: registrar suscripción email |

### Cloudflare Worker (`workers/sociologia/`)

| Endpoint | Propósito |
|---|---|
| `POST /` | Chat IA: RAG + LLM + skills |
| `POST /skill` | Análisis académico estructurado (externo) |
| `POST /sync` | Upsert/delete artículo en D1 (autenticado con `D1_SYNC_SECRET`) |
| `POST /embed` | Generar embeddings (admin, Phase 3) |
| `GET /telemetria` | Métricas de uso IA (autenticado con `D1_SYNC_SECRET`) |

---

## 9. Prisma schema — modelos activos

```
Publicacion     → campos premium: esPremium Boolean, precioCentavos Int?, resumenPublico String?
                  + serie (sesión 46): serieId String? (FK → Serie, SetNull), serieOrden Int?, serieEtiqueta String?, serieSeccion String?
Serie           → (sesión 46) id, slug (unique, inmutable), titulo, descripcion, unidad (Capítulo|Parte|Artículo), visible, orden, creadoAt, actualizadoAt; capitulos Publicacion[]. RLS activo sin políticas.
                  relaciones: VistaPublicacion, DescargaPdf, Comentario, Reaccion, EmailEnvio, PedidoContenido
Categoria       → campos: icono String?, imagen String?
Etiqueta        → PublicacionEtiqueta → Publicacion
Comic           → VistaComic
RecursoHtml     → campos premium (sesión 17): esPremium Boolean, precioCentavos Int?, resumenPublico String?
                  relaciones: VistaRecurso[], PedidoRecurso[]
Libro           → titulo, slug (unique), descripcion, paginas?, precioCentavos?, urlPdf, imagenPortada?,
                  publicado, creadoAt, actualizadoAt
                  relaciones: DescargaLibro[], PedidoLibro[]
Tablero         → titulo, slug (unique), descripcion?, categoria?, archivoUrl, archivoNombre, preview,
                  publicado, orden, creadoAt, actualizadoAt
                  + campos premium (sesión 17): esPremium, precioCentavos?, resumenPublico?
                  relaciones: PedidoDashboard[]
DescargaLibro   → libroId, creadoAt, pais?, dispositivo?
PedidoLibro     → libroId, emailComprador, nombreComprador?, montoCentavos, moneda, paypalOrderId? (unique),
                  estado (PENDIENTE/COMPLETADO/FALLIDO/CANCELADO), tokenAcceso (unique cuid),
                  creadoAt, completadoAt?, ultimoAccesoAt?,
                  descargas (Int @default 0), expiraAccesoAt? (caducidad; null=legacy sin caducidad) [sesión 20]
PedidoRecurso   → (sesión 17) recursoId, emailComprador, nombreComprador?, montoCentavos, moneda,
                  paypalOrderId? (unique), estado, tokenAcceso (unique cuid),
                  creadoAt, completadoAt?, ultimoAccesoAt?,
                  descargas (Int @default 0), expiraAccesoAt? (caducidad SOLO de la descarga; null=legacy) [sesión 21]
PedidoDashboard → (sesión 17) tableroId, emailComprador, nombreComprador?, montoCentavos, moneda,
                  paypalOrderId? (unique), estado, tokenAcceso (unique cuid),
                  creadoAt, completadoAt?, ultimoAccesoAt?,
                  descargas (Int @default 0), expiraAccesoAt? (caducidad SOLO de la descarga; null=legacy) [sesión 21]
RateLimitDb     → rate limiting persistente
EventoSeguridad → log de seguridad
SesionAdmin     → jti, revocadaAt, expiraAt (revocación de sesiones)
Servicio        → SolicitudCotizacion
SolicitudCotizacion → + estado RESPONDIDA, + respondidaAt?, + respuestas RespuestaCotizacion[] (sesión 17)
RespuestaCotizacion → (sesión 17) cotizacionId (FK CASCADE), asunto, cuerpoHtml, cuerpoTexto,
                  enviadoPor, resendMessageId?, estadoEnvio (PENDIENTE/ENVIADO/FALLIDO),
                  errorMensaje?, creadoAt
Subscription    → email, nombre, status, token, confirmedAt, unsubscribedAt
EmailEnvio      → asunto, publicacionId, totalEnviados, totalAbiertos
Donacion        → stripeId (campo legacy — guarda paypalOrderId), estado, monto, moneda
PedidoContenido → publicacionId, emailComprador, montoCentavos, paypalOrderId (unique),
                  estado, tokenAcceso (unique cuid), creadoAt, completadoAt, ultimoAccesoAt,
                  expiraAccesoAt? (caducidad de la LECTURA; sin descargas — no hay archivo; null=legacy) [sesión 21]
WebhookEventoProcesado → eventId (PK), proveedor, tipoEvento — idempotencia de webhooks
```

**Nota:** El campo `stripeId` en `Donacion` es un nombre legacy. Actualmente guarda el `paypalOrderId`. No renombrar sin migración.

---

## 10. Workflows GitHub Actions

| Workflow | Trigger | Propósito |
|---|---|---|
| `deploy-worker.yml` | Push a `main` con cambios en `workers/sociologia/**` | Intenta deploy del Worker (falla por CF_API_TOKEN con IP restringida — Cloudflare Git integration lo cubre) |
| `code-review.yml` | PR o lunes 8:00 UTC | Revisa código, crea Issues — GitHub Models gratis |
| `prioritize.yml` | Lunes 9:00 UTC | Prioriza Issues, reporte semanal — GitHub Models gratis |
| `dependabot.yml` (config, no workflow) | Mensual | Abre PRs con dependencias nuevas (web + worker + actions). Revisar con `docs/playbook-actualizacion-dependencias.md`. Sesión 21. |

---

## 11. Deuda técnica conocida

> **Auditado sesión 34 (2026-09-05) contra el código real.** Solo lista lo que
> queda pendiente. El histórico de deuda cerrada se resume debajo.

### Pendiente

| Item | Detalle | Prioridad |
|---|---|---|
| Buckets `libros` y `datos` son **públicos** (sesión 46) | Los PDFs de pago (`libros/pdfs/<Date.now()>-<nombre>.pdf`) y los Excel premium (`datos/`) son descargables por quien conozca la ruta: el listado está cerrado y el proxy `/descargar` oculta la URL, pero la protección es por oscuridad (la ruta lleva un timestamp, no un UUID). Arreglo real: bucket privado `libros-privados` solo para PDFs (las portadas siguen públicas) + `createSignedUrl`/`download` con service role. Refactor mediano; decisión de producto. | Media |
| Bucket duplicado `Comics` (sesión 46) | Existe `comics` (18 objetos, el real) y `Comics` con mayúscula (0 objetos, público): sobra. Borrarlo en Supabase Storage. | Baja |
| Avisos `npm audit` moderados (web) | 4 moderados de la cadena `exceljs → archiver → glob/zip-stream/rimraf`; no alcanzables (solo se usa `xlsx.load`). El gate de CI es `high+`, no los cuenta. Se resuelven solos si exceljs publica una 4.5. | Baja |
| `style-src 'unsafe-inline'` (CSP) | Único `unsafe-inline` que queda; Next/Tailwind inyectan estilos. Los scripts sí van con nonce. | Baja |
| `iframe sandbox` de recursos HTML | `allow-same-origin allow-scripts` juntos permiten al HTML del recurso saltarse el sandbox. Hoy el HTML lo escribes tú (riesgo bajo); si algún día se aceptan recursos de terceros, quitar `allow-same-origin`. | Baja |
| ✅ `D1_SYNC_SECRET` sincronizado | **Resuelto sesión 40**: `/admin/observabilidad` ya muestra telemetría (confirmado por el usuario). El secret quedó idéntico en Vercel y Cloudflare. | ✅ |
| `/admin/metricas` en ceros | **Causa raíz encontrada sesión 37**: regex UUID en `/api/track` rechazaba todos los CUIDs de Prisma → 0 vistas registradas. Fix aplicado. Los datos empezarán a acumularse tras merge a main y redeploy. | ✅ Fix aplicado |
| Más limpieza corpus D1 | **594 documentos reales** en `documentos` (D1 `llm_sociolog`). Sigue habiendo textos de baja calidad; el bug del agente de sesión 36 (improvisar panorama general) es SÍNTOMA de corpus ruidoso. Impacta directo en la calidad del asistente. | Alta |
| Multi-paso + memoria conversacional | Diseño listo en `docs/agente-multi-paso-memoria-diseno.md` (sesión 36). Implementación aplazada — requiere telemetría real que muestre ≥3 consultas compuestas/mes que fallen. | Media (objetivo del usuario) |
| Telemetría en KV (no D1) | Datos duran 7 días. Dashboard persistente requeriría escribir a `documentos_telemetria` en D1. Aceptable mientras el uso sea bajo. | Media |
| `WORKER_URL` pendiente en Vercel | Código actualizado sesión 37: 4 archivos leen `process.env.WORKER_URL` con fallback+warn. CSP ya no expone la URL. Proxy `/api/chat` creado. **Falta**: configurar la env var en Vercel Dashboard para eliminar el fallback hardcoded. | Media (acción manual) |
| IP cruda en rate-limit | `RateLimitDb.clave` = `"IP:ruta"` guarda IP real (transitoria, fin anti-abuso legítimo). El resto de IPs van cifradas (`ipHash`). Purista: hashear también la clave. Sin exposición externa. | Baja |
| Campo `stripeId` en `Donacion` | Nombre legacy: hoy guarda `paypalOrderId`. Renombrar requiere migración Supabase + Prisma + toque en 4 archivos. Solo cosmético. | Baja |
| CF_API_TOKEN con restricción IP | GitHub Action `deploy-worker.yml` no puede deployar Worker desde CI (falla en el token). Cloudflare Git integration lo cubre. Sin remedio hasta que la IP del runner esté fija. | Baja |
| Office Online iframe en `/dashboard/[id]` | Un comprador con acceso puede copiar la URL del Excel del iframe (`view.officeapps.live.com/op/embed.aspx?src=...`). El bucket ya no es enumerable → URL no descubrible sin acceso. Cerrarlo del todo = privatizar `datos` + signed URLs (frágil con Office Online). Decisión de producto. | Baja |
| Residual estético del rediseño (sesión 32) | Cambios de default v4 de Tailwind no cubiertos por codemod (placeholder, cursor botón, hover en táctil). Revisión visual del sitio completo en producción está aún sin hacer sistemáticamente. | Baja |
| Portada automática de cómics-PDF | Sesión 32 introdujo PDFs como cómics. Portada es placeholder editorial hasta que se implemente extracción de página 1 con `pdfjs-dist` server-side + campos nuevos en `Comic`. | Baja |
| URL `/dashboard/[id]` con param que en realidad es slug | Confunde al leer (folder `[id]` pero valor es slug). Renombrar cambia el path interno, no rompe URLs públicas. Solo cosmético. | Baja |
| Contraste de grises (WCAG AA) | Medido sesión 45: `text-zinc-400` = **2,63:1** sobre blanco (mínimo 4,5:1), **286 usos en 44 archivos** públicos; `text-zinc-300` = 1,48:1 (54 usos). Pasar texto a `zinc-500` (4,83:1). Cambia el look → decisión del usuario. | Media |
| Botones ámbar (Donar / muros de pago) | Texto blanco sobre `amber-600` = **3,19:1** (mínimo 4,5:1 para texto de 14 px). `amber-700` da 5,05:1. Decisión de diseño. | Media |
| Borde de campos `.input` | `border-zinc-300` = 1,48:1; WCAG 1.4.11 pide 3:1 para el borde de un control. | Baja |
| Menú del Header como popover nativo | La guía `navbar` propone una sola lista con `popover` + medición por `ResizeObserver`. Refactor grande; lo urgente (menú móvil alcanzable, `aria-current`) ya se hizo en sesión 45. | Baja |
| Sin linter | Sesión 45 quitó `eslint@8` + `eslint-config-next@15` (sin config, sin uso en CI, `next lint` eliminado en Next 16) y el script `lint`. Si se quiere lint, reintroducir ESLint 9 con `eslint.config.mjs`. | Baja |
| Multi-worker / orquestación | Ver §17. Solo existe 1 worker. Pendiente hasta tener casos reales de consultas multi-paso. | Futura |

### Cerrado (histórico condensado)

- **CSP sin `unsafe-inline`** (sesión 19 M2) — nonce por request en `proxy.ts` + `strict-dynamic`.
- **RLS anon abierta** (sesión 18 C1/H2/H3) — políticas `FOR ALL USING(true)` eliminadas; buckets sin INSERT/DELETE anónimo.
- **Streaming de archivos de pago** (sesión 18 H1, refinado sesión 26) — `/api/libros/[slug]/descargar` y `/api/dashboard/[id]/descargar` hacen `blob.stream()`; la URL del bucket nunca llega al cliente.
- **Timeouts + hardening `req.json`** (sesión 18 M1/M4) — `fetchConTimeout` en llamadas externas.
- **4 vulnerabilidades npm moderadas** (sesión 23) — `overrides` postcss + uuid.
- **Migración Next 15→16** (sesión 24) — `middleware.ts` → `proxy.ts`, Turbopack por defecto.
- **Migración Tailwind 3→4** (sesión 24) — sin `tailwind.config.ts`, tokens en `@theme`.
- **Modelo IA Gemma 4 26B → Llama 3.1 8B (revert)** (sesión 38) — Gemma 4 (`@cf/google/gemma-4-26b-a4b-it`, sesión 37) es un modelo de **razonamiento**: agotaba `max_tokens` (400-800) pensando y devolvía `response` vacío → el chat respondía "El modelo no generó una respuesta" en producción. Revertido a `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (instruct, no-reasoning, el más económico de Workers AI). Nuevo helper `extraerRespuestaIA()` centraliza el parseo y descarta bloques `<think>` para blindar futuros cambios de modelo. **Lección**: verificar si un modelo es "reasoning" antes de migrar — necesitan mucho más `max_tokens` y otro manejo de salida.
- **Búsqueda de publicaciones ampliada** (sesión 38) — `/publicaciones` solo buscaba la frase completa en `titulo`+`resumen` (muy restrictiva). Ahora divide la consulta en palabras (AND entre palabras, OR entre campos) y busca también en `contenido` y `etiquetas`. Pendiente opcional: insensibilidad a acentos (requiere extensión `unaccent` en Supabase).
- **Tracking UUID→CUID bug** (sesión 37) — regex UUID en `/api/track` rechazaba todos los CUIDs → `/admin/metricas` en ceros. Reemplazada por `/^[a-z0-9-]{1,50}$/`. `TrackView` ya no silencia errores.
- **Worker URL expuesta al cliente** (sesión 37) — hardcoded en `AsistenteChat.tsx` (client-side JS). Nuevo proxy `/api/chat` server-side con rate-limit 30/min + validación + timeout 15s. CSP `connect-src` ya no incluye la URL del Worker. `d1Sync.ts` y `healthChecks.ts` leen env var con fallback+warn.
- **Retrieval no encontraba artículos del sitio** (sesión 37) — `sync.ts` solo pasaba etiquetas+categoria a `palabras`, dejando artículos sincronizados invisibles. Ahora incluye titulo + primeras 40 palabras del texto. LIKE fallback busca en titulo y texto además de palabras.
- **IP extraction en proxy.ts** (sesión 37) — `x-forwarded-for` tomaba último entry (`.at(-1)`, spoofeable) en vez del primero (`[0]`, IP real del cliente).
- **Modelo IA descontinuado** (sesión 22) — migración a `llama-3.1-8b-instruct-fast`, constante `CHAT_MODEL` central.
- **Anti-reshare** (sesiones 20/21) — caducidad 30 días + tope 5 descargas en las 4 rutas de pago con asimetría (libros = leer+descargar; recursos/dashboards = solo descarga; artículos = solo lectura).
- **Incidente cookies en render** (sesión 20) — `/leer/*` pasaron a Route Handlers.
- **Vigilante interno** (sesión 21) — `/api/cron/health-check` diario con Resend.
- **Botones "Reenviar enlace"** (sesión 20) — en los 4 paneles admin de ventas.
- **Health profundo** (sesión 20) — `/api/health/deep` sondea DB + Worker + Storage.
- **Caching admin** (sesión 26) — `unstable_cache` en `/api/admin/metricas` + `select` mínimo en `/api/admin/publicaciones`.
- **Paginación admin** (sesión 26) — `/admin` pagina 20/pág con `?page`+`?pageSize`.
- **Factorización de los 4 muros** (sesión 26) — `components/MuroPagoBase.tsx` centraliza lógica.
- **Auditoría integral 360°** (sesión 25) — informe en `docs/auditoria-integral-2026-06-06.md`; `next/font` self-hosted, índices FK, `npm ci` + cooldown Dependabot + gate supply-chain en CI.
- **Hardening exhaustivo** (sesión 28) — C1 (token premium con TTL 1h), H1-H4 (proxy criptográfico, secreto único, WORKER_URL en env, rate-limit por email), M1-M5, B1-B5.
- **`config/prompts/v1.1.txt`** (sesión 28) — eliminado (0 imports).
- **`BotonesPayPal.tsx`** (sesión 27) — eliminado (0 imports).
- **Novedades + Monetización unificados** (sesión 27) — modelo `Novedad`, panel `/admin/monetizacion`, feed y KPI globales.
- **Compartir social en `/dashboard/[id]`** (sesión 27) — `BotonesCompartir` integrado con `path`.
- **SEO técnico** (sesión 27) — sitemap con fechas reales, `BreadcrumbList`/`Organization`/`CreativeWork` JSON-LD, enlazado interno en Footer.
- **Incidente PayPal** (sesión 29) — `payment_source.paypal.experience_context` + fix `rel: payer-action`. Ver §15.
- **Rediseño editorial + visor PDF** (sesión 32, `7986196`/`7daba74`) — Home 2-col + PublicacionCard con portada generada por categoría + `PdfReader` con `pdfjs-dist`. `worker-src 'self' blob:` en CSP. Cómics soportan PDFs sin cambio de schema.
- **Conversión de moneda referencial** (sesión 33, `cae71b0`) — 9 monedas, selector en Header, cookie `moneda_ref`, cache 24h de tasas, fail-safe con snapshot. Cero cambio en el cobro USD.
- **Vectorize ACTIVADO** (sesión 35) — índice `sociologia-embeddings` (1024 dims, cosine) creado desde Cloudflare Dashboard vía API con token temporal. Binding descomentado en `wrangler.toml`. **594 documentos vectorizados** vía nuevo botón `/admin/embed-backfill`. Retrieval semántico activo — el chat encuentra artículos por significado, no solo palabra exacta.
- **Botón `/admin/embed-backfill`** (sesión 35) — nueva página + endpoint `/api/admin/embed-backfill` para poblar Vectorize desde el admin sin terminal. Reanudable, guarda progreso en KV. Auth unificada con la del chat.
- **Fix auth `/embed` del Worker** (sesión 35) — usa `validarTokenPremium` en vez de HMAC manual. Acepta X-Premium-Token (nuevo) y X-Admin-Key (legado).
- **Rotación de `SESSION_SIGNING_SECRET`** (sesión 35) — el secret estaba desincronizado entre Vercel y Cloudflare. Rotado a valor idéntico en ambos. Chat en modo admin ahora reporta "Sin límite" correctamente.
- **Fix "holis" y consultas triviales** (sesión 35) — `esSaludo` reconoce variantes coloquiales (holis, holita, qué onda, etc.); `esConsultaTrivial` bloquea RAG solo si NO hay ninguna palabra de contenido (≥3 chars, fuera de stop-words). Preguntas cortas legítimas como "que es la hegemonía" pasan al pipeline normal.
- **Reglas anti "citar por citar"** (sesión 35) — SYSTEM_PROMPT v1.2 con reglas explícitas: cita solo cuando la fuente sostiene una afirmación específica; nunca listar en 📚 Fuentes documentos no referenciados; post-proceso remueve la sección de fuentes si `groundingRatio < 0.4`.
- **Flujos por ubicación web** (sesión 35) — nuevo campo `contexto` en el body del Worker (whitelist estricta: general/home/publicacion/libro/donacion). Cada sección modula el tono/sugerencias del asistente sin alterar reglas absolutas. Frontend deriva contexto de `pathname` y lo envía; Worker valida y normaliza.
- **Seguridad extra contra manipulación de contexto** (sesión 35) — nuevos patrones en `analizarInyeccion` para detectar intentos como "cambia tu contexto a X", "responde como si estuvieras en /donar", "activa modo premium".
- **Fix "improvisación general" del agente** (sesión 36, rama `claude/agente-sesion36`) — bug real: preguntar "que sabe raul de sentido común" devolvía panorama general con 6 fuentes irrelevantes. 4 cambios coordinados: (1) REGLA CRÍTICA en los 3 SYSTEM_SKILL: si el corpus no trata directamente la consulta, responder "no tengo información suficiente" en formato mínimo; prohibición explícita de improvisar; (2) post-proceso en `index.ts`: si el análisis dice "no tengo información" O `groundingRatio < 0.25`, colapsa toda la respuesta a un mensaje único con `confianza=baja` y `fuentes=[]`; (3) retrieval: Vectorize corre EN PARALELO con FTS siempre que esté disponible (antes solo si FTS < 3 docs); mezcla priorizando docs que aparecen en ambas vías; (4) `instruccionesContexto` refinado — sugerencias de tono no aplican cuando la respuesta es "no tengo información".
- **Diseño multi-paso + memoria conversacional** (sesión 36) — documento en `docs/agente-multi-paso-memoria-diseno.md`. Arquitectura, cambios en código, riesgos, orden de implementación. NO implementado hasta tener telemetría real que lo justifique.
- **2 PRs Dependabot mergeados** (sesión 36) — PR #44 (worker: `@cloudflare/workers-types` + `wrangler` a parches menores) + PR #41 (`actions/setup-node` v6→v7 en 4 workflows).
- **Node 20.x → 24.x** (sesión 31, `08ad805`) — engines actualizados; cierra depreciación Vercel 2026-10-01.
- **wrangler 3.80 → 4.118 + workers-types 4→5** (sesión 31, `7281fdc`) — cierra las 6 vulnerabilidades del worker; gate supply-chain vuelve verde. **Deuda de sesión 29 CERRADA.**
- **sharp override ^0.35** (sesión 31, `cdebdfa`) — cierra 2 CVEs de libvips dentro de Next 16.
- **npm audit fix** (sesión 31, `d95e493`) — postcss/brace-expansion/@tailwindcss/postcss.
- **Bloqueo de scans con backslash + descubrimiento MCP/UCP** (sesión 31, `c10b217`) — `esScanPath` detecta `\`/`%5c`; añade `.well-known/mcp` y familia.
- **12 vulnerabilidades web (1 crítica) + 4 altas worker → 0** (sesión 45) — `next` 16.2.9→16.4.6 (RCE en Image Optimization con SVG, SSRF, etc.; el sitio usa `next/image`), override `sharp ^0.35.5`, override `postcss-selector-parser ^6.1.5` (vía `@tailwindcss/typography`), `brace-expansion` 1.1.22 (vía `exceljs`), fuera ESLint (720→423 paquetes en el lockfile), worker `wrangler` 4.125→4.165.0. Todas las versiones con ≥7 días publicadas (cooldown). Gates: `tsc` web+worker, `next build`, `wrangler deploy --dry-run`, CSS `prose` idéntico.
- **`cuerpoHtml` vacío en `RespuestaCotizacion`** (sesión 34) — llenado con el HTML real que se envía (`htmlRespuestaCotizacion(...)`).

---

## 12. Reglas para sesiones IA futuras

1. **Worker `sociologia` está en producción** — Auto-deploy al pushear a `main` tocando `workers/sociologia/**`.
2. **Tabla D1 real: `documentos`** — `tipo='articulo'` = corpus, `tipo='publicacion'` = artículos del sitio.
3. **No pushear a `main` sin confirmar con el usuario** — Vercel Y Cloudflare auto-despliegan.
4. **Actualizar este archivo** en cada sesión.
5. **Verificar rama activa** al inicio: `git branch --show-current`.
6. **SESSION_SIGNING_SECRET y D1_SYNC_SECRET deben coincidir** en Vercel Y en el Worker. Son **dos tablas de secrets independientes** — configurarlo en Vercel no lo propaga a Cloudflare. Si `/admin/observabilidad` muestra "Worker respondió 500: No configurado", el secret falta en Cloudflare Dashboard → Workers → `sociologia` → Settings → Variables and Secrets. **No es bug del código** — síntoma real confirmado en sesión 17.
7. **El admin siempre ve el contenido completo** de artículos premium Y libros de pago (diseño intencional). Barra azul lo indica. Para probar el muro, usar ventana de incógnito.
8. **El precio siempre viene del servidor** — nunca del cliente. `/api/comprar` y `/api/libros/comprar` lo leen de la DB.
9. **Webhook PayPal es idempotente** — usa `WebhookEventoProcesado`. Discrimina por prefijo `custom_id`: `"contenido:"` = artículo, `"libro:"` = libro, `"recurso:"` = recurso HTML, `"dashboard:"` = tablero Excel, sin prefijo = donación.
10. **Next.js 15: `params` y `cookies()` son async** — deben ser `await`eados. **Setear cookies (`cookies().set()` / `cookieStore.set()`) SOLO es legal en Route Handlers (`route.ts`) y Server Actions, NUNCA durante el render de una página/Server Component** (lanza "Cookies can only be modified in a Server Action or Route Handler" → 500). Por eso los enlaces mágicos `/leer/*` son Route Handlers que setean la cookie **en la respuesta de redirección** (`res.cookies.set(...)`, no vía `next/headers`, que puede perderse al devolver un `NextResponse` propio). Las páginas de éxito NO setean cookie: enrutan el botón por `/leer/*`. Lección del incidente de sesión 20.
11. **`FormularioDonacion.tsx` es el componente activo de donaciones** (`BotonesPayPal.tsx` se eliminó en sesión 27 por estar sin uso). Montos $3/$5/$10/$25 + personalizado. Todos los pagos usan redirección a PayPal (Orders API), sin SDK JS en el cliente.
12. **3 skills activas en el Worker**: `sociological-analysis`, `historical-analysis`, `political-analysis`.
13. **Las tablas `PedidoLibro`, `PedidoRecurso`, `PedidoDashboard`, `RespuestaCotizacion` deben existir en Supabase** — SQL en `migrations/sql/`. Si falla con "tabla no encontrada", no se ha ejecutado aún.
14. **Cookies de acceso por contenido** (sesión 17): `acc_<id[:16]>` artículos, `lib_<id[:16]>` libros, `rec_<id[:16]>` recursos, `dash_<id[:16]>` dashboards. Todas `httpOnly`, `secure` prod, `sameSite: lax`, 1 año.
15. **Helpers de acceso** en `lib/`: `accesoContenido.ts`, `accesoLibro.ts`, `accesoRecurso.ts`, `accesoDashboard.ts`. Patrón uniforme `tieneAcceso<X>()` + `setearCookieAcceso<X>()`.
16. **Premium en recursos y dashboards funciona igual que libros**: admin ve todo + barra azul; visitante sin pago ve resumenPublico (o descripción) + Muro; con pago ve completo.
17. **Endpoints `/api/recursos/<slug>/html|descargar` devuelven 402** si recurso premium sin acceso. **`/api/dashboard/<id>/descargar` devuelve 402 o redirige 302** según acceso. **`/api/dashboard/<id>` GET devuelve metadata sin `archivoUrl`/`preview` + `requiereAcceso:true`** si premium sin acceso (no 402 — el cliente lo necesita para renderizar el muro con precio).
18. **Cotizaciones**: estado `RESPONDIDA` activo. `/api/admin/cotizaciones/[id]/responder` enforcea máx 5 respuestas/cot. El cuerpo viaja como texto plano; los `\n` se preservan en el correo.
19. **`MuroPago/MuroLibro/MuroRecurso/MuroDashboard`** comparten lógica/markup vía `components/MuroPagoBase.tsx` (factorizado sesión 26); los 4 son envoltorios delgados que pasan configuración (endpoint, idField, textos, degradado).
20. **Series = base de datos, decide el autor** (sesión 46): un texto pertenece a UNA sola serie o a ninguna; **nada se asigna automáticamente** (ni por título ni por slug). `lib/series.ts` es solo lectura pública (`obtenerSeries()`, `serieDePublicacion(slug)`: series visibles con sus capítulos PUBLICADOS, memoizado por petición; si la consulta falla devuelve `[]`). La escritura vive en `lib/seriesAdmin.ts` (CRUD, `reemplazarCapitulos`, `parsearAsignacion`/`aplicarAsignacion`) y se expone en `/api/admin/series/*` y en `PUT/POST` de publicaciones con el campo `serie`: `undefined` = no tocar, `null` = independiente, `{serieId, posicion?, etiqueta?, seccion?}` = sumar a una existente, `{nueva:{titulo,unidad,descripcion}, …}` = crearla y sumar. El editor (`components/SelectorSerie.tsx`) solo envía `serie` si el autor tocó el bloque. `lib/sugerirSerie.ts` solo SUGIERE (conservador: ≥2 palabras en común, o 1 + marcador «Cap. 3»/«Parte II»). Tras cualquier cambio se llama `invalidarCacheSeries()` (tags `series` y `publicaciones`). **Orden de despliegue**: el código nuevo hace SELECT de las columnas `serie*`, así que `migrations/sql/20261215_series_editables.sql` (aditiva, idempotente, siembra las 6 series y sus 27 capítulos) DEBE aplicarse en Supabase ANTES de desplegar.
21. **Tiempo de lectura**: siempre con `lib/lectura.ts` (texto completo SIN imágenes markdown; las base64 inflaban 4×). Nunca estimarlo con el resumen.
22. **`agentRules: false` en `next.config.mjs`**: Next 16.4 agrega por defecto un bloque al `AGENTS.md` del repo en cada `next dev`. Ese archivo es el plan maestro de agentes; no quitar la opción.
23. **Vista previa local con datos reales** (los previews de Vercel no tienen DB): PostgreSQL 16 local (`/usr/lib/postgresql/16/bin`, datos en `/var/lib/postgresql/vista-data`, puerto 5433, solo TCP — la ruta del socket en el scratchpad es demasiado larga), `prisma db push`, y copiar el contenido PÚBLICO desde rauldubon.org con Playwright sin JavaScript (no suma visitas) + turndown. El entorno cloud `publicaciones-mis-ideas` (sesión 45) permite `rauldubon.org`. Nunca escribir en la base de producción para previsualizar.
24. **Los artículos de pago NUNCA se indexan en D1** (sesión 46): el texto premium entraba al corpus del asistente y podía citarse gratis. La regla vive en `lib/d1Sync.ts` (`esPremium` convierte `upsert` en `delete`, y así también purga lo ya indexado); cualquier ruta nueva que sincronice debe pasar `esPremium`. Borrar un artículo también lo retira de D1.
25. **Checklist antes de exponer `Publicacion` en una ruta pública** (sesión 46): (a) usar `select` con lista blanca, **nunca** `include`/modelo entero (`contenido` y `resumenPublico` solo salen desde `/publicaciones/[slug]`, que valida compra/admin); (b) toda vista que imprima `contenido` (`/pdf`, exportaciones, RSS, JSON-LD) debe aplicar la misma regla `esPremium && !admin && !tieneAccesoComprado`. Se encontraron 3 saltos del muro por incumplir esto.
26. **`proxy.ts` registra eventos con `registrarEvento()`** + `event.waitUntil`, no con `fetch` a la propia app (una URL relativa en el servidor lanza `ERR_INVALID_URL` y el `.catch` lo ocultaba: durante meses nunca se guardó un SCAN_PATH/BOT/ACCESO_DENEGADO). `registrarEvento` hashea la IP; límite 1/min por (tipo, IP) por instancia. No volver a guardar IPs crudas.
27. **Validar ids con `/^[a-z0-9-]{1,50}$/i`, no como UUID**: los ids de Prisma son CUID. Ya falló dos veces (`/api/track` sesión 37, `/api/track/pdf` sesión 46) y en ambas la métrica quedó en cero sin ningún error visible.
28. **`exceljs` está en `serverExternalPackages`** (`next.config.mjs`) y `package.json` fija `overrides.unzipper = 0.12.5` (zip-slip, no alcanzable). Sin la externalización, Turbopack falla al empaquetar el `require('@aws-sdk/client-s3')` opcional de unzipper. Solo lo usa `/api/admin/tableros`. Si un build rompe con "Can't resolve '@aws-sdk/client-s3'", es esto.
29. **`docs/archivo/` es histórico, no producción** (sesión 46): ahí están los diseños de mayo/junio (multi-worker, árbol "target", guía de deploy, `supabase-setup-…-NO-USAR.sql`). No usarlos como referencia; el `.sql` no activa RLS y le faltan ~20 tablas.

---

## 13. Comandos útiles

```bash
git log --oneline -10 && git status

# TypeCheck Next.js
npx tsc --noEmit

# TypeCheck Worker
cd workers/sociologia && npx tsc --noEmit

# Logs Worker en tiempo real
cd workers/sociologia && npx wrangler tail
```

---

## 14. Sync de artículos a D1

Automático al publicar/despublicar. Para sincronizar todos:
1. `/admin` → "Sincronizar artículos" → `POST /api/admin/sync-d1-all`

---

## 15. PayPal — configuración actual

- `locale: "es-MX"` → interfaz en español latinoamericano ✅ (formato BCP-47 con guión; `es_MX` con guión bajo es rechazado por PayPal Orders v2)
- **`payment_source.paypal.experience_context`** (sesión 29, antes `application_context` — deprecado): `landing_page: "GUEST_CHECKOUT"` pide explícitamente el flujo de invitado con tarjeta (el `"BILLING"` de `application_context` solo elige qué pantalla mostrar *dentro* del flujo que PayPal decida; `GUEST_CHECKOUT` en el objeto moderno es la señal fuerte de "no empujes a loguearse"). `shipping_preference: "NO_SHIPPING"` — todo el contenido es digital, no pide dirección de envío. **Confirmado en producción (sesión 29): ya no empuja a iniciar sesión**, el comprador ve el formulario de tarjeta directo.
- **Enlace de aprobación — `rel` correcto** (sesión 29, incidente en producción): al migrar a `payment_source.paypal`, PayPal deja de devolver el link con `rel: "approve"` (el de `application_context` legacy) y devuelve `rel: "payer-action"` en su lugar. `crearOrdenPayPal()` solo buscaba `"approve"` → no encontraba el enlace → **las 4 rutas de compra devolvían 502 "Error al conectar con PayPal" durante ~10 minutos en producción real** hasta el fix. Ahora `lib/paypal.ts` acepta ambos `rel` (`payer-action` primero, `approve` como fallback legacy). **Lección**: al tocar la forma del `body` que se le manda a `POST /v2/checkout/orders`, revisar también la forma de la *respuesta* — PayPal cambia el `rel` de los links según qué objeto top-level se use (`payment_source` vs `application_context`).
- Donaciones, artículos, libros, recursos y dashboards usan la misma función `crearOrdenPayPal()` con `custom_id` diferente
- Webhook discrimina por prefijo en `custom_id`: `"contenido:"` artículo, `"libro:"` libro, `"recurso:"` recurso HTML, `"dashboard:"` tablero Excel, sin prefijo = donación
- 4 prefijos × 3 estados PayPal (COMPLETED/DENIED/REFUNDED) = 12 ramas en el switch del webhook. Idempotencia con `WebhookEventoProcesado`.

---

## 16. Progreso de la plataforma

| Componente | Estado |
|---|---|
| Publicaciones, recursos, cómics, admin | ✅ Producción |
| Categorías dinámicas con SEO | ✅ Producción |
| Servicios de consultoría + cotizaciones | ✅ Producción |
| Suscripción por correo (Double Opt-In) | ✅ Producción |
| Donaciones PayPal con webhook firmado | ✅ Producción |
| Artículos premium con muro de pago PayPal | ✅ Producción |
| Libros en PDF con muro de pago PayPal | ✅ Producción sesión 13 |
| Recursos HTML con muro de pago PayPal | ✅ Producción sesión 17 |
| Dashboards Excel con muro de pago PayPal | ✅ Producción sesión 17 |
| Respuesta a cotizaciones (máx 5/cot) desde admin | ✅ Producción sesión 17 |
| Asistente IA con 3 skills académicas | ✅ Producción |
| Telemetría IA en /admin/observabilidad | ✅ Producción (funcionando, confirmado sesión 40) |
| Security hardening completo (fases 1–5) | ✅ Producción |
| Retrieval semántico (Vectorize) | ✅ **Producción sesión 35** (594 docs vectorizados) |
| Flujos del agente por sección web | ✅ **Producción sesión 35** (5 contextos con whitelist) |
| Multi-worker / orquestación de agentes | ❌ Pendiente (ver §17) |
| Botones compartir en redes sociales | ✅ Producción sesión 15 (extendido a libros/recursos sesión 17) |
| SEO/GEO (canonical, JSON-LD, robots.txt, sitemap) | ✅ Producción sesión 16 |

---

## 17. Arquitectura multi-worker — planificación

### Estado actual (1 worker)
Solo existe `workers/sociologia/`. Hace todo: RAG, skills, sync, telemetría, embeddings.

### Visión: sistema de agentes multi-worker

```
Cliente (Next.js)
       │
       ▼
┌─────────────────────────┐
│  Orchestrator Worker    │  ← nuevo: enruta y agrega respuestas
│  (workers/orquestador/) │
└─────────────────────────┘
       │           │           │
       ▼           ▼           ▼
┌──────────┐ ┌──────────┐ ┌──────────────┐
│sociologia│ │ futuro:  │ │  futuro:     │
│(existente│ │datos/    │ │  resumen/    │
│)         │ │análisis  │ │  síntesis    │
└──────────┘ └──────────┘ └──────────────┘
```

### Lo que falta para empezar
1. **Autenticación worker-a-worker** — HMAC con un `INTER_WORKER_SECRET`
2. **Schema de request/response estandarizado** para orquestación
3. **Orchestrator Worker** (nuevo `workers/orquestador/`) que reciba queries complejas, las descomponga, llame a skills y agregue respuestas

### PEDIDO del usuario (sesión 29, sin implementar aún)
Quiere "mejorar el agente con sus flujos de trabajo" — aclarado por pregunta directa:
combina **dos** de las piezas de arriba, no las 3:
- **Razonamiento multi-paso dentro de una consulta** (opción "más skills/pasos"): hoy
  el Worker hace una sola pasada RAG→LLM por request. La idea es que para consultas
  complejas encadene pasos (ej. buscar → analizar con una skill → citar) antes de
  devolver la respuesta final, en vez de una sola llamada al modelo.
- **Orquestación multi-worker** (punto 3 de arriba): el mecanismo que permitiría
  repartir esos pasos entre Workers especializados en vez de que todo viva en
  `sociologia`.
Explícitamente **descartó** el producto "Cloudflare Workflows" (ejecución durable
de pasos con reintentos) — no es lo que tiene en mente.
**Siguiente paso real**: antes de tocar código, diseñar con el usuario qué consultas
necesitan de verdad varios pasos (ej. "compara el pensamiento de X y Y sobre Z" vs.
una pregunta simple que ya resuelve el RAG actual) — el multi-paso solo vale la pena
si hay casos reales que la arquitectura actual no cubre bien. Empezar esa sesión
preguntando por 2-3 ejemplos concretos de consultas que hoy el asistente responde mal
por falta de pasos intermedios.

---

## 18. PENDIENTES ACCIONABLES — actualizado sesión 35 (2026-09-05)

> **Inicio de sesión: lee este bloque primero.** Vectorize + flujos por
> sección + fix de "holis" quedaron en producción en sesión 35. Chat en
> modo admin ya reporta "Sin límite" (secret sincronizado). El foco sigue
> siendo **mejorar el asistente de IA** — ahora con más palancas
> desbloqueadas.

### 🔴 Prioridad inmediata (bugs pequeños detectados sesión 35)

1. ✅ **`D1_SYNC_SECRET` — RESUELTO (sesión 40).** `/admin/observabilidad`
   ya muestra telemetría; el secret quedó sincronizado en Vercel y Cloudflare.

2. **Configurar `WORKER_URL` en Vercel** — env var faltante.
   Value: `https://sociologia.raul-dubon95.workers.dev`. Redeploy.

3. **Investigar `/admin/metricas` en ceros** — puede ser cache de
   `unstable_cache` o fallo silencioso. Ver F12 Network → response del
   endpoint. Si el JSON viene con datos pero la UI muestra 0, es bug de
   UI; si el JSON viene con 0, revalidar tag "metricas".

### 🎯 Prioridad 1 — Enriquecer el modelo de IA (objetivo del usuario)

Sesión 36 hizo el fix del "panorama general improvisado" + refinó prompts
por sección + diseñó multi-paso/memoria. Próximo bloque:

1. **Limpiar corpus D1** (594 docs, calidad heterogénea). El bug del
   panorama general es SÍNTOMA de corpus ruidoso. Pasos sugeridos:
   - Listar docs por tipo (`SELECT tipo, COUNT(*) FROM documentos GROUP BY tipo`)
   - Identificar patrones de baja calidad (textos truncados, HTMLs mal
     parseados, docs de temas fuera del interés académico de Raúl)
   - Borrar en batches con confirmación
   - **Re-correr backfill** desde `/admin/embed-backfill` tras limpiar
     (Vectorize NO borra sola los vectores de docs eliminados de D1 —
     hay que hacer `deleteByIds` desde el Worker, o borrar el índice
     completo y re-crearlo)

2. **Habilitar telemetría** (requiere rotar `D1_SYNC_SECRET`, ver
   sección 🔴). Sin telemetría no podemos medir si el fix de sesión 36
   realmente mejoró las respuestas, ni identificar qué consultas siguen
   fallando.

3. **Implementar multi-paso + memoria** — diseño listo en
   `docs/agente-multi-paso-memoria-diseno.md`. Empezar por memoria
   conversacional (más simple, impacto UX inmediato). Multi-paso solo
   si la telemetría del punto 2 muestra ≥3 consultas compuestas/mes
   que fallen hoy.

### 🎯 Prioridad 2 — Membresía recurrente

Suscripción de pago vía PayPal Subscriptions (MRR) para desbloquear
biblioteca members-only + chat sin límite. **Vectorize ya está activo**
como gancho premium — falta la plomería de suscripciones.

### ⚙️ Verificación operativa recurrente

Cada vez que se toca CSP, PayPal, o el visor PDF, verificar en producción:
- Consola del navegador sin violaciones de CSP.
- `/donar` carga (formulario de PayPal).
- Un cómic-PDF abre en el visor (`/comics/[slug]`).
- El asistente responde (Chat en el header).

### ⚠️ Caveat de entorno persistente

El **entorno Preview de Vercel no tiene `DATABASE_URL`** (o no la misma que
Production). Un build de preview que intente **prerender** una página con
consulta Prisma falla con `Tenant or user not found`. **Producción NO tiene
este problema**. Por eso el caching usa `unstable_cache` con `force-dynamic`
en vez de ISR puro. Si en el futuro se quiere ISR estático, primero
**configurar `DATABASE_URL` en Preview**.

**Consecuencia práctica para sesiones IA**: no confiar en el Preview para
verificar páginas server-side con DB. Verificar con:
- `npm run build` local (cuando el contenedor tenga `node_modules` completo).
- `mcp__Vercel__get_runtime_logs` de producción tras merge.
- Nunca `curl rauldubon.org` desde el contenedor IA (bloqueado por política
  de red `host_not_allowed`).

### 📁 Docs de referencia

- `docs/archivo/` — material histórico de diseño (NO describe producción; ver su README).

- `docs/auditoria-seguridad-2026-06-02.md` — auditoría de sesión 18 (histórico).
- `docs/auditoria-integral-2026-06-06.md` — auditoría 360° de sesión 25.
- `docs/playbook-actualizacion-dependencias.md` — proceso para revisar PRs de Dependabot.

### 📝 PROMPT sugerido para la próxima sesión IA

```
Objetivo: enriquecer el asistente de IA de rauldubon.org (workers/sociologia/).

Estado inicial (sesión 35): Vectorize activo con 594 docs, flujos por
sección funcionando, chat en modo admin operativo, fix "holis" desplegado.
Lee §11 (pendiente), §17 (multi-paso), §18 (este bloque).

Antes de tocar código, resolver los 3 bugs pequeños de la sección 🔴 de §18:
1. Rotar D1_SYNC_SECRET si /admin/observabilidad sigue vacío
2. Configurar WORKER_URL en Vercel
3. Verificar /admin/metricas vs cache

Después, elegir CON EL USUARIO entre:
- Limpiar corpus D1 (barato, alto impacto en calidad de respuestas)
- Refinar prompts de flujos por sección con casos reales
- Diseñar razonamiento multi-paso (para consultas complejas tipo "compara X e Y")
- Añadir memoria conversacional corta (últimos 2-3 turnos)

NO empezar código sin acordar prioridad con el usuario primero.
Reglas: rama nueva, NO mergear a main sin OK explícito. Actualizar CLAUDE.md al terminar.
```

---

*Sesión 46 (2026-12-15) — **Auditoría integral: seguridad, exposición de datos, fantasmas** [rama `claude/intelligent-ride-lcvywk`, mergeada a main con OK explícito del usuario]. **3 saltos del muro de pago** (había 5 artículos premium publicados, verificado en Supabase): (1) `GET /api/publicaciones` público usaba `include` sin `select` → devolvía `contenido` completo; (2) `/publicaciones/[slug]/pdf` imprimía el texto sin comprobar acceso; (3) el sync a D1 indexaba los premium completos (hasta 50 000 car.) y el asistente los citaba gratis. Corregidos en código (lista blanca de campos, control de acceso en `/pdf`, regla `esPremium` en `d1Sync.ts`) y **purgados de D1 en producción** (ids 1749/1755/1757/1761/1772 + `rebuild` del FTS; `publicacion` 44→39, corpus intacto). Los vectores huérfanos en Vectorize son inofensivos (la hidratación lee de D1). **Log de seguridad roto**: `proxy.ts` hacía `fetch` con URL relativa → ningún SCAN_PATH/BOT_DETECTADO/ACCESO_DENEGADO se guardó nunca; ahora `registrarEvento` + `waitUntil` + throttle; se eliminó `/api/seguridad/evento` (guardaba IP cruda). `/api/track/pdf`: mismo bug UUID-vs-CUID que `/api/track` (descargas PDF siempre 0) + sin rate limit. **Dependencias**: CI en rojo por avisos `high` → override `unzipper 0.12.5` + `exceljs` externalizado (el build de Turbopack se rompía con unzipper nuevo; verificado con `next build` + `next start` + cookie firmada) y `npm audit fix` en el worker (ws/miniflare/wrangler 4.173); web y worker = 0 `high`. **Fantasmas**: documentos de diseño de mayo/junio y `supabase-setup.sql` a `docs/archivo/`, scripts a una D1 inexistente (`sociologia-knowledge`) eliminados, README al día. Verificado **sin hallazgos**: 40+ rutas `/api/admin` con guardia + capa criptográfica en proxy; sin secretos en árbol ni en historial de git (patrones de claves/JWT/URI con contraseña); sin redirecciones abiertas; POST públicos con rate limit (salvo el corregido); webhook PayPal con firma; Supabase advisors solo INFO (16 tablas con RLS sin políticas = intencional). **Parte 2 (misma sesión, rama de series)**: sistema de series editable desde el admin (decisión del usuario: solo Series, con selector en el editor) — ver regla 20 y el bloque siguiente.*

*Sesión 46, parte 2 (2026-12-15) — **Series editables** [rama `claude/intelligent-ride-lcvywk`, **mergeada a main con OK explícito del usuario**; migración `series_editables` **aplicada en Supabase (proyecto `yjgkhqapqiezvsrqoynl`) ANTES del merge**: 6 series, 27 capítulos asignados, 62 publicaciones intactas, RLS activo sin políticas]. Antes las 6 series estaban fijas en `lib/series.ts`; ahora el autor decide cuándo un texto es independiente, cuándo suma a una serie existente y cuándo inicia una nueva. Piezas: esquema (`Serie` + `serie*` en `Publicacion`), migración SQL, `lib/series.ts` (lectura), `lib/seriesAdmin.ts` (escritura), 3 rutas `/api/admin/series*`, `components/SelectorSerie.tsx` (3 opciones + posición «después de…» + rótulo/sección + sugerencia no vinculante) integrado en `PublicacionForm`, panel `/admin/series` (`components/SeriesAdminPanel.tsx`) con enlace en `/admin`; cada texto de «Textos sin serie» permite sumarlo al final de una serie existente o **crear una serie nueva con ese texto** (2 pasos: crea la serie y le suma el texto; si el 2.º falla, borra la serie para no dejarla vacía). Además: `/admin/editar`, `/admin/nueva`, `/admin/libros/editar` y `/admin/recursos/editar` ahora llaman `isAdminAuthorized()` (antes el proxy solo verificaba la firma de la cookie, no la revocación). **Verificado en local** (Postgres 16 + `next build` + `next start`): migración ejecutada 2 veces (idempotente; 27 capítulos en 6 series; `prisma migrate diff` solo difiere en un `DEFAULT` inocuo de `actualizadoAt`); 44 comprobaciones de API (crear/mover/quitar/reordenar/ocultar/borrar, validaciones 400/404/409, «sin `serie` no se toca», sesión revocada → 401/redirect); Playwright: guardar sin tocar el selector no envía `serie`, sugerencia solo con título parecido, orden y rótulos persisten, serie oculta → 404 público; axe 0 violaciones en el selector y el panel; sin desborde a 360 px. **Hallazgos preexistentes NO tocados**: en el editor de publicaciones los `label` del título/slug/categoría no tienen `htmlFor` y algunos grises del admin no llegan a 4,5:1 (el contraste se arregló solo en páginas públicas). **Verificado en producción tras el deploy** (`dpl_Ac9qkRuxWh3eTcQv3brCECM66YFn`, commit `d89fc2e`): `/`, `/series` y las 6 páginas de serie en 200 leyendo desde la BD; artículo con rótulo y enlaces anterior/siguiente correctos; `/api/publicaciones` sin `contenido`; `/series/no-existe` 404; `/admin/series` → login. **No probado**: Safari, ni el panel `/admin/series` y el selector del editor con sesión de admin real en producción (hay que probarlos a mano).*

*Última actualización: **2026-09-26 (sesión 41)** — Seguridad jurídica: hallazgo de que el corpus RAG mezcla 43 artículos propios con 545 textos de terceros (muchos con copyright, algunos de bibliotecas piratas). Asistente restringido por lista blanca (opt-in) a contenido propio + normativa/estadística oficial de El Salvador. Nuevos docs legales (Términos de uso, aviso de IA en Privacidad) y `AGENTS.md` (plan maestro de agentes). **Mergeado a main y desplegado con OK del usuario** (`main` → `eee7cc6`); lista blanca ampliada a ~144 docs (propio + normativa/estadística oficial ES + acceso abierto Dialnet/OJS/revistas + informes de organismos + dominio público).*

*Sesión 45 (2026-11-26) — **Skill `modern-web-guidance` (Google Chrome) instalada + 3 mejoras de frontend** [rama `claude/quirky-carson-sqifsx`, **mergeada a main con OK explícito del usuario** (merge `--no-ff`; gate previo: `tsc` limpio + preview de Vercel `dpl_8vaXkyEvKa3hFdhmbLNFM8HgfPXg` READY sobre `63567b5`). No toca `workers/sociologia/**` → Cloudflare no redespliega]. Instalada con `npx modern-web-guidance@latest install` (paquete npm de Paul Irish/Rick Viscomi/Connor Clark, repo `GoogleChrome/modern-web-guidance`, Apache-2.0; revisado antes de ejecutar). Archivos: `.agents/skills/modern-web-guidance/` (SKILL.md + ~210 guías .md, 2,5 MB), enlace `.claude/skills/modern-web-guidance → ../../.agents/...`, `skills-lock.json` (commit fijado). `.gitignore`: `.claude/` → `.claude/*` + `!.claude/skills/` para que la skill persista entre sesiones cloud (el resto de `.claude/` sigue ignorado). **Ojo Tailwind 4**: escanea todo el repo; las guías metían 23 clases sin uso (+3 KB) → `@source not "../.agents";` en `app/globals.css` (medido: 772→749 selectores). **`legacy-scan`** sobre `app/`, `components/`, `lib/` dio 3 hallazgos, verificados contra su rúbrica: (1) `/admin/login` sin `autocomplete="current-password"` → añadido + `id`/`name`/`htmlFor` (el gestor de contraseñas ya puede autocompletar); (2) `AsistenteChat` enviaba con Enter durante composición IME (japonés/chino/coreano) → chequeo `isComposing || keyCode===229` + `aria-label` en el textarea (no tenía etiqueta accesible); (3) `lib/timeout.ts` podría usar `AbortSignal.timeout()` — es backend, NO aplicado. Re-scan: 0 hallazgos. **Telemetría**: el CLI manda a Google (`play.googleapis.com`) SO, versión, agente y el texto de cada `search`; se desactiva con `DISABLE_TELEMETRY=1`. El escáner solo cubre ~20% del catálogo; el resto se consulta con `search`. Gates: `tsc` limpio.*

*Sesión 45, parte 2 (2026-11-26) — **Auditoría de frontend con la skill + correcciones** [misma rama]. Guías consultadas: `dialog`, `prevent-page-scroll-under-modal-dialog`, `navbar`, `forms`, `accessibility`, `color`, `motion`, `spinner`, `optimize-image-priority`. **BUG REAL corregido en donaciones**: "Otro monto" era `<input type="number">` dentro de un `<button>` (HTML inválido); en Chromium escribir `7,50` se convertía en `750` → **orden PayPal de $750.00** (verificado en 6 locales: en-US, es-ES/MX/SV/AR/CO). Ahora: grupo de radios (`fieldset`+`legend`, radios `sr-only` + label con `peer-checked`) y campo aparte `type="text" inputMode="decimal"` → `7,50` = $7.50. El botón Donar ya no se deshabilita por monto (el submit explica el error). **Modal de cotización** (`ServiciosConFormulario`): `div role=dialog` → `<dialog>` nativo con `showModal()` (foco encerrado, fondo inerte, Esc, foco vuelve al botón), `closedby="any"` + plan B para Safari (posición del puntero en pointerdown/pointerup), sin `body overflow:hidden` (CSS `dialog:modal`/`::backdrop` con `overscroll-behavior` en `globals.css`), sin `noValidate` (validación nativa; antes el envío vacío llegaba al servidor). **Header**: `aria-current="page"`, `aria-controls`, indicador móvil con borde (no solo color), menú móvil con `max-h-[calc(100dvh-4rem)] overflow-y-auto` (antes, en celular horizontal, "Suscribirme" quedaba fuera de alcance), buscadores en `<search>`, SVG decorativos `aria-hidden`. **Layout**: enlace "Saltar al contenido" (`.visually-hidden` en globals) + `<main id="contenido">` (de 13 a 3 teclas para llegar al contenido). **Chat**: `role="log"` (las respuestas se anuncian), `aria-expanded`/`aria-controls`/label dinámico, `<aside aria-label>`, `aria-label` en Limpiar, rebote solo con `motion-safe`, scroll suave según `prefers-reduced-motion`, contraste. **Formularios** (`MuroPagoBase` = 4 muros, donación, comentarios): `label htmlFor`+`useId`, `autoComplete` email/name, `spellCheck={false}` en correos, errores con `role="alert"`/`role="status"`; comentarios ahora con etiquetas visibles. **Global**: `motion-safe:scroll-smooth`; en `pointer: coarse` los campos usan ≥16 px (evita el zoom de iOS); spinners `motion-reduce:[animation-duration:6s]`. **Imágenes**: `fetchPriority="high"` en 1.ª portada de `/comics` y página visible del lector; `loading="lazy"` desde la 4.ª portada. **Verificación** (banco de pruebas con esbuild + CSS real + Playwright + axe-core 4.14, en scratchpad, no versionado): modal antes 15/25 Tab se escapaban a la página de atrás → 0/25; axe con modal abierto 12 → 0 violaciones; Header+chat → 0. `tsc` limpio, `legacy-scan` 0. **No probado**: Safari/WebKit real (no instalado; plan B simulado en Chromium) ni el sitio completo (requiere DB).*

*Sesión 45, parte 3 (2026-11-26) — **Seguridad en producción + rediseño editorial (en rama)**. (1) **Mergeado a main** con OK del usuario (`80f2e47`): Next 16.4.6 (RCE crítico), 0 vulnerabilidades web y worker, ESLint fuera (720→423 paquetes; build de Vercel 2 min 24 s → ~50–75 s) y **desborde horizontal en celular** corregido (el formulario de suscripción de portada y pie medía 413–427 px en pantallas de 320–390). Verificado en vivo. (2) **Diagnóstico de diseño** (capturas de producción): ilustración genérica, etiquetas en mayúsculas espaciadas, portadas de "letra gigante", ~41 de 57 títulos tipo nombre de archivo, obra en series mostrada como entradas sueltas, correo pedido 3 veces, tiempo de lectura calculado con el resumen ("3 min" en un texto de 2 h). (3) **Rediseño "editorial + estudio"** elegido por el usuario, implementado en la rama: portada (presentación factual + contadores + lo último + series + índice reciente + temas + un solo boletín; `/?pagina=N` redirige al archivo), `PublicacionCard` tipográfica (serie o categoría, título, resumen, tiempo real), archivo y categorías en formato índice, artículo con rótulo de serie, cuerpo serif `prose-lg`, encabezados del Markdown bajados un nivel con id (un solo h1), índice lateral con scrollspy (`components/IndiceArticulo.tsx`: `scroll-target-group` + IntersectionObserver, aria-current), navegación anterior/siguiente, `/series` y `/series/[slug]` (+ JSON-LD ItemList, sitemap), "Series" en menú y pie, `HeroIlustracion` eliminado. URLs largas ya no desbordan (`overflow-wrap`). Verificado: `tsc`, `next build` SIN DB (rutas nuevas dinámicas), `legacy-scan` 0, axe 0 problemas salvo el botón ámbar del pie (decisión pendiente), 0 desborde en 6 páginas × escritorio/celular. **Cierre (con OK del usuario "envía a producción, resuelve lo faltante"):** contraste resuelto en las 15 páginas públicas (`zinc-300/400`→`zinc-500` solo sobre fondo claro; en fondos oscuros —pie, chat, visor PDF— `zinc-400` se mantiene porque ahí sí cumple), botones ámbar `600`→`700` (3,19:1 → 5,05:1), insignia Premium, migas de pan y encabezados de Consultoría sin mayúsculas espaciadas; `<main>` anidado eliminado en 6 páginas (sobre-mi, libros, libros/[slug], privacidad, términos, pdf) — el layout ya tiene `<main id="contenido">`; MBA quitado de `lib/autor.ts` (coherente con sesión 42). Dudas de series resueltas leyendo los textos: la Parte IV de Teología nombra "Dios-Sustantivo, César-Verbo, Iglesia-Bisagra" → I y II confirmadas, la III no está en la base (se aclara en la descripción); la parte 1 fiscal no existe → sin serie; artículos 1 y 5 de Sujeto histórico confirmados por formato y fechas. axe: 0 problemas y 0 desborde en 15 páginas × escritorio/celular (local). Tras el deploy, axe EN VIVO (18 páginas con datos reales) detectó 2 cosas más, corregidas: tablas de artículos desplazables sin foco de teclado (`tabIndex=0` + `role=region`) y 19 enlaces vacíos en /recursos (portadas de "hojas en blanco" → tarjetas tipográficas con un solo enlace). Etiquetas en mayúsculas espaciadas y migas de pan uniformadas en todo el sitio (excepciones: insignias sobre imágenes, portadas de libro generadas, selector de moneda). Títulos aprobados aplicados en la base de producción con SQL de reversión en `docs/` (ver abajo). Pendiente operativo del usuario: "Sincronizar artículos" en /admin para que el asistente IA (D1) vea los títulos nuevos.*

*Sesión 44 (2026-11-04) — **Fix subida de PDF de libros** [rama `claude/friendly-cori-6zv9b1`]. Bug: subir un PDF en `/admin/libros` daba `Unexpected token 'R', "Request En"... is not valid JSON`. Causa: el archivo viajaba entero en el body a `/api/admin/libros/upload` y Vercel corta el cuerpo de las funciones a **4,5 MB** respondiendo texto plano "Request Entity Too Large" (413); el form hacía `res.json()` sobre ese texto. Fix (mismo patrón que cómics): (1) `/api/admin/libros/upload` ahora recibe solo metadatos JSON y devuelve una URL firmada (`createSignedUploadUrl`, bucket `libros`); (2) el navegador hace `PUT` directo a Supabase (el archivo no pasa por Vercel); (3) nuevo `/api/admin/libros/upload/confirmar` lee los primeros 16 bytes con `Range` y valida magic bytes (%PDF / JPG / PNG / WebP) + tamaño real; si no es válido, borra el objeto. Reglas compartidas en `lib/archivosLibro.ts` (50 MB PDF, 5 MB portada). `LibroForm` usa `leerJson()` que no revienta con respuestas no-JSON. Eliminado `subirArchivoLibro` (sin uso). Límite global de Storage del proyecto Supabase sigue aplicando (bucket `libros` sin `file_size_limit` propio). Gate: `tsc` limpio.*

*Sesión 43 (2026-10-11) — **Imágenes de Word en artículos** [rama `claude/optimistic-newton-x38efi`]. Bug: al importar un .docx con imágenes/diagramas, `upload-docx` las incrustaba como `data:image/...;base64` en el Markdown, pero `react-markdown` 9 **borra toda URL `data:`** con su `defaultUrlTransform` → la imagen no se veía (verificado con el docx real del usuario: 0 `<img>` antes, 1 después). Fix: (1) `upload-docx` valida cada imagen por magic bytes (solo PNG/JPEG/GIF/WebP; SVG excluido por XSS, EMF/WMF no los muestra el navegador), tope 5 MB/imagen y 30/doc, y la sube al bucket público `comics` bajo `articulos/` (`lib/imagenesArticulo.ts`); en el Markdown queda solo la URL (artículo de prueba: 530 KB → 121 KB). Si la subida falla, cae a base64 con aviso. Devuelve `avisos` que `PublicacionForm` muestra en ámbar. (2) `lib/markdownSeguro.ts` → `urlTransformArticulo`: permite `data:` solo en `src` de `<img>` y solo raster base64 (así se ven también los artículos ya guardados con base64); lo demás pasa por el filtro estándar (`javascript:` sigue bloqueado). Aplicado en `/publicaciones/[slug]` y `/pdf`. (3) `d1Sync` quita las imágenes antes de mandar el texto al asistente IA. CSP sin cambios (`img-src` ya permitía `data:` y el host de Supabase). Limitación: re-importar el mismo Word deja imágenes huérfanas en `articulos/` (sin limpieza automática). Gate: `tsc` limpio.*

*Sesión 42 (2026-10-05) — `/sobre-mi` actualizado con el CV vigente del usuario: se quitó "Igualdad de género" (especialidades, JSON-LD y perfil) a pedido suyo; se sumaron experiencias faltantes y la lista completa de publicaciones con DOI; se quitó el MBA (beca GADEX). Mergeado a main con OK del usuario.*

*Sesión 41 (2026-09-26) — **Seguridad jurídica del asistente + avisos legales + plan maestro de agentes** [rama `claude/dreamy-hypatia-bzp4rl`, sin merge a main]. **Hallazgo (verificado en D1):** la tabla `documentos` tiene 545 `tipo='articulo'` de terceros (526 PDF + 19 md) frente a solo 43 `tipo='publicacion'` propios; **solo 1 de los 545 es de autoría del usuario** (id 253). Muchos son libros comerciales con copyright, y varios provienen de bibliotecas piratas (Anna's Archive, z-lib, Scribd) — p. ej. Bernal/Pearson, Eagleton, Mannheim, Bolton, Harvey, Friedman, Giddens. El asistente los recuperaba y citaba en público → exposición real por derechos de autor. **Fix (opt-in allowlist):** `workers/sociologia/src/config.ts` define `CORPUS_ALLOWLIST_IDS` + helper `clausulaCorpusPermitido()`; `retrieval.ts` aplica la cláusula en las 3 vías (FTS, LIKE, hidratación de Vectorize). El corpus del asistente = `tipo='publicacion'` + allowlist verificada, ampliada durante la sesión a ~144 docs: normativa oficial ES + estadística pública oficial + acceso abierto (Dialnet/OJS/revistas por nombre) + informes de organismos (CEPAL/PNUD/UNICEF/UNESCO/OCDE/BID/OIT/USAID/GIZ/UNODC/OIJ/OEA/SICA/FMI) + dominio público por antigüedad. Todo desplegado a main. **Docs nuevos:** `docs/inventario-corpus-derechos.md` (clasificación de los 545, primera pasada), `docs/plan-borrado-corpus.md` (SQL para que el usuario borre terceros de D1 + Vectorize), `AGENTS.md` (plan maestro de despliegue de agentes: 6 roles, reglas duras, checklists, escalonamiento). **Legal (borradores para abogado):** `app/terminos/page.tsx` (Términos de uso, persona física, El Salvador, sección de IA + retirada de contenido), sección de IA en `app/privacidad/page.tsx` (los mensajes van a Cloudflare Workers AI; NO se guarda el texto, solo métricas anónimas ~7 días — verificado en `telemetry.ts`/`types.ts`), enlaces en `Footer.tsx`. Gates: typecheck web + worker limpios. **PENDIENTE del usuario:** (a) decidir qué docs CONFIDENCIAL_POSIBLE (consultoría/ONG, §5) son suyos vs de cliente; (b) revisar los artículos académicos con nombre autor-año (probable acceso abierto, pero podría haber capítulos de libro) para sumarlos; (c) borrar los ~55 terceros §4 de D1+Vectorize en consola (`docs/plan-borrado-corpus.md`); (d) revisión legal profesional de los borradores (Términos + Privacidad). **Ya hecho:** merge a main + deploy; allowlist ampliada a ~144 docs.*

*Sesión 40 (2026-09-15) — **Auditoría de cierre: código muerto + seguridad + docs + plan de crecimiento** [rama `claude/inspiring-archimedes-sgc5g5`, mergeada a main con OK del usuario]. (1) **Código muerto eliminado** del Worker (pipeline legado "Worker v1", 0 usos desde la migración a skills): en `prompts.ts` `SYSTEM_PROMPT`/`construirMensajes`/`construirContexto`/`extraerCita`/`construirAdvertencia`/`determinarConfianza`; en `security.ts` `envolverDocumento` y `esQueryAcademica`; en `types.ts` `WorkerRequest`/`FuenteDoc`/campo `fuentesDetalle`. (2) **Seguridad**: la sanitización anti-inyección del contenido del corpus (antes en `envolverDocumento`, huérfana) se conservó como `sanitizarContenidoDoc` en `security.ts` y **se conectó a las 3 skills** (aplican sobre `d.texto` antes de mandarlo al modelo) — defensa en profundidad; el corpus es del autor, no de un atacante. La detección de inyección sobre la PREGUNTA del usuario ya estaba activa e intacta. (3) **Telemetría**: `/admin/observabilidad` confirmado funcionando por el usuario → `D1_SYNC_SECRET` sincronizado (cerrado en §11 y §18). (4) **Docs**: `migrations/d1/README.md` (marca esos scripts como "no ejecutar"), `docs/auditoria-worker-2026-09-15.md` (registro de la auditoría), `docs/plan-crecimiento-web.md` (plan de visitas + experiencia; primer paso: instalar analítica de tráfico porque hoy no se mide el origen de visitas). Gates: typecheck Worker + `wrangler deploy --dry-run` limpios. **Pendiente mayor sin cambios**: chunking del corpus (bloqueante: PDFs originales).*

*Sesión 39 (2026-09-13) — **Arreglo de la calidad del asistente: recuperación + nombres de fuentes + embeddings multilingües** [rama `claude/inspiring-archimedes-sgc5g5`, mergeada a main con OK explícito del usuario]. Diagnóstico verificado contra la D1 de producción (594 docs: 550 corpus `articulo` + 43 `publicacion` + 1 skill): la consulta "clases sociales" devolvía ruido (deporte/docentes) y no los papers reales del autor (Wood id 1743, Laclau/proletariado id 1738, Hinkelammert id 1736). **3 causas + fixes:** (1) **Léxico**: el FTS armaba `"clases"* OR "sociales"*`; el prefijo NO matchea el singular ("clase") y el OR premiaba la palabra común "social/sociales". Ahora `construirTerminosFTS` usa raíz singular (`stemLigero`) y AND-primero (`"clase"* AND "social"*`), cae a OR si trae <3. Verificado por SQL: con AND aparecen Wood/Laclau/Hinkelammert arriba. (2) **Semántico**: el modelo de embeddings era `@cf/baai/bge-large-en-v1.5` (INGLÉS) sobre corpus español → embeddings flojos ("vectoricé pero no se refleja"). Migrado a `@cf/baai/bge-m3` (multilingüe, 1024 dims = misma dimensión del índice; constante `EMBEDDING_MODEL` en `config.ts`, usada por `retrieval.ts` y `embed-worker.ts`). (3) **Mezcla**: los resultados solo-vector copaban los 6 slots y expulsaban lo léxico; ahora `intercalar()` empieza por FTS y `promoverPublicaciones()` da bonus acotado a `tipo='publicacion'`. **Nombres de fuentes**: nuevo `workers/sociologia/src/fuentes.ts` (`limpiarTitulo`, `etiquetaFuente` sin id interno, `quitarEtiquetasInternas`); las 3 skills pasan al modelo `[Fuente: título limpio]` en vez de `[DOC 531: filename.pdf]` y sanean la salida; `extraerFuentesTitulos` limpia los títulos que ve el usuario. **Corpus (Fase C)**: se detectó que **los 550 docs `articulo` están truncados a 8.000 chars** (un solo fragmento por fuente) → techo de calidad real; plan de re-ingesta con chunking en `docs/re-ingesta-corpus-chunking-diseno.md` (NO implementado; bloqueante: ubicación de los PDFs originales). Los "clusters" (deporte/educación/metodología) NO son basura (incluyen trabajo del propio autor) → no se podan. **PENDIENTES manuales del usuario:** (a) re-vectorizar en `/admin/embed-backfill` tras el deploy (obligatorio; los vectores viejos son del modelo inglés); (b) borrar 5 docs basura/sensibles en la consola D1 — `DELETE FROM documentos WHERE id IN (260,257,271,985,1262); INSERT INTO documentos_fts(documentos_fts) VALUES('rebuild');` (el id 260 es dato personal; el borrado desde la IA quedó bloqueado por la política "mass delete"). Gates: typecheck Worker + `wrangler deploy --dry-run` limpios.*

*Sesión 38 (2026-09-13) — **Hotfix chat + búsqueda** [rama `claude/claude-md-review-tech-debt-1tcujm`, reiniciada desde main tras el merge de sesión 37]. Tras el merge de sesión 37 el chat respondía "El modelo no generó una respuesta" en producción: **Gemma 4 26B es un modelo de razonamiento** que consumía todo el presupuesto de `max_tokens` (400-800) pensando y dejaba `response` vacío. (1) `config.ts`: `CHAT_MODEL` revertido a `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (instruct/no-reasoning, el más barato de Workers AI, cabe en la asignación gratuita diaria de neuronas); nuevo helper `extraerRespuestaIA()` que tolera formas alternativas de respuesta y descarta bloques `<think>` — las 3 skills lo usan en vez de leer `aiRes.response` crudo. (2) `/publicaciones` búsqueda: antes solo la frase completa en titulo+resumen; ahora divide en palabras (AND entre palabras, OR entre campos) buscando en titulo, resumen, `contenido` y `etiquetas`. Typecheck Worker + Next.js limpios. Ofrecido al usuario upgrade opcional a Llama 3.3 70B (mejor calidad, ~6× neuronas). Pendiente opcional: acentos en búsqueda (extensión `unaccent`).*

*Sesión 37 (2026-09-13) — **Fix tracking + hardcoded URLs + modelo IA + retrieval + seguridad** [rama `claude/claude-md-review-tech-debt-1tcujm`]. 5 fixes coordinados: (1) `/api/track` rechazaba todos los CUIDs con regex UUID → `/admin/metricas` en ceros desde siempre; regex reemplazada por patrón seguro `/^[a-z0-9-]{1,50}$/`. (2) Worker URL eliminada del cliente: nuevo proxy `/api/chat` server-side (rate-limit 30/min, validación, timeout 15s); `AsistenteChat.tsx` ya no contacta al Worker directamente; CSP `connect-src` limpiado. `d1Sync.ts` y `healthChecks.ts` leen `WORKER_URL` de env var. (3) Modelo IA: Llama 3.1 8B → Gemma 4 26B A4B IT (`@cf/google/gemma-4-26b-a4b-it`, 26B params, 4B activos MoE, 256k contexto, gratuito en Workers AI). (4) Retrieval: `sync.ts` enriquece `palabras` con titulo + primeras 40 palabras del texto (antes solo etiquetas/categoria → artículos sincronizados invisibles al LIKE); LIKE fallback busca en titulo y texto además de palabras; umbral mínimo de palabra de 4→3 chars. (5) Seguridad: IP extraction en `proxy.ts` corregida (`.at(-1)` → `[0]`); `TrackView` ya no silencia errores en dev. PENDIENTE: configurar `WORKER_URL` en Vercel Dashboard + OK usuario para merge a main.*

*Sesión 36 (2026-09-09) — **Fix "improvisación general" + refinamiento prompts + diseño multi-paso + 2 PRs Dependabot** [rama `claude/agente-sesion36`, esperando OK del usuario para merge a main]. **Bug real detectado en producción**: preguntar "que sabe raul de sentido común" devolvía panorama general del corpus con 6 fuentes irrelevantes (colonialidad, ecologías de saberes, etc., nada de "sentido común"). El LLM improvisaba un resumen general aunque los docs recuperados no tratasen el tema. **4 fixes coordinados**: (1) REGLA CRÍTICA nueva al inicio de los 3 SYSTEM_SKILL (sociológica/histórica/política) — antes de analizar, el LLM debe evaluar si el corpus trata directamente la consulta; si no, responder "no tengo información suficiente" en formato mínimo; prohibición explícita de improvisar. (2) Post-proceso en `index.ts`: si la respuesta contiene "no tengo información suficiente" O `groundingRatio < 0.25`, colapsa todo a mensaje único con `confianza=baja` y `fuentes=[]`. (3) Retrieval: Vectorize corre EN PARALELO con FTS siempre que esté disponible (antes solo si FTS < 3); mezcla priorizando docs que aparecen en ambas vías (máxima señal), luego semántico, luego léxico. (4) `instruccionesContexto` refinado — sugerencias de tono explícitamente NO aplican cuando la respuesta es "no tengo información"; no mencionar libros si el corpus no incluye libros reales; no meter pitch de donaciones en respuestas académicas. **Diseño multi-paso + memoria**: `docs/agente-multi-paso-memoria-diseno.md` — arquitectura, cambios, seguridad, orden de implementación. NO implementado (esperar telemetría real que lo justifique). **Dependabot**: 2 PRs mergeados vía squash — PR #44 (worker `@cloudflare/workers-types` + `wrangler` a parches menores) y PR #41 (`actions/setup-node` v6→v7 en 4 workflows). Detectado en checks: job "Auditar dependencias (web)" en rojo desde hace semanas (preexistente, no bloquea merges pero hay que investigar). Gates: `tsc` + `wrangler deploy --dry-run` limpios. PENDIENTE: OK del usuario para mergear `claude/agente-sesion36` a main.*

*Sesión 35 (2026-09-05) — **Vectorize + flujos por sección + fix "holis" + botón backfill admin**. Sesión larga con múltiples merges directos a `main`. **Vectorize activado**: índice `sociologia-embeddings` (1024 dims, cosine) creado desde Cloudflare Dashboard vía API con token temporal (después revocado); binding descomentado en `wrangler.toml`; **594 documentos vectorizados** (no 804 como decía este doc antes) vía nuevo botón `/admin/embed-backfill` que orquesta un loop client-side llamando al endpoint `/embed` del Worker (reanudable, guarda progreso en KV). **Fix auth /embed**: usa `validarTokenPremium` (misma auth que el chat) en vez de HMAC manual. Diagnóstico ampliado en el endpoint Next para futuros troubleshoots. **Rotación `SESSION_SIGNING_SECRET`**: estaba desincronizado entre Vercel y Cloudflare Worker (chat sí lo notaba, no reportaba "Sin límite" en modo admin); rotado a valor idéntico en ambos. **Fix "holis"**: `esSaludo` reconoce variantes coloquiales (holis/holita/qué onda/etc.); `esConsultaTrivial` bloquea RAG solo si NO hay ninguna palabra de contenido (≥3 chars, fuera de stop-words) — preguntas cortas legítimas como "que es la hegemonía" pasan al pipeline normal. **Reglas anti "citar por citar"** (SYSTEM_PROMPT v1.2): solo cita cuando la fuente sostiene una afirmación específica; nunca listar en 📚 Fuentes documentos no referenciados; post-proceso remueve la sección si `groundingRatio < 0.4`. **Flujos por sección web**: campo `contexto` en el body del Worker con whitelist estricta (general/home/publicacion/libro/donacion); frontend deriva del pathname; Worker valida; cada contexto modula tono/sugerencias sin alterar reglas absolutas. **Seguridad extra**: nuevos patrones en `analizarInyeccion` para detectar intentos de manipular el contexto ("cambia tu contexto a X", etc.). PENDIENTES detectados: `D1_SYNC_SECRET` posiblemente también desincronizado (síntoma: `/admin/observabilidad` vacío); `WORKER_URL` no configurada en env vars de Vercel (usa fallback hardcoded); `/admin/metricas` en ceros (¿cache? investigar). Ver §18 para roadmap detallado.*

*Sesión 33 (2026-09-03, `cae71b0`) — **Conversión de moneda referencial** (visual, sin tocar el cobro USD). 9 monedas (USD/MXN/EUR/COP/GTQ/ARS/CLP/PEN/BRL), selector en Header, cookie `moneda_ref`, tasas cacheadas 24h de open.er-api.com con fail-safe hardcoded. Todo server-side; cero cambios de esquema, pagos o auth. Ver §11.*

*Sesión 32 (2026-08-30) — **Rediseño editorial completo + visor PDF integrado** (2 fases: `7986196` frontend + `7daba74` fix PDF con `pdfjs-dist`). Home 2-col serif + `PublicacionCard` con portada generada por categoría + `PdfReader` en `<canvas>` (galería navegable, zoom, fullscreen). CSP endurecido: `worker-src 'self' blob:`, `frame-src` sin Supabase (PDFs ya no en iframe). Cómics soportan PDFs sin schema change (detecta por extensión o caption `__pdf__`). Nuevo `PagoSeguroInfo.tsx` en los muros y `/donar`. Zombie eliminado: `CentroCategoriasGrid.tsx`. Portada auto de cómics-PDF queda pendiente.*

*Sesión 31 (2026-08-01, merge `d89472a`) — **Auditoría 2026-08-01: cierre masivo de deuda**. 5 commits: (a) `d95e493` npm audit fix (postcss/brace-expansion/@tailwindcss/postcss); (b) `c10b217` bloqueo de scans con backslash + descubrimiento MCP/UCP; (c) `08ad805` Node 20.x → 24.x + npm update dentro de rango; (d) `7281fdc` **wrangler 3.80 → 4.118** + workers-types 4→5 (cierra la deuda de sesión 29, gate supply-chain vuelve verde); (e) `cdebdfa` sharp override ^0.35 dentro de Next (cierra 2 CVEs libvips). `npm audit` web+worker = 0 vulns. Merge `--no-ff` para preservar cada commit. Verificación por Preview READY + logs de producción.*

*Sesión 30 (2026-07-13) — Base de "sesión 30" en la nomenclatura antigua: sesiones 32-33 fueron parte del bloque original de "sesión 30" al no numerarse consecutivamente. En esta reorganización, cada sub-bloque cronológico recibió su número real. Ver commits `868fddb`/`a20f6b7` para el incidente PayPal.*

*Sesión 29 (2026-07-11) — Retomada del proyecto tras ~1 mes. Fix de emergencia sin documentar del 17-jun (`7608376`): H2 quitó fallback `ADMIN_PASSWORD→ADMIN_SECRET` y rompió login → restaurado. 3 PRs Dependabot mergeados (Next 16.2.7→16.2.9, Tailwind 4.3.0→4.3.1, `@supabase/supabase-js` 2.107→2.108.2, etc.). Detectada deuda del `wrangler 3.x` (cerrada en sesión 31).*

*Sesión 28 — **Auditoría de seguridad externa completa**: C1 (token premium con TTL 1h), H1-H4 (proxy criptográfico, secreto único `SESSION_SIGNING_SECRET`, `WORKER_URL` env, rate-limit por email), M1-M5 (rate-limit descargas, magic bytes PDF, cookie libro opaca), B1-B5 (email correcto, timing side-channel, no propagar body PayPal, Dependabot seguridad sin cooldown). `config/prompts/system/v1.1.txt` eliminado.*

*Sesión 27 — **Panel Monetización + Novedades + limpieza zombie**. Nueva `/admin/monetizacion` (KPI global + feed unificado). Nuevo modelo `Novedad` (sidebar en home). `BotonesPayPal.tsx` eliminado (0 imports). SEO técnico: sitemap fechas reales, JSON-LD BreadcrumbList/Organization/CreativeWork, enlazado interno Footer.*

*Sesión 26 — **Resiliencia técnica**: streaming real en descargas (`blob.stream()`, no buffer), cache 120s `/api/admin/metricas`, `select` mínimo en `/api/admin/publicaciones`, paginación admin, `MuroPagoBase.tsx` factorizado (los 4 muros pasaron de 597→287 líneas). M1: PayPal no propaga body de error. W1: RLS `insercion_publica_cotizacion` eliminada.*

*Sesión 25 — **Auditoría integral 360°**: `docs/auditoria-integral-2026-06-06.md`. Cadena de suministro: `npm ci` en Vercel, `.npmrc`, cooldown 7 días Dependabot, `supply-chain.yml`. `next/font` self-hosted (Inter+Lora). Índices FK (advisor Supabase).*

*Sesión 24 — **Migraciones Next 15→16 (proxy.ts) + Tailwind 3→4 (tokens en `@theme`)**. Fix `_test_*.png` bug (nombre único). Aplazados: react-markdown 10, wrangler 4 (hecho en sesión 31).*

*Sesión 23 — 4 vulnerabilidades npm moderadas cerradas con `overrides` (postcss + uuid, sin tocar Next/exceljs).*

*Sesión 22 — Migración modelo IA: `llama-3.1-8b-instruct` (descontinuado) → `llama-3.1-8b-instruct-fast`. Refactor: `CHAT_MODEL` en `workers/sociologia/src/config.ts`.*

*Sesión 21 — **Anti-reshare extendido** a recursos/dashboards/artículos (asimetría: en recursos/dashboards solo descarga caduca; en artículos solo lectura). Vigilante interno `/api/cron/health-check`. Página `/privacidad`. Dependabot + `docs/playbook-actualizacion-dependencias.md`. Métrica Storage corregida (recorre subcarpetas).*

*Sesión 20 — INCIDENTE cookies en render (Next 15 → 500): los 4 `/leer/*` pasaron a Route Handlers. Botones "Reenviar enlace" en los 4 paneles admin de ventas. Anti-reshare libros PDF (caducidad 30d + tope 5). Fase 3 resiliencia cerrada: `/api/health/deep`.*

*Sesión 19 — CSP sin `unsafe-inline`: nonces por petición (`middleware.ts` → construye CSP dinámico en request+response).*

*Sesión 18 — **Auditoría de seguridad completa**: RLS anon cerrado (C1 crítico + H2 + H3), enumeración `datos` (L2), streaming archivos de pago (H1), timeouts externos (M1), hardening `req.json` (M4), caching con `unstable_cache`. Caveat: Preview de Vercel sin `DATABASE_URL`. `docs/auditoria-seguridad-2026-06-02.md`.*

*Sesiones 1-17 — Fundación del proyecto: publicaciones/recursos/cómics/admin, categorías dinámicas, servicios+cotizaciones, suscripción Double Opt-In, donaciones PayPal, artículos premium, libros PDF con muro, recursos HTML premium, dashboards Excel premium, respuestas a cotizaciones (máx 5), asistente IA con 3 skills, telemetría, security hardening 1-5, botones compartir, SEO/GEO. Histórico consolidado — buscar en git log por rango.*
