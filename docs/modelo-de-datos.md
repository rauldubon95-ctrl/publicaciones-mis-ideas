# Modelo de datos — qué guarda cada tabla y quién la usa

Mapa de mantenimiento de la base de datos. La **fuente de verdad del modelo** es
[`prisma/schema.prisma`](../prisma/schema.prisma); aquí se explica *para qué* sirve cada tabla y
*qué parte del código la toca*, para saber qué se puede tocar sin romper nada.

> Este archivo es público: **no** lleva volúmenes de datos, identificadores de infraestructura ni
> detalle de datos de personas. El tamaño y las filas actuales se ven en `/admin/configuracion`
> («Qué guarda tu base de datos»), que sale de la propia base.

## Reglas para mantenerlo al día

- Cada modelo nuevo se describe también en [`lib/tablasInfo.ts`](../lib/tablasInfo.ts): la pantalla
  de estado marca las tablas que existan en la base y no estén descritas.
- Todas las tablas tienen RLS activado y **sin políticas**: la app entra por Prisma con credenciales
  propias y nunca con la clave pública (deny-by-default). Los roles `anon` y `authenticated` tampoco tienen
  permisos sobre las tablas, ni los reciben las que se creen después
  (`migrations/sql/20261223_tablas_solo_desde_el_servidor.sql`). El aviso «RLS Enabled No Policy» de Supabase
  es, por tanto, esperado.
- Un dato personal con plazo de conservación necesita a alguien que lo borre: ver
  `limpiarDatosVencidos()` en `lib/security.ts` y la tabla de plazos en
  [`privacidad-y-datos.md`](privacidad-y-datos.md).

## Inventario (32 tablas)

### Textos y series

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `Publicacion` | Tus artículos y capítulos: título, texto, resumen y precio si son de pago. | `app/admin/editar/[id]/page.tsx`, `app/api/admin/metricas/route.ts`, `app/api/admin/publicaciones/[id]/route.ts`, `app/api/admin/publicaciones/route.ts` (+16) |
| `Serie` | Series de lectura (libros por capítulos). Un texto pertenece a una serie o a ninguna. Puede llevar el enlace directo al libro completo en Amazon (`amazonUrl`). | `lib/series.ts`, `lib/seriesAdmin.ts`, `lib/enlaceLibro.ts`, `app/series/[slug]/page.tsx` |
| `Categoria` | Categorías para clasificar los textos. | `app/admin/editar/[id]/page.tsx`, `app/admin/nueva/page.tsx`, `app/categorias/[slug]/page.tsx`, `app/page.tsx` (+3) |
| `Etiqueta` | Etiquetas (palabras clave) de los textos. | `app/api/admin/publicaciones/[id]/route.ts`, `app/api/publicaciones/route.ts` |
| `PublicacionEtiqueta` | Une cada texto con sus etiquetas. | `app/api/admin/publicaciones/[id]/route.ts` |
| `Novedad` | Anuncios del panel lateral de la portada (artículos externos, conferencias). | `app/api/admin/novedades/[id]/route.ts`, `app/api/admin/novedades/route.ts`, `app/page.tsx`, `components/NovedadesSidebar.tsx` |

### Lectores

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `Comentario` | Comentarios públicos en los textos, con moderación. Solo guardan el nombre que la persona escribe. | `app/api/admin/comentarios/[id]/route.ts`, `app/api/admin/comentarios/responder/route.ts`, `app/api/admin/metricas/route.ts`, `app/api/comentarios/route.ts` |
| `Reaccion` | Reacciones a los textos, con un identificador aleatorio del navegador (no dice quién es). | `app/api/reacciones/route.ts` |
| `VistaPublicacion` | Visitas a textos: país, tipo de dispositivo, si hubo señales de una persona (`conActividad`; vacío en las anteriores al 22-12-2026) y una huella de IP que se borra a los 2 días. | `app/api/admin/metricas/route.ts`, `app/api/admin/resumen/route.ts`, `app/api/track/route.ts`, `lib/security.ts` |
| `VistaRecurso` | Visitas a recursos: país, dispositivo y huella de IP temporal. | `app/api/admin/metricas/route.ts`, `app/api/track/route.ts`, `lib/security.ts` |
| `VistaComic` | Visitas a cómics: país, dispositivo y huella de IP temporal. | `app/api/admin/metricas/route.ts`, `app/api/track/route.ts`, `lib/security.ts` |
| `DescargaPdf` | Descargas del PDF de un texto: país y si se pidió desde un enlace del sitio (`desdeEnlace`; vacío en las anteriores a esa medición). | `app/api/admin/metricas/route.ts`, `app/api/track/pdf/route.ts` |

### Libros, recursos y tableros

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `RecursoHtml` | Recursos interactivos (HTML) gratuitos o de pago. | `app/admin/recursos/editar/[id]/page.tsx`, `app/api/admin/recursos/[id]/route.ts`, `app/api/admin/recursos/route.ts`, `app/api/recursos/[slug]/descargar/route.ts` (+7) |
| `Tablero` | Tableros y plantillas de Excel, gratuitos o de pago. | `app/api/admin/tableros/[id]/route.ts`, `app/api/admin/tableros/route.ts`, `app/api/dashboard/[id]/descargar/route.ts`, `app/api/dashboard/[id]/route.ts` (+3) |
| `Libro` | Tus libros en PDF a la venta o gratis. | `app/admin/libros/editar/[id]/page.tsx`, `app/api/admin/libros/[id]/route.ts`, `app/api/admin/libros/route.ts`, `app/api/admin/monetizacion/route.ts` (+6) |
| `DescargaLibro` | Cada descarga de un libro: país, tipo de dispositivo y si se pidió desde un enlace del sitio. | `lib/descargas.ts`, `app/api/admin/metricas/route.ts` |
| `DescargaRecurso` | Cada descarga de un recurso: país y si se pidió desde un enlace del sitio. | `lib/descargas.ts`, `app/api/admin/metricas/route.ts` |
| `DescargaTablero` | Cada descarga de un Excel: país y si se pidió desde un enlace del sitio. | `lib/descargas.ts`, `app/api/admin/metricas/route.ts` |

### Ventas y donaciones

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `PedidoRecurso` | Compras de recursos, con el correo del comprador. | `app/api/admin/monetizacion/route.ts`, `app/api/admin/ventas-recursos/[id]/reenviar/route.ts`, `app/api/admin/ventas-recursos/route.ts`, `app/api/donaciones/webhook/route.ts` (+5) |
| `PedidoDashboard` | Compras de tableros, con el correo del comprador. | `app/api/admin/monetizacion/route.ts`, `app/api/admin/ventas-dashboards/[id]/reenviar/route.ts`, `app/api/admin/ventas-dashboards/route.ts`, `app/api/dashboard/comprar/route.ts` (+5) |
| `Donacion` | Donaciones (monto y, si la persona lo da, nombre y correo). | `app/api/admin/donaciones/route.ts`, `app/api/admin/monetizacion/route.ts`, `app/api/donaciones/checkout/route.ts`, `app/api/donaciones/webhook/route.ts` (+2) |
| `PedidoContenido` | Compras de artículos de pago, con el correo del comprador y su enlace de acceso. | `app/api/admin/compras/[id]/reenviar/route.ts`, `app/api/admin/compras/route.ts`, `app/api/admin/monetizacion/route.ts`, `app/api/comprar/route.ts` (+5) |
| `WebhookEventoProcesado` | Avisos automáticos de PayPal y de Resend ya procesados, para no aplicar dos veces el mismo pago ni repetir un aviso. | `app/api/correo/entrante/route.ts`, `app/api/donaciones/webhook/route.ts`, `lib/estadoSistema.ts`, `lib/security.ts` |
| `PedidoLibro` | Compras de libros, con el correo del comprador, vigencia y descargas usadas. | `app/api/admin/monetizacion/route.ts`, `app/api/admin/ventas-libros/[id]/reenviar/route.ts`, `app/api/admin/ventas-libros/route.ts`, `app/api/donaciones/webhook/route.ts` (+5) |

### Cómics

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `Comic` | Tiras, historietas e infografías (`tipo`), con su tema y, si la tienen, su fecha de publicación. | `app/api/admin/comics/[id]/route.ts`, `app/api/admin/comics/infografias/route.ts`, `lib/infografias.ts`, `app/api/admin/comics/route.ts`, `app/comics/[slug]/page.tsx`, `app/comics/page.tsx` (+1) |
| `PaginaComic` | Las páginas (imágenes) de cada cómic, en orden. En una infografía: la 1 es la imagen principal y la 2, su boletín. | `app/api/admin/comics/[id]/paginas/route.ts`, `app/api/admin/comics/[id]/route.ts` |

### Seguridad y sistema

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `EventoSeguridad` | Intentos de abuso detectados (con huella de IP). Se borran a los 30 días. | `app/api/admin/seguridad/route.ts`, `lib/security.ts` |
| `RateLimitDb` | Contadores que frenan el exceso de intentos. Se vacían solos en pocas horas. | `lib/security.ts` |
| `SesionAdmin` | Tus sesiones en el panel. Las vencidas se borran a los 7 días. | `app/api/admin/login/route.ts`, `app/api/admin/logout/route.ts`, `lib/adminAuth.ts`, `lib/security.ts` |

### Servicios y cotizaciones

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `Servicio` | Los servicios de consultoría que ofreces. | `app/api/admin/servicios/[id]/route.ts`, `app/api/admin/servicios/route.ts`, `app/api/cotizaciones/route.ts`, `app/api/servicios/route.ts` (+1) |
| `SolicitudCotizacion` | Solicitudes de cotización: nombre, correo, organización y lo que piden. | `app/api/admin/cotizaciones/[id]/responder/route.ts`, `app/api/admin/cotizaciones/[id]/route.ts`, `app/api/admin/cotizaciones/route.ts`, `app/api/admin/resumen/route.ts` (+2) |
| `RespuestaCotizacion` | Tus respuestas por correo a cada cotización. | `app/api/admin/cotizaciones/[id]/responder/route.ts` |

### Boletín

| Tabla | Qué guarda | Archivos que la usan |
|---|---|---|
| `Subscription` | Lista de suscriptores: correo, nombre opcional y estado (pendiente, activo o dado de baja). | `app/api/admin/resumen/route.ts`, `app/api/admin/suscriptores/route.ts`, `app/api/subscribe/confirm/route.ts`, `app/api/subscribe/route.ts` (+3) |
| `EmailEnvio` | Registro de cada aviso enviado —de un texto o de una serie completa (`serieId`)—: cuántos salieron y cuántos fallaron (no guarda a quién). | `app/admin/editar/[id]/page.tsx`, `app/api/admin/resumen/route.ts`, `app/api/admin/suscriptores/route.ts`, `app/api/admin/series/[id]/avisar/route.ts`, `lib/notificaciones.ts` |

## Tablas con poco o ningún uso (a vigilar, no a borrar)

- **`WebhookEventoProcesado`** — la escribe el webhook de PayPal (`app/api/donaciones/webhook`).
  Si está vacía y hay pagos completados, PayPal nunca ha avisado al sitio: los pagos se cierran solo
  cuando el comprador vuelve a la página de éxito. `/admin/configuracion` lo comprueba.
- **`PedidoDashboard`** — la función de venta de tableros existe y está conectada; puede estar vacía
  simplemente porque aún no se ha vendido ninguno.
- **`EmailEnvio`** — antes se escribía y nada la leía; ahora la lee `/admin/suscriptores` y el editor.
- **`DescargaLibro`** — las filas anteriores a la decisión 45 no tienen país ni origen: esa columna de país
  existía, pero no se llenaba. `/admin/libros` cuenta todas las filas; la ficha pública del libro deja fuera las directas o automáticas.

Ninguna tabla del esquema está sin uso en el código. Antes de borrar cualquiera, comprueba además que
no la lea el Worker del asistente ni un informe externo.

## Índices

- El esquema ya no declara índices redundantes sobre columnas `@unique` (`Subscription.token`,
  `RecursoHtml.slug`, `Comic.slug`, `RateLimitDb.clave`); la migración
  `migrations/sql/20261217_envios_registro_e_indice_duplicado.sql` retira el único que existía en la base.
- El aviso «Unused Index» de Supabase es informativo: con poco tráfico casi todo índice figura como
  «no usado». No se borran a ciegas; los de claves foráneas ayudan a que los borrados en cascada
  no recorran toda la tabla.
