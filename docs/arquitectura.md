# Arquitectura

Visión general de cómo está construido [rauldubon.org](https://rauldubon.org). Para el
*cómo se trabajó* con IA, ver [`proceso-con-ia.md`](proceso-con-ia.md); para las razones
de cada decisión, [`decisiones.md`](decisiones.md); para la postura de seguridad,
[`seguridad.md`](seguridad.md).

## Vista de conjunto

```
                         ┌──────────────────────────────────────────┐
   Visitante / Admin ───▶│  Vercel · Next.js 16 (App Router)        │
                         │  proxy.ts: CSP con nonce, filtro de bots,│
                         │            guardia de /api/admin         │
                         └───────┬───────────────┬──────────────────┘
                                 │               │
              Prisma (servidor)  │               │  POST /api/chat (proxy servidor)
                                 ▼               ▼
                    ┌────────────────────┐   ┌─────────────────────────────────┐
                    │ Supabase           │   │ Cloudflare Worker "sociologia"  │
                    │  · PostgreSQL (RLS)│   │  · Workers AI (Llama 3.1 8B)    │
                    │  · Storage         │   │  · D1 (SQLite + FTS5)           │
                    └────────────────────┘   │  · Vectorize (bge-m3, 1024 dim) │
                                             │  · KV (límites y telemetría)    │
   PayPal (pagos, webhooks firmados) ───────▶│  3 skills de análisis           │
   Resend (correo transaccional)             └─────────────────────────────────┘
```

Reglas que atraviesan todo el diseño:

- **El navegador nunca habla con la base de datos ni con el Worker directamente.** Todo
  pasa por rutas del servidor de Next.js, que validan, limitan y registran.
- **Los precios y los permisos se deciden en el servidor**, nunca con datos que mande el
  cliente.
- **Todo cambio de esquema es una migración SQL versionada** en `migrations/sql/`, aplicada
  *antes* de desplegar el código que la usa.

## Aplicación web (Next.js)

| Pieza | Dónde | Notas |
|---|---|---|
| Páginas públicas | `app/` | Publicaciones, series, libros, recursos, cómics, tableros, servicios, donaciones |
| Panel de administración | `app/admin/` | CRUD de contenido, ventas, métricas, series, observabilidad |
| API | `app/api/` | Rutas de lectura pública, compras, webhooks y administración (`/api/admin/*`) |
| Componentes | `components/` | Interfaz (muros de pago, visor PDF, selector de serie, chat…) |
| Lógica de dominio | `lib/` | Acceso por tipo de contenido, series, SEO, pagos, correo, sincronización a D1 |
| Esquema de datos | `prisma/schema.prisma` | Fuente de verdad del modelo |
| Capa de entrada | `proxy.ts` | Sustituye al antiguo *middleware* (Next 16) |

### Contenido y monetización

Cada tipo de contenido (artículo, libro, recurso HTML, tablero Excel) puede ser gratuito o
de pago. El flujo de pago es el mismo en los cuatro:

1. El visitante inicia la compra → el servidor crea un pedido y una orden en PayPal con el
   precio leído de la base de datos.
2. PayPal confirma por **redirección** (la página de éxito) y por **webhook firmado**; el
   procesamiento es idempotente, de modo que cualquiera de los dos caminos puede llegar
   primero o repetirse.
3. El comprador recibe un enlace de acceso por correo y una cookie de acceso. El acceso
   tiene política de caducidad y, para descargas, un tope por pedido.

### Series

Una **serie** es una lista ordenada de textos (por ejemplo, los capítulos de un libro
publicado por entregas). Un texto pertenece a una sola serie o a ninguna, y **la decisión
es siempre del autor**: se toma al escribir el texto (selector en el editor) o desde el
panel `/admin/series`. El sistema puede *sugerir* una serie por parecido de título, pero
nunca asigna nada por su cuenta.

## Asistente de IA (Cloudflare Worker)

Un Worker independiente responde preguntas sobre las publicaciones del autor.

```
pregunta ─▶ validación y filtro de inyección ─▶ recuperación híbrida ─▶ skill ─▶ respuesta
                                                 ├─ FTS5 (léxica, D1)
                                                 ├─ coincidencia por palabras (D1)
                                                 └─ Vectorize (semántica, bge-m3)
```

- **Responde solo con lo recuperado.** Si el corpus no trata el tema, contesta que no
  tiene información suficiente en lugar de improvisar.
- **Corpus acotado por lista blanca**: solo contenido propio o verificado como de uso
  libre. El contenido de pago **nunca** se indexa.
- **Tres skills** (sociológica, histórica, política) con instrucciones y formato propios.
- **Contexto por sección del sitio**: el frontend informa en qué parte está el visitante y
  el Worker ajusta el tono dentro de una lista cerrada de valores.
- **Privacidad**: el texto de las preguntas no se guarda; solo métricas anónimas con
  retención corta.

Esquema real de la tabla del corpus en D1:

```sql
CREATE TABLE documentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  slug TEXT,
  texto TEXT NOT NULL,
  tipo TEXT DEFAULT 'articulo',   -- 'publicacion' = artículos del sitio
  palabras TEXT,
  fuente TEXT
);
CREATE VIRTUAL TABLE documentos_fts USING fts5(titulo, texto, palabras,
  content='documentos', content_rowid='id');
```

## Integración y despliegue

- **Vercel** despliega la web al hacer push a `main`; **Cloudflare** despliega el Worker
  cuando cambia `workers/sociologia/**`. Como ambos son automáticos, **nada llega a `main`
  sin aprobación humana** (ver `proceso-con-ia.md`).
- **GitHub Actions**: auditoría de dependencias como *gate* en cada cambio, revisión
  automática de código y priorización semanal de *issues* con modelos de GitHub Models, y
  Dependabot mensual.
- **Observabilidad**: *health check* profundo (base de datos, Worker, almacenamiento),
  un vigilante diario que avisa por correo si algo falla parcialmente, y un panel de
  telemetría del asistente.

## Hoja de ruta

Ideas con diseño ya escrito o aplazadas a propósito hasta tener evidencia de uso:

- **Razonamiento multi-paso y memoria conversacional corta** para el asistente
  (diseño en [`diseno/agente-multi-paso-memoria.md`](diseno/agente-multi-paso-memoria.md)).
  Se implementará cuando la telemetría muestre consultas compuestas que hoy fallen.
- **Orquestación multi-worker**: repartir pasos entre Workers especializados. Aplazada;
  hoy un solo Worker es suficiente.
- **Membresía recurrente** (PayPal Subscriptions) para desbloquear biblioteca y chat sin
  límite.
- **Analítica de tráfico** para medir el origen de las visitas
  (ver [`editorial/plan-crecimiento-web.md`](editorial/plan-crecimiento-web.md)).
