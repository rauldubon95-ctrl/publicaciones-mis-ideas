# CLAUDE.md — contexto para sesiones de IA

Este archivo es el punto de partida de cualquier sesión de IA sobre este repositorio.
Léelo completo, y luego [`AGENTS.md`](AGENTS.md) (cómo trabajar). Para el panorama general
de personas, ver [`README.md`](README.md); para el método de trabajo,
[`docs/proceso-con-ia.md`](docs/proceso-con-ia.md).

> **Este repositorio es público.** Por eso este archivo describe el proyecto y sus reglas
> técnicas, pero **no** contiene identificadores de infraestructura, valores de secretos,
> el detalle de hallazgos de seguridad pendientes ni inventarios de riesgo legal. Ese
> contexto operativo vive en notas privadas del mantenedor. **Si lo necesitas y no lo
> tienes, pídelo; no lo reconstruyas desde el historial de Git.** Ver §7.

---

## 1. Qué es

Plataforma académica personal de Raúl Dubón: publicaciones, series de textos, libros,
recursos, cómics, tableros de datos y un asistente de IA sobre ciencias sociales
latinoamericanas. Producción: <https://rauldubon.org>.

## 2. Stack

- **Web:** Next.js 16 (App Router, Turbopack) + React 19 + TypeScript, en Vercel. Node 24.
- **Estilos:** Tailwind CSS 4 (sin `tailwind.config`; tokens en `@theme` dentro de
  `app/globals.css`).
- **Datos:** PostgreSQL en Supabase vía Prisma. Almacenamiento en Supabase Storage.
- **Pagos:** PayPal Orders API v2 (redirección, sin SDK en el cliente) con webhooks firmados.
- **Correo:** Resend.
- **IA:** Cloudflare Worker `workers/sociologia/` con D1 (FTS5), KV, Workers AI
  (Llama 3.1 8B Instruct, modelo *no* de razonamiento) y Vectorize (embeddings
  multilingües). Modelo central en `workers/sociologia/src/config.ts` (`CHAT_MODEL`,
  `EMBEDDING_MODEL`).
- **Capa de entrada:** `proxy.ts` (antes *middleware*): CSP con nonce, filtro de bots y
  guardia de `/api/admin/*`.

Arquitectura con diagrama: [`docs/arquitectura.md`](docs/arquitectura.md).

## 3. Mapa del repositorio

```
app/            páginas y rutas de API (App Router)
components/     interfaz
lib/            lógica de dominio: acceso por tipo de contenido, series, SEO, pagos, correo, D1
prisma/         esquema (fuente de verdad del modelo)
pruebas/        pruebas del cobro, el acceso y el respaldo (contra el sitio compilado)
scripts/        restauración de un respaldo
migrations/sql/ migraciones versionadas (se aplican ANTES de desplegar el código que las usa)
workers/sociologia/   Worker de IA
docs/           arquitectura, decisiones, seguridad, proceso, diseños y playbooks
.github/        CI (tipos, compilación y pruebas; auditoría de dependencias; revisión asistida) y Dependabot
.agents/ .claude/skills/   skill de buenas prácticas web instalada (terceros, Apache-2.0)
```

## 4. Variables de entorno (solo nombres; los valores nunca van al repositorio)

Plantilla completa en [`.env.example`](.env.example).

| Grupo | Variables |
|---|---|
| Base de datos | `DATABASE_URL`, `DIRECT_URL` |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Admin | `ADMIN_PASSWORD`, `SESSION_SIGNING_SECRET` |
| Worker de IA | `WORKER_URL`, `D1_SYNC_SECRET` |
| Pagos | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, `PAYPAL_WEBHOOK_ID` |
| Correo | `RESEND_API_KEY`, `ADMIN_EMAIL`, `COPIA_AVISOS_EMAIL` y `RESEND_WEBHOOK_SECRET` (opcionales) |
| Operación | `NEXT_PUBLIC_APP_URL`, `HEALTH_TOKEN`, `CRON_SECRET` |

`SESSION_SIGNING_SECRET` y `D1_SYNC_SECRET` deben tener **el mismo valor en Vercel y en el
Worker**: son dos almacenes de secretos independientes y configurar uno no propaga al otro.
Si el panel de observabilidad muestra «No configurado», falta en Cloudflare; no es un
fallo del código.

## 5. Reglas técnicas (aprendidas, no negociables)

### Flujo de trabajo
1. **Una rama por sesión** y verifica la rama activa (`git branch --show-current`).
2. **No mezcles ni empujes a `main` sin OK explícito del usuario**: Vercel y Cloudflare
   despliegan solos. El Worker se redespliega cuando cambia `workers/sociologia/**`.
   **Junta los cambios y publica una vez**: cada publicación o redespliegue guarda otra copia (~84 MB) y el plan gratuito
   tiene tope. Por lo mismo, ninguna ruta declara `maxDuration`: el límite es uno solo, en `vercel.json` (decisión 43).
3. **Migraciones primero.** Si el código nuevo lee columnas nuevas, la migración SQL se
   aplica *antes* del despliegue. Escríbelas aditivas e idempotentes y ensáyalas dos
   veces en una base local.
4. **Nunca verifiques contra la base de producción para «previsualizar».** Las vistas
   previas de Vercel no tienen base de datos: usa PostgreSQL local, `prisma db push` y
   contenido público copiado.
5. **Actualiza la documentación** al cerrar la sesión.
5a. **`npm test` antes de publicar** (después de `npm run build`): recorre cobro, acceso, administración y respaldo contra
    una base local; se niega a correr si `DATABASE_URL` no es local. Si cambias una regla de cobro o de acceso, cambia
    su prueba en `pruebas/sitio.test.ts`. Vercel no despliega las ramas `claude/**` ni `dependabot/**`: la revisión es el
    flujo `pruebas` de GitHub.

### Seguridad y datos
6. **El precio y los permisos se deciden en el servidor**, nunca con datos del cliente.
7. **Toda página de administración que lea datos debe llamar `isAdminAuthorized()`**: el
   `proxy.ts` solo verifica la firma de la cookie, no su revocación.
8. **Checklist antes de exponer `Publicacion` en una ruta pública:** (a) `select` con lista
   blanca de campos, nunca `include` ni el modelo entero; (b) toda vista que imprima
   `contenido` (PDF, exportaciones, RSS, JSON-LD) aplica la misma regla de acceso que la
   página principal: `esPremium && !admin && !tieneAccesoComprado`; (c) `generateMetadata` no devuelve nada de un texto sin
   publicar (salvo a quien administra).
9. **El contenido de pago no se indexa para el asistente.** La regla vive en
   `lib/d1Sync.ts` (`esPremium` convierte *upsert* en *delete*); toda ruta nueva que
   sincronice debe pasar `esPremium`.
10. **Eventos de seguridad:** se registran con `registrarEvento()` desde `proxy.ts` (con
    `event.waitUntil`), que cifra la IP. No uses `fetch` a la propia app desde el servidor
    ni guardes IPs en claro.
11. **Valida ids con `/^[a-z0-9-]{1,50}$/i`, no como UUID**: Prisma genera CUID. Ya falló dos
    veces y la métrica quedó en cero sin errores visibles.
11a. **Toda ruta pública lee el JSON con `leerCuerpo()` (`lib/cuerpo.ts`)** y comprueba el tipo de cada campo; añádela a
    `CUERPOS` en las pruebas. El límite del asistente (5 al día por visitante) se cuenta en `/api/chat`, no en el Worker (decisión 48).
12. **Cookies:** `cookies().set()` solo es válido en *Route Handlers* y *Server Actions*,
    nunca al renderizar. Los enlaces `/leer/*` son *Route Handlers* que fijan la cookie
    **en la respuesta de redirección**. En Next 15+, `params` y `cookies()` son asíncronos.
13. **Los recursos HTML se sirven aislados:** la ruta `/api/recursos/[slug]/html` responde con
    CSP `sandbox` (origen opaco; permite scripts, formularios, abrir enlaces en otra pestaña y descargar) y el
    `<iframe>` lleva los mismos permisos, sin `allow-same-origin`. **No lo añadas**: scripts + mismo origen anulan el aislamiento.
    `proxy.ts` deja pasar esa ruta sin imponerle la CSP general para no pisar la suya.
    El recurso no contacta a terceros ni a la API del sitio: `lib/adaptarRecurso.ts` cambia al entregarlo las tipografías, fotos y
    librerías externas por copias de `public/estaticos/` y define su CSP. No abras dominios ahí: añade la copia.
    Consecuencia conocida: dentro del recurso `localStorage` no existe. **El juego** (`/juego`) usa el mismo
    aislamiento y guarda la partida con mensajes a `components/JuegoMarco.tsx`. La edición gratuita es un
    archivo de este repositorio (`lib/juego/`); **la completa nunca se sube aquí**: es un recurso de pago con el
    slug de `lib/juego.ts` y se publica o actualiza en `/admin/juego`, que valida el archivo y el precio
    (`lib/juegoCompleto.ts`).
14. **Los textos legales** (privacidad, términos) son **borradores** para revisión profesional;
    no afirmes que algo «ya cumple».

### Pagos y acceso
15. El webhook de PayPal es **idempotente** (tabla de eventos procesados) y discrimina por
    prefijo de `custom_id`: `contenido:`, `libro:`, `recurso:`, `dashboard:`, `donacion:` (sin prefijo =
    donación antigua). Un pago solo completa un pedido si la orden, la moneda y el monto son los de ese pedido y el
    dinero está cobrado, no en revisión (`correspondeA()` y `capturarOrdenPayPal(orden, precio)`; decisión 46). Al cambiar la forma de la petición a PayPal, revisa también la forma de la
    **respuesta**. El evento se anota **después** de aplicarlo y un fallo responde 500 para que PayPal lo
    reenvíe: lee primero y escribe al final. Las páginas de regreso (`/…/exito`, `/donar/gracias`) solo capturan
    la orden guardada en ese mismo pedido.
16. Cookies de acceso por contenido: `acc_`, `lib_`, `rec_`, `dash_` (+ 16 caracteres del
    id). Helpers de acceso en `lib/acceso*.ts` con patrón uniforme `tieneAcceso<X>()` /
    `setearCookieAcceso<X>()`.
17. Política de caducidad (constantes en `lib/accesoComun.ts`), **asimétrica a propósito**:
    libros = lectura y descarga; recursos y tableros = solo la descarga; artículos = solo la
    lectura. `expiraAccesoAt = null` significa pedido anterior a la política (acceso
    permanente). El botón «Reenviar enlace» del admin renueva la ventana. Los textos de los muros usan esas
    constantes: no escribas «acceso permanente» a mano.
18. Los cuatro muros de pago comparten `components/MuroPagoBase.tsx`.
19. El administrador ve siempre el contenido completo (barra azul informativa); para probar
    el muro, usa una ventana de incógnito.

### Contenido
20. **Series = base de datos y decisión del autor.** Un texto pertenece a una serie o a
    ninguna; **nada se asigna automáticamente**. `lib/series.ts` es lectura pública
    (series visibles con capítulos publicados); la escritura vive en `lib/seriesAdmin.ts` y
    en el campo `serie` de `PUT/POST` de publicaciones (`undefined` = no tocar, `null` =
    independiente, `{serieId, posicion?, …}` = sumar, `{nueva:{…}}` = crear y sumar). El
    editor solo envía `serie` si el autor tocó el bloque. Tras cualquier cambio, llama
    `invalidarCacheSeries()`.
21. **Tiempo de lectura:** siempre con `lib/lectura.ts` (texto completo sin imágenes
    Markdown); nunca con el resumen.
22. Importación desde Word: las imágenes se validan por *magic bytes* y se suben a
    Storage; SVG excluido por seguridad.

22a. **Los almacenes `libros` y `datos` son privados.** Nunca muestres `urlPdf`, `archivoUrl` ni `imagenPortada` tal como
    están en la base: portadas con `urlPortada()` (`lib/portada.ts`); archivos con `descargarDesdeBucket()` después
    de comprobar el acceso, o `enlaceTemporal()` si debe leerlos un servicio de fuera.

22b. **Títulos de Recursos:** se revisan y guardan juntos en `/admin/recursos/titulos`
    (`lib/propuestaRecursos.ts` trae propuestas; solo se escriben título y descripción, nunca el slug). Tras
    cambiar un recurso, `revalidateTag("recursos", { expire: 0 })`.

### Herramientas y compilación
23. **`agentRules: false`** en `next.config.mjs` (Next 16.4 añade por defecto un bloque a
    `AGENTS.md` en cada `next dev`); no quitar la opción.
24. **`exceljs` está en `serverExternalPackages`** y `package.json` fija un `override` de
    `unzipper`. Sin la externalización, Turbopack falla al empaquetar un `require` opcional.
25. **Tailwind 4 escanea todo el repo:** `app/globals.css` excluye `.agents` con
    `@source not`.
26. El Worker se valida con `cd workers/sociologia && npx tsc --noEmit` y, si se tocó,
    `npx wrangler deploy --dry-run`.
27. **El asistente recupera PASAJES.** `workers/sociologia/src/fragmentos.ts` corta cada texto
    (~1 300 caracteres) y `retrieval.ts` busca por texto (FTS5) y por vectores sobre la tabla
    `fragmentos`, fusionando con RRF. Las skills cortan cada fuente a 1 800 caracteres: ningún
    fragmento puede pasar de eso. `recuperarDocumentos` conserva su firma y cae al método por
    documento si algo falla. **Antes de tocar la recuperación o el modelo, mide** con
    `workers/sociologia/eval/` y no aceptes un cambio que baje el acierto de pasajes.
28. **Flujo de sincronización del asistente:** publicar/editar → `/sync` guarda el texto completo y
    rehace los fragmentos solo si el texto cambió (los gigantes, >150 fragmentos, los difiere);
    después `/admin/embed-backfill` llama a `/embed` en bucle (fragmenta lo que falte y vectoriza lo
    pendiente) hasta «completo». El índice vectorial nuevo es `VECTORIZE_FRAG`.
29. `extraerRespuestaIA` acepta `{response}` y el formato OpenAI (`choices[0].message.content`) y
    descarta `<think>`. Al cambiar de modelo, pruébalo antes con el banco de evaluación.

### Datos personales y privacidad
30. **Nunca se guarda texto de una conversación con el asistente sin consentimiento expreso.** 👍/👎 solo
    suma un contador anónimo; guardar pregunta y respuesta (aporte) exige `acepto === true`, comprobado
    en `app/api/chat/feedback/route.ts` **y** en `workers/sociologia/src/feedback.ts`. Se guarda con la
    versión del aviso aceptada. Sin IP ni identidad; caduca (`RETENCION_APORTES_DIAS`, en dos sitios que
    deben coincidir); se borra con un código. Los aportes son solo para revisión humana.
31. **Ninguna IP ni correo en claro en tablas o claves.** Usa `huella()` (`lib/huella.ts`, HMAC con
    secreto). Todo dato con plazo de conservación debe tener quien lo borre: `limpiarDatosVencidos()`
    (cron diario + oportunista). Comprueba que *alguien la llama*.
32. **`AVISO_VERSION` (`lib/privacidadConfig.ts`) se sube cuando cambia algo sustancial en `/privacidad`.**
    Todo formulario nuevo que recoja datos personales lleva `<AvisoRecoleccion />`. Los textos legales
    siguen siendo borradores (regla 14). Detalle en [`docs/privacidad-y-datos.md`](docs/privacidad-y-datos.md).
32a. **La única dirección que ve el público es `CORREO_CONTACTO` (`lib/contacto.ts`)**, un buzón de Resend; también es
    el remitente (`REMITENTE`) y el «responder a» de todos los correos del sitio. `ADMIN_EMAIL` es interna: no la muestres en ninguna página.
    Cuando entra un mensaje, Resend llama a `/api/correo/entrante` (firma obligatoria) y el sitio avisa a `ADMIN_EMAIL` con
    remitente y asunto, **nunca con el mensaje**. Conserva el tope diario y el descarte de los correos del propio sitio
    (`esCorreoDelSitio`): sin eso, el sitio podría avisarse a sí mismo sin fin y agotar el cupo de correos.
    **El teléfono del autor no se publica en ninguna parte**, y del domicilio solo la localidad (`DOMICILIO_PUBLICO`).
33. **`WORKER_URL` solo viene de la variable de entorno** (`lib/workerUrl.ts`); no hay URL de respaldo en el
    código. Sin ella el asistente responde «no disponible». `/admin/configuracion` muestra qué variables
    existen (solo ✔/✘, nunca valores).

### Boletín y mantenimiento
34. **El aviso a suscriptores lo envía un solo módulo: `lib/notificaciones.ts`.** Sale solo al publicar un
    texto **por primera vez** (casilla marcada por defecto en el editor; la API acepta `notificar: false`) y
    una sola vez por texto: antes de enviar reserva una fila en `EmailEnvio` ligada al `publicacionId`. El
    botón manual del editor reenvía a propósito (`forzar`). Solo a suscriptores `ACTIVE`; nunca se guarda a
    quién se escribió. Quien administra recibe **una** copia por aviso con el resultado
    (`COPIA_AVISOS_EMAIL`, o `ADMIN_EMAIL` si falta). Resend (plan gratuito) tiene tope diario (`TOPE_DIARIO_RESEND`) y aquí no mide
    aperturas. Cualquier ruta nueva que publique textos debe pasar por este módulo, no enviar por su cuenta.
    Una **serie nueva** se avisa con `notificarNuevaSerie` (un solo correo por persona, botón en
    `/admin/series`, reservado en `EmailEnvio.serieId`): al subir sus capítulos, desmarca el aviso de cada
    texto para no mandar un correo por capítulo.
35. **Variable de entorno nueva → entrada en `lib/configEstado.ts`** (con `etiqueta`, `paraQue`, `siFalta`, y
    `esCorreo` si es una dirección: se lee con `correoDeVariable()`, que descarta lo que no sea un correo);
    **modelo nuevo → entrada en `lib/tablasInfo.ts`** y en [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md).
    `/admin/configuracion` («Estado del sitio») marca lo que falte. Todo dato con plazo de conservación entra
    en `limpiarDatosVencidos()` (hoy: correos sin confirmar 30 días, sesiones vencidas 7, webhooks 90). El respaldo
    (`lib/respaldo.ts`) toma las tablas del esquema: un modelo nuevo entra solo; si no debe copiarse, va en
    `TABLAS_SIN_RESPALDO`. Un almacén nuevo se añade a `PARTES`.
36. **El panel no calcula «cuánto falta para pagar Vercel».** Vercel cobra por uso (datos, peticiones,
    funciones), no por visitas; ese dato solo está en su cuenta. No reintroduzcas porcentajes ni precios
    fijos de planes ajenos: cambian y se quedan desactualizados. Revisión mensual:
    [`docs/operacion/revision-mensual.md`](docs/operacion/revision-mensual.md).
36a. **Toda descarga de un archivo se anota con `registrarDescarga()` (`lib/descargas.ts`)**, después de comprobar el acceso.
    En el panel, «descarga» = `desdeEnlace = true` (salió de un enlace del sitio); las directas o automáticas y las anteriores
    a la medición (`null`) solo se ven aparte, en «Qué se ha descargado». No vuelvas a contar un PDF por abrir su página.
    El número público de un libro usa `DESCARGAS_PUBLICAS` (sin las directas, con las anteriores).

### Enlaces externos y libros
37. **Los enlaces de compra y los perfiles sociales son `<a href>` directos, nunca una ruta propia que
    redirija** (`/ir/…`, `/go/…`): Search Console cuenta cada URL propia que responde 3xx como «Página con
    redirección». El enlace del libro vive en `Serie.amazonUrl` y se valida con `lib/enlaceLibro.ts` (solo
    Amazon, forma `/dp/ASIN`); si lleva `tag=` (afiliado) va con `rel="sponsored"` y nota visible. Los
    perfiles del autor (LinkedIn, Facebook, YouTube) están en `lib/autor.ts`, de donde salen el pie de
    página, la tarjeta del autor y el `sameAs` de los datos estructurados. El QR se dibuja en servidor con
    `components/CodigoQR.tsx` (`uqr`); no uses servicios externos de QR.
38. **Un libro por capítulos se carga con `/admin/series/importar`, no texto por texto.** Se suben los
    `.docx` (se convierten de a uno con `lib/docxAMarkdown.ts`: rótulo y título salen del propio documento,
    las notas al pie pasan a notas de GFM `[^n]` y se repara un Word con llamadas a nota dañadas), se revisan
    y se crean como **borradores**. Después, en `/admin/series`: «Publicar borradores» (no avisa a nadie) y,
    por último, «Avisar a suscriptores» (un solo correo, regla 34). Publicar capítulo a capítulo desde el
    editor con el aviso marcado mandaría un correo por capítulo. Al publicar se sincroniza el asistente en
    segundo plano; después ejecuta `/admin/embed-backfill` (regla 28). Las notas al pie se muestran con
    `OPCIONES_NOTAS_AL_PIE` (`lib/markdownSeguro.ts`) en el artículo y en la vista PDF, que ahora usa
    `remark-gfm`. Un texto admite hasta 100 000 caracteres.

### Infografías
39. **Son cómics con `tipo = "infografia"`** (`lib/infografias.ts`) y viven en `/comics`; no abras otra sección. Toda consulta
    pública de `Comic` filtra con `comicVisible()` (publicado, con imagen principal y sin fecha pendiente); si el resultado
    queda en caché, compara la fecha al mostrarlo. Tras cambiar un cómic, `revalidateTag("comics", { expire: 0 })`. Se cargan en
    `/admin/comics/infografias`. No se avisan por correo. `publicarAt` es opcional (sin ella se ve al tener imagen); al cargar
    textos, `undefined` no toca la fecha y `null` la quita. La imagen principal es la página de `orden` 1; el boletín largo es la
    página con `caption = BOLETIN` (`orden` 2) de la **misma** infografía: no le abras página propia ni la cuentes como principal.
    **El `numero` no se repite entre series:** el panel empareja cada imagen por el número de su nombre y reemplaza la anterior.
    La Serie I usa del 1 al 52 y la Serie II del 53 al 104 (N.º de la serie + 52); una serie nueva sigue desde 105.

### Hacia un servidor propio (meta: finales de 2027)
40. **No añadas funciones exclusivas de Supabase o de Vercel** si hay una forma estándar: base con Prisma y SQL normal, archivos
    a través de `lib/supabase-admin.ts`. Inventario y orden en [`docs/diseno/servidor-propio.md`](docs/diseno/servidor-propio.md).

## 6. Comandos

```bash
git log --oneline -10 && git status
npx tsc --noEmit                                   # tipos del sitio
cd workers/sociologia && npx tsc --noEmit          # tipos del Worker
npm run build                                      # compilación (necesita DATABASE_URL local)
npm test                                           # pruebas (después de compilar; solo base local)
npx prisma validate                                # esquema
```

## 7. Higiene del repositorio público (qué NO escribir aquí)

Al documentar o comentar código, **no** incluyas:

- Valores de secretos, tokens, ni identificadores de cuentas o recursos de infraestructura
  (proyectos, bases de datos, espacios de nombres, despliegues).
- Descripciones de debilidades **abiertas** o de cómo explotarlas; los informes de
  auditoría y los pendientes de seguridad se gestionan en privado. Se documentan los
  **principios** y las **lecciones**, no el detalle.
- Inventarios de riesgo legal (por ejemplo, el origen de textos de terceros).
- Datos personales de terceros.

Si encuentras algo así ya publicado, **no lo repitas**: avisa al mantenedor. Notar que
sanear el árbol no borra el historial de Git.

## 8. Documentación

| Documento | Para qué |
|---|---|
| [`docs/arquitectura.md`](docs/arquitectura.md) | Componentes, flujos y hoja de ruta |
| [`docs/decisiones.md`](docs/decisiones.md) | Decisiones de diseño con su porqué |
| [`docs/seguridad.md`](docs/seguridad.md) | Postura y prácticas de seguridad |
| [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md) | Qué guarda cada tabla y qué código la usa |
| [`docs/privacidad-y-datos.md`](docs/privacidad-y-datos.md) | Datos personales, plazos de conservación y consentimiento |
| [`docs/proceso-con-ia.md`](docs/proceso-con-ia.md) | Cómo se construyó con IA |
| [`docs/diseno/`](docs/diseno) | Diseños aún no implementados |
| [`docs/editorial/`](docs/editorial) | Plan de crecimiento y propuestas editoriales |
| [`docs/operacion/`](docs/operacion) | Playbooks (actualización de dependencias) y revisión mensual de mantenimiento |
| [`SECURITY.md`](SECURITY.md) | Cómo reportar una vulnerabilidad |
