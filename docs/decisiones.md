# Decisiones de diseño

Registro breve de las decisiones que más pesaron, con el *porqué* y lo que costaron.
Formato: **contexto → decisión → consecuencia**. Incluye las que hubo que revertir: son
las más instructivas.

---

### 1. El navegador no habla con el Worker de IA
- **Contexto:** la primera versión del chat llamaba al Worker desde el navegador, con su
  dirección visible en el código del cliente.
- **Decisión:** una ruta del servidor (`/api/chat`) hace de intermediaria: valida la
  entrada, limita la frecuencia y pone un tiempo máximo.
- **Consecuencia:** el Worker deja de ser un destino directo para el visitante y la
  política de seguridad del navegador se cierra más. Cuesta un salto extra de red.

### 2. Modelo de chat: «instruct», no «de razonamiento» (decisión revertida)
- **Contexto:** se migró el chat a un modelo más grande y de razonamiento.
- **Qué pasó:** ese tipo de modelo gasta su presupuesto de tokens «pensando» y devolvía la
  respuesta vacía; el chat dejó de funcionar en producción.
- **Decisión:** volver a un modelo *instruct* pequeño y barato, y centralizar la lectura
  de la respuesta en un único ayudante que tolera formatos alternativos.
- **Lección:** antes de cambiar de modelo, comprobar de qué tipo es y cómo se consume su
  salida.

### 3. Recuperación híbrida (léxica + semántica) con embeddings multilingües
- **Contexto:** la búsqueda devolvía ruido para consultas simples, y los embeddings eran de
  un modelo en inglés sobre texto en español.
- **Decisión:** combinar FTS5, coincidencia por palabras y Vectorize; pasar a un modelo de
  embeddings multilingüe; priorizar los documentos que aparecen por varias vías.
- **Consecuencia:** mejor precisión; hay que re-vectorizar el corpus al cambiar de modelo.

### 4. El asistente responde «no tengo información» antes que improvisar
- **Contexto:** ante una pregunta fuera del corpus, el modelo armaba un panorama general
  con fuentes irrelevantes.
- **Decisión:** regla explícita en las instrucciones de cada skill, más un
  post-proceso que colapsa la respuesta cuando la evidencia es insuficiente.
- **Consecuencia:** respuestas más cortas y honestas; a veces el visitante recibe un «no sé».

### 5. Corpus del asistente por lista blanca (opt-in)
- **Contexto:** el corpus mezclaba contenido propio con textos de terceros de estatus de
  derechos no verificado.
- **Decisión:** el asistente solo puede recuperar contenido propio o verificado como de
  uso libre; lo demás queda fuera aunque siga almacenado. Se prefiere permitir lo
  verificado a intentar bloquear lo ajeno.
- **Consecuencia:** el corpus útil es menor, pero el riesgo legal baja de forma clara.

### 6. El contenido de pago nunca se indexa para el asistente
- **Decisión:** al sincronizar con D1, un artículo de pago se convierte en *borrado*
  (también purga lo que hubiera). Cualquier ruta que sincronice debe indicar si el
  artículo es de pago.
- **Consecuencia:** el asistente nunca puede citar gratis lo que se vende.

### 7. Pagos por redirección con webhook firmado e idempotente
- **Decisión:** PayPal Orders API v2 sin SDK en el cliente; el precio sale de la base de
  datos; el webhook verifica la firma y se procesa una sola vez por evento.
- **Lección:** al cambiar la *forma de la petición* a PayPal cambió también la *forma de la
  respuesta* (el enlace de aprobación cambió de nombre) y las compras fallaron unos
  minutos en producción. Al tocar una petición externa, revisar también su respuesta.

### 8. Los enlaces mágicos son *Route Handlers*
- **Contexto:** guardar una cookie mientras se renderiza una página no es válido en
  Next.js y provocaba error 500.
- **Decisión:** los enlaces de acceso validan el token, fijan la cookie **en la respuesta de
  redirección** y redirigen; las páginas solo leen cookies.

### 9. Acceso de pago con caducidad, asimétrica según el contenido
- **Decisión:** libros: la ventana de acceso y el tope de descargas rigen todo. Recursos y
  tableros: la lectura en pantalla es permanente, solo la descarga del archivo caduca.
  Artículos: solo caduca la lectura (no hay archivo).
- **Consecuencia:** desalienta recompartir sin castigar al comprador legítimo; el botón
  «reenviar enlace» del admin renueva la ventana.

### 10. Series en la base de datos, decididas por el autor
- **Contexto:** al principio las series eran una lista fija en el código.
- **Decisión:** pasar a tabla propia, con editor y panel. Un texto pertenece a una serie o
  a ninguna; **el sistema sugiere pero nunca asigna**.
- **Consecuencia:** hay que migrar el esquema antes de desplegar; la migración es aditiva
  e idempotente para que el orden no sea un riesgo.

### 11. Acceso a datos solo desde el servidor, con RLS activo y sin políticas públicas
- **Decisión:** todas las tablas tienen seguridad por fila activada y ninguna política
  abierta; la aplicación accede con una conexión de servidor. La clave pública del
  navegador no puede leer ni escribir nada.
- **Consecuencia:** una clave pública filtrada no abre datos.

### 12. Vista previa local con datos reales, nunca contra producción
- **Contexto:** las vistas previas de Vercel no tienen base de datos.
- **Decisión:** probar con PostgreSQL local, esquema por `prisma db push` y contenido
  público copiado; las migraciones se ensayan ahí (dos veces, para verificar que son
  idempotentes) antes de tocar producción.

### 13. Recursos HTML aislados por origen opaco
- **Contexto:** el HTML interactivo se servía desde el mismo origen del sitio dentro de un
  `<iframe>` con `allow-scripts` y `allow-same-origin`. Esa combinación anula el sandbox: el
  recurso podía leer el sitio y llamar a sus rutas con la sesión de quien lo veía.
- **Decisión:** quitar `allow-same-origin` y, además, servir el HTML con CSP `sandbox` (así
  también protege si se abre la URL suelta). El proxy no debe pisar esa cabecera.
- **Consecuencia:** dentro del recurso no hay `localStorage` (dos recursos dejan de recordar
  su progreso entre visitas). Si hiciera falta persistencia, la vía correcta es servirlos
  desde un subdominio aparte, no reabrir el permiso.
- **Ventanas y descargas (22-12-2026):** el aislamiento también impedía abrir las fuentes que citan los
  recursos y descargar lo que ellos mismos generan: el visitante pulsaba y no pasaba nada. Se añadieron
  `allow-popups`, `allow-popups-to-escape-sandbox` y `allow-downloads`, iguales en la cabecera y en el
  `<iframe>`. El origen sigue siendo opaco: se comprobó que el recurso no puede leer cookies, la página que lo
  contiene ni `localStorage`, ni navegar la ventana superior.

### 14. Identificadores: validar contra el formato real, no contra uno supuesto
- **Qué pasó:** dos rutas validaban ids como UUID cuando Prisma genera CUID. Ambas
  rechazaban todo en silencio y las métricas quedaron en cero sin que nada fallara a la vista.
- **Lección:** validar contra el formato real y no tragarse los errores del registro de métricas.

### 15. El asistente recibe PASAJES, no el inicio de cada texto
- **Contexto:** los artículos miden ~30 000 caracteres de media y al modelo solo se le daban los
  primeros 2 200 de cada uno. Si la pregunta trataba del capítulo 8, veía la introducción.
- **Medición:** con 28 preguntas sobre pasajes profundos, la frase con la respuesta llegaba al
  modelo en 3 casos (11 %); con pasajes, en 26 (93 %). El texto correcto ya aparecía antes: lo que
  fallaba era *qué parte* se mostraba.
- **Decisión:** fragmentar cada texto (~1 300 caracteres, respetando párrafos), buscar por texto y
  por vectores sobre los fragmentos, fusionar con Reciprocal Rank Fusion y dar variedad (máx. 2
  pasajes por texto, más si un texto domina). El método por documento queda como respaldo.
- **Consecuencia:** más trabajo al publicar (fragmentar) y un índice vectorial nuevo; el contexto que
  se paga por consulta no sube. Dos preguntas siguen fallando (un texto con ~40 pasajes casi iguales).

### 16. No se cambia de modelo sin evidencia (y el parseo no depende de un formato)
- **Contexto:** hay modelos más grandes disponibles, pero ya hubo un cambio de modelo que rompió el
  chat (ver decisión 2).
- **Medición:** con el pasaje correcto, el modelo actual responde con fidelidad y admite que no sabe
  fuera del corpus; los grandes dan matices algo más ricos, no una mejora decisiva, a cambio de
  costo y latencia.
- **Decisión:** mantener el modelo actual; revisar cuando haya más preguntas y retroalimentación real.
  Además, el extractor de respuestas acepta ahora el formato OpenAI (`choices[0].message.content`) y
  descarta el razonamiento, para que un cambio futuro no deje el chat en blanco.

### 17. La retroalimentación del asistente es una oferta, no una condición
- **Contexto:** para mejorar el asistente hacen falta ejemplos reales, pero el aviso prometía que
  las preguntas no se guardan.
- **Decisión:** dos niveles. 👍/👎 solo suma un contador anónimo. Guardar la pregunta y la respuesta
  requiere una casilla marcada por la persona, sin premarcar, verificada en el servidor y en el
  Worker; se guarda con la versión del aviso aceptada (prueba del consentimiento), sin IP ni
  identidad, con caducidad (180 días), con redacción automática de correos/teléfonos y con un
  código para borrarlo al instante.
- **Consecuencia:** menos datos que con un registro «por defecto» y un mecanismo de revocación
  inmediato. A cambio, solo llegan ejemplos de quien quiere colaborar (hay sesgo de muestra).

### 18. Las IP y los correos no se guardan en claro: huellas con clave y plazos que se cumplen
- **Contexto:** los límites de uso y los registros de seguridad necesitan una clave por visitante
  (su IP) o por comprador (su correo), pero no hace falta conservar ese dato en claro.
- **Decisión:** una única función `huella()` (HMAC con un secreto del servidor, separada por
  «dominio» de uso) para todo lo que necesite un seudónimo; y una limpieza (`limpiarDatosVencidos`)
  desde el cron diario y de forma oportunista, de modo que el plazo se cumpla aunque el cron falle.
- **Lección:** un hash sin clave de una IPv4 se invierte probando las 2³² posibilidades; y un
  plazo de conservación escrito en un comentario no es un plazo hasta que algo lo ejecuta.
  Conviene *comprobar que alguien llama* a la limpieza, no solo que existe.

### 19. La URL del Worker no tiene valor de respaldo en el código
- **Contexto:** cinco archivos llevaban una URL fija por si faltaba la variable de entorno.
- **Decisión:** un solo ayudante (`lib/workerUrl.ts`) que lee únicamente la variable; si falta,
  cada función degrada con un aviso claro (el chat dice «no disponible»; la sincronización
  devuelve false; el chequeo de salud marca el Worker como caído). Una página de administración
  muestra qué variables existen (solo ✔/✘, nunca valores).
- **Consecuencia:** el repositorio público no lleva ningún identificador de la infraestructura, y
  una variable ausente se ve en seguida en lugar de quedar tapada por un valor por defecto.

### 20. El aviso de privacidad se escribe desde la ley y se coloca donde se recogen los datos
- **Contexto:** el aviso era un texto general y los formularios no lo mencionaban.
- **Decisión:** reescribirlo con el contenido mínimo que pide la ley (finalidades, plazos,
  derechos y cómo ejercerlos, proveedores y transferencia fuera del país, cookies, brechas), en
  lenguaje corto y claro, y poner un aviso breve con enlace en cada formulario.
- **Consecuencia:** más texto que mantener y una versión (`AVISO_VERSION`) que hay que subir al
  cambiarlo. Sigue siendo un borrador hasta que lo revise una persona profesional del derecho.

### 21. El aviso a suscriptores sale solo al publicar, y una vez por texto
- **Contexto:** el aviso de «nuevo texto» dependía de un botón en el editor. En la práctica se
  usó dos veces en seis meses, así que quien se suscribía casi nunca recibía nada y nada lo
  advertía.
- **Decisión:** un único módulo (`lib/notificaciones.ts`) envía el aviso. Se dispara solo cuando
  un texto se publica **por primera vez** (casilla marcada por defecto en el editor; la API acepta
  `notificar: false`). Antes de enviar se reserva una fila en `EmailEnvio` ligada al texto, de modo
  que editar y guardar de nuevo no reenvía; el botón manual reenvía a propósito (`forzar`). El envío
  corre después de responder (`after()`), para no hacer esperar al editor.
- **Consecuencia:** hay que aplicar la migración de `EmailEnvio` (`totalFallidos`, `origen`) antes
  de desplegar. Un aviso consume un correo por suscriptor activo y el plan gratuito de Resend
  tiene tope diario (100 al día cuando se escribió esto): con una lista grande hay que pasar a
  un plan de pago o repartir los envíos. Resend no mide aperturas en este dominio (tracking
  desactivado por privacidad), así que solo se sabe si el correo se entregó.
- **Copia al administrador:** cada aviso termina con UN correo de copia (no una por suscriptor) con
  cuántos salieron y cuántos fallaron, a `COPIA_AVISOS_EMAIL` o, si falta, a `ADMIN_EMAIL`. Una por
  suscriptor multiplicaría el ruido y reenviaría a otra bandeja el enlace de baja personal de cada uno.
- **Lección:** una función que depende de que alguien se acuerde de pulsar un botón no es una
  función, es una intención. Y una tabla que se escribe pero nadie lee tampoco informa de nada.

### 22. La pantalla de configuración se escribe para quien administra, no para quien programa
- **Contexto:** `/admin/configuracion` listaba nombres de variables de entorno con ✔/✘, sin
  explicar qué eran ni qué pasaba si faltaban; el aviso de «privacidad: falta» no se entendía.
- **Decisión:** convertirla en «Estado del sitio»: servicios comprobados en vivo, lo que falta con
  su explicación en lenguaje llano, y el inventario de tablas con su tamaño (`lib/tablasInfo.ts`).
  Se añade una comprobación del webhook de PayPal: pagos completados sin ningún aviso recibido.
- **Consecuencia:** cada variable nueva debe llevar `etiqueta`, `paraQue` y `siFalta` en
  `lib/configEstado.ts`, y cada tabla nueva su entrada en `lib/tablasInfo.ts` (la pantalla marca
  las que falten).

### 23. El panel no calcula «cuánto falta para pagar Vercel»
- **Contexto:** el «Asesor de Costos» comparaba las visitas propias con un límite de «100 000
  vistas/mes» y sugería comprar un dominio. Vercel no cobra por visitas, y el dominio ya existía.
- **Decisión:** retirar el porcentaje y los precios fijos; mostrar la tendencia mensual de visitas
  propias (útil para saber cuándo mirar) y decir con claridad que el uso real —datos transferidos,
  peticiones, funciones— solo se ve en la cuenta de Vercel.
- **Consecuencia:** menos «precisión» aparente, pero ninguna cifra inventada. Leer el uso real
  desde el panel exigiría un token de Vercel; queda como mejora opcional.

### 24. Los libros de Amazon se promueven con enlaces directos, y las series se avisan de una vez
- **Contexto:** el autor publicó sus libros completos en Amazon y quiere darles salida desde la
  web (sus series por capítulos) sin que Google Search Console siga marcando páginas con
  redirecciones. El texto de `lib/autor.ts` decía «sin enlaces externos por indexación».
- **Decisión:** (1) El enlace de compra vive en la serie (`Serie.amazonUrl`), se valida en
  `lib/enlaceLibro.ts` (solo hosts de Amazon, forma canónica `/dp/ASIN`) y se pinta como un `<a>`
  externo normal. **No** se crea ninguna ruta propia tipo `/ir/…` que redirija: cada una sería una
  URL del sitio que responde 3xx y Search Console la contaría como «Página con redirección». Un
  enlace saliente no crea URL nueva en este sitio, así que no afecta a la indexación. (2) El QR
  se dibuja en el servidor (`components/CodigoQR.tsx`, librería `uqr`, sin dependencias) y apunta
  directo a Amazon; solo se muestra en pantallas grandes, porque en un celular basta tocar el
  botón. (3) Una serie nueva se avisa con **un solo correo** (`notificarNuevaSerie`), desde un
  botón en `/admin/series`, nunca automáticamente.
- **Consecuencia:** no hay medición de clics en el sitio (medirlos exigiría pasar por un redirector,
  justo lo que se evita); las ventas se ven en el panel de Amazon. Al subir los capítulos de una
  serie nueva hay que desmarcar el aviso automático de cada texto, o los suscriptores recibirían un
  correo por capítulo y el tope diario de Resend se agotaría. Si el enlace lleva `tag=` (Amazon
  Associates) se marca `rel="sponsored"` y se muestra una nota de afiliado.

### 25. Las series largas se importan de una vez, como borradores, y se publican y avisan por separado
- **Contexto:** el importador de Word era de un solo artículo: sacaba el título del *nombre del
  archivo*, dejaba las notas al pie como enlaces `#footnote-N` a destinos que no existen, y se caía
  con un Word cuyas llamadas a nota venían dañadas (`w:id="[object Object]"`, un fallo de la
  herramienta que lo generó). Cargar un libro de 13 capítulos así exigía 13 pasos manuales y,
  publicando desde el editor con el aviso marcado, 13 correos por suscriptor.
- **Decisión:** `lib/docxAMarkdown.ts` es el único conversor (lo usan el importador de un artículo y el
  de series): repara las llamadas dañadas solo si coinciden una a una con notas sin llamada (si no,
  informa y no adivina) y pasa las notas a GFM, que `remark-gfm` ya muestra con ida y vuelta. La
  pantalla `/admin/series/importar` convierte cada archivo por separado (ninguna petición se acerca al
  límite de 4,5 MB de Vercel), propone rótulo, título, resumen, dirección y orden **a partir del texto del
  autor**, deja editarlo todo y crea **borradores**. Publicar (`/api/admin/series/[id]/publicar`) y
  avisar (`notificarNuevaSerie`) son botones aparte en `/admin/series`.
- **Consecuencia:** hay tres pasos explícitos (importar, publicar, avisar) en vez de uno, a propósito:
  el autor revisa antes de que nada sea público y se manda un solo correo. Publicar separa las fechas
  un segundo para que en las listas por fecha salga primero el primer capítulo; la portada («Recientes»)
  no excluye capítulos de serie, así que un libro entero publicado de golpe la ocupa. La vista PDF ganó
  `remark-gfm` (para las notas), de modo que ahora también imprime tablas.

### 26. El juego se publica como los libros: presentación abierta, edición gratuita y compra de la completa
- **Contexto:** «Observatorio: los tres clásicos» es un juego en un solo archivo HTML con scripts propios.
  Copiarlo a `public/` no sirve (la CSP general bloquea sus scripts) y mostrarlo como recurso normal deja
  la partida sin guardar, porque el marco aislado no tiene `localStorage`. Este repositorio es público, así
  que la edición de pago no puede vivir en él.
- **Decisión:** `/juego` presenta el juego. La gratuita (`lib/juego/observatorio-gratis.html`) se sirve en
  `/juego/jugar` con `sandbox` y una política más estricta que la de los recursos: sin red. La completa es un
  recurso de pago normal, con el slug fijo de `lib/juego.ts`; se reutilizan el pago, la cookie de acceso y la
  ruta que ya la protege. No hay tablas ni columnas nuevas. `components/JuegoMarco.tsx` abre el juego a pantalla
  completa y le guarda la partida con `postMessage`: solo atiende a su propio marco y acepta dos claves con tope
  de tamaño.
- **Consecuencia:** el aislamiento se conserva y el avance de la gratuita continúa en la completa, en el mismo
  navegador. Si el recurso de pago no existe o no tiene precio, `/juego` dice que todavía no está a la venta.
  Para actualizar la gratuita se reemplaza el archivo y se despliega; la completa se publica y se actualiza
  desde `/admin/juego`.
- **`/admin/juego` (22-12-2026):** antes había que crear el recurso a mano con un título exacto y acordarse de
  marcarlo como de pago; un descuido lo dejaba gratis. Ahora la persona solo elige el archivo y escribe el
  precio. El servidor pone título, slug, «de pago» y «publicado», y rechaza precios menores de 1 USD.
  `lib/juegoCompleto.ts` reconoce la edición por lo que el propio archivo declara (`edicion.id` y que traiga
  todos los lugares de su Atlas), sin copiar aquí contenido de pago. Las rutas de `/admin/recursos` tampoco
  aceptan crear ese recurso ni dejarlo gratis. Al actualizar no se tocan título ni descripción.

### 27. Los títulos de Recursos se proponen en el código y los guarda el autor
- **Contexto:** varios recursos se subieron con el nombre del archivo como título. Corregirlos uno por uno en
  el editor obliga a reenviar el HTML entero cada vez, y ningún cambio de contenido debe hacerse sin el autor.
- **Decisión:** `lib/propuestaRecursos.ts` guarda cada propuesta junto al texto que reemplaza, y
  `/admin/recursos/titulos` la muestra editable al lado de lo que hay ahora. Nada se escribe hasta pulsar
  «Guardar». La ruta solo toca `titulo` y `descripcion`, todos o ninguno; el slug nunca cambia.
- **Consecuencia:** si el autor ya cambió un texto, la propuesta deja de aplicarse a ese texto y manda el suyo.
  La pantalla sirve después para revisar todos los títulos juntos, con o sin propuesta.

### 28. Lo que promete el muro de pago sale de las constantes que lo aplican
- **Contexto:** los plazos de acceso cambiaron (regla 17 de `CLAUDE.md`) y los textos de compra no.
- **Decisión:** los cuatro muros escriben los días y el número de descargas con `VENTANA_ACCESO_DIAS` y
  `LIMITE_DESCARGAS` (`lib/accesoComun.ts`). Si cambia la política, cambia el texto.
- **Además:** quien abre un enlace de compra inválido o con el pago sin confirmar llega al listado con un aviso
  que le dice qué hacer (`components/AvisoEnlaceInvalido.tsx`).

### 29. Los recursos HTML no contactan a terceros: el sitio sirve lo que necesitan
- **Contexto:** casi todos los recursos piden tipografías a Google, cuatro generan imágenes con una librería de
  un CDN y uno usa fotos de Unsplash. La política del sitio lo bloquea, así que se veían sin su diseño.
- **Alternativas:** permitir esos sitios (envía la IP de quien lee a terceros y obliga a cambiar el aviso de
  privacidad) o incrustar todo en cada archivo (hay que reescribir los archivos, pesan mucho más y el siguiente
  que se suba vuelve a fallar).
- **Decisión:** `lib/adaptarRecurso.ts` cambia esas direcciones al entregar el recurso. El archivo guardado no
  se toca. Las tipografías (licencia OFL) y la librería de captura (MIT) están en `public/estaticos/`; las fotos
  pasan por el optimizador de imágenes, que solo admite las de `lib/fotosRecursos.json`, una por una.
- **Consecuencia:** la política del recurso pasó de `'self'` a una lista de carpetas: no alcanza las rutas ni la
  API del sitio. Un recurso nuevo con otra familia tipográfica usa la del sistema hasta añadirla (hoja en
  `public/estaticos/fuentes/` y nombre en `FUENTES`).
- **Detalle:** html2canvas necesita un marco del mismo origen y no funciona con el aislamiento; `captura.js`
  atiende la misma llamada con html-to-image.

### 30. Los archivos de libros y tableros viven en almacenes privados
- **Contexto:** la compra se comprueba en el servidor, que entrega el archivo; el almacén debe exigir lo mismo.
- **Decisión:** los almacenes `libros` y `datos` son privados. El servidor lee con su clave; las portadas salen
  por `/portadas/[archivo]` (solo imágenes de esa carpeta) y el visor de Office recibe un enlace firmado que
  vence en una hora. La base sigue guardando la dirección original, que identifica al archivo pero no lo abre.
- **Consecuencia:** toda portada se muestra con `urlPortada()` o `portadaAbsoluta()` (`lib/portada.ts`), nunca con
  el valor de la base. El almacén `comics` sigue público: ahí solo hay imágenes de contenido abierto.

### 31. En la portada, cada serie ocupa un solo lugar en lo más reciente
- **Contexto:** al publicar un libro por capítulos, los seis lugares eran del mismo libro.
- **Decisión:** de cada serie entra solo su texto más nuevo. El orden sigue siendo por fecha.

### 32. Pruebas contra el sitio compilado, con servicios de mentira
- **Contexto:** el cobro y el acceso no tenían pruebas, y un error ahí cuesta dinero o regala contenido.
- **Decisión:** `npm test` arranca el sitio ya compilado y le habla por HTTP, como un navegador: pasa por `proxy.ts`,
  las rutas y las páginas. La base es local, en un esquema que se crea y se borra solo. PayPal, Resend y el
  almacén son de mentira y cualquier otra salida a Internet se bloquea (`pruebas/sin-internet.cjs`).
- **Por qué no pruebas unitarias con imitaciones:** los fallos que ya hubo (cookies al renderizar, un aviso que no
  completa el pedido, una vista de impresión sin muro) estaban en cómo se unen las piezas.
- **Consecuencia:** hay que compilar antes. El flujo `pruebas` de GitHub lo corre en cada cambio. Una ruta nueva
  en `app/api/admin` entra sola en la prueba que exige sesión.

### 33. Sin vistas previas de Vercel en las ramas de trabajo
- **Contexto:** cada subida a una rama creaba un despliegue que nadie podía usar (no tienen base de datos) y
  gastaba la cuota de almacenamiento de funciones.
- **Decisión:** `vercel.json` apaga los despliegues de `claude/**` y `dependabot/**` y declara `main` encendida. No se
  usa un comodín que abarque todo, para que ningún cambio de reglas pueda dejar fuera a `main`.
- **Además:** Prisma empaqueta un solo motor para Vercel (`rhel-openssl-3.0.x`, el de Node 20 en adelante).

### 34. Las visitas automáticas se separan, no se descartan
- **Contexto:** muchos programas abren las páginas con un navegador normal y se contaban como lectores.
- **Decisión:** la visita se cuenta igual que antes. Si la página estuvo a la vista 10 segundos y hubo ratón, dedo o
  teclado, se marca `conActividad`. La marca lleva el identificador de la visita, no la dirección, que en un teléfono
  puede cambiar entre una llamada y otra. `/admin/metricas` muestra cuántas la tienen.
- **Límite:** «sin actividad» no prueba que fuera un programa: también es quien entra y sale enseguida. Las visitas
  anteriores a la medición quedan sin clasificar.

### 35. Un respaldo que se puede restaurar, desde el panel
- **Contexto:** el plan gratuito de la base no incluye respaldos.
- **Decisión:** `/admin/configuracion` descarga los datos (todas las tablas del esquema, sin lista que mantener) y,
  aparte, los archivos de cada almacén. La prueba lo restaura en una base vacía y compara fila por fila. Si un
  archivo no se puede leer, la descarga falla en vez de entregar una copia incompleta.
- **Fuera del respaldo:** sesiones, contadores de uso y eventos de seguridad (`TABLAS_SIN_RESPALDO`).

### 36. Un aviso de pago se da por recibido solo cuando ya se aplicó
- **Contexto:** el aviso de PayPal se anotaba antes de aplicarlo; si la base fallaba en medio, no había segundo intento.
- **Decisión:** primero se aplica y después se anota; ante un fallo se responde 500 y PayPal lo reenvía. Repetirlo es
  inofensivo: una compra solo pasa a pagada desde pendiente, y el correo con el enlace sale solo esa vez.
- **También:** la página de regreso comprueba que la orden sea la de ese pedido antes de capturarla.
- **Límite:** si la compra queda guardada y falla solo el correo, PayPal no reenvía; se usa «Reenviar enlace» en el panel.

### 37. Un buzón público, y un aviso privado cuando entra un mensaje
- **Contexto:** la dirección que se mostraba en el sitio era una personal.
- **Decisión:** el público ve una sola dirección, que recibe un buzón de Resend. El sitio avisa a quien administra con
  remitente y asunto; el mensaje se lee y se responde en Resend, para no revelar la dirección personal al contestar.
- **Protecciones:** firma obligatoria, tope de avisos por día (comparten cupo con los enlaces de compra), sin avisos por los
  correos del propio sitio y nada de la persona guardado en la base.
- **Descartado:** reenviar el mensaje completo a otro correo.

### 38. Las infografías viven en Cómics y se publican solas en su fecha
- **Contexto:** una serie de 52 infografías para 2027, una por semana, de acceso abierto. Con pocos suscriptores, enviarlas por
  correo aportaba menos que enriquecer una sección que ya existe.
- **Decisión:** son cómics con `tipo = "infografia"` dentro de `/comics`, sin página nueva en el menú. Cada una lleva la imagen
  y su texto como texto de verdad: se lee en el teléfono, lo encuentran los buscadores y sirve con lector de pantalla.
- **Sin tarea programada:** la fecha se compara al mostrar la página, así que no hay un proceso que pueda fallar. Antes de su
  fecha, o sin imagen, para el público no existe (ni en la lista, ni en el mapa del sitio, ni el título en la pestaña).
- **Carga:** `/admin/comics/infografias` recibe juntos el archivo de textos y las imágenes, y las empareja por número.
- **Descartado:** el envío semanal por correo y subir además la versión larga como imagen (repetía el texto en letra pequeña).

### 39. Infografías por tema, con fecha opcional y su boletín al lado
- **Contexto:** la serie creció (infografía y boletín largo por cada número) y publicar una por semana dejaba de tener sentido:
  quien llega busca un tema, no una fecha.
- **Decisión:** `/comics` las agrupa por tema (cuatro de cada uno y un enlace al resto) y cada página lleva a otras del mismo
  tema y a los libros, series y recursos que cita. Sin fecha, se ven desde que tienen su imagen; con fecha, aparecen solas ese
  día. Llevan fecha los textos que hablan de algo que todavía no ocurre.
- **El boletín no es otra página:** es la segunda imagen de la misma infografía, para verla o descargarla. Así el texto no se
  duplica en dos direcciones. Al subir imágenes, el sitio las distingue por su proporción. Corrige lo descartado en la 38.
- **Peso:** las tarjetas piden una copia reducida de la imagen; el boletín solo se descarga si alguien lo abre.

### 40. El teléfono del autor no se publica
- **Contexto:** el aviso de privacidad admitía un teléfono opcional y el panel lo mostraba como dato pendiente.
- **Decisión:** se quitó del código. Un número personal suele ser también llave de otras cuentas (códigos por SMS), y publicarlo
  facilita la suplantación. Tampoco se pone uno inventado: podría ser de otra persona y el aviso tiene que ser cierto.
- **Domicilio:** se publica solo la localidad. El contacto es el correo público.
- **Panel:** lo opcional ya no aparece como pendiente; queda en una lista plegada.

### 41. Los correos salen de la dirección de contacto
- **Contexto:** salían de una dirección «no responder», configurable con una variable de entorno. Quien los recibía veía una
  dirección y respondía a otra, y un valor mal puesto podía dejar el sitio sin enviar.
- **Decisión:** el remitente es la dirección pública de contacto, fija en `lib/contacto.ts`. Se quitó la variable.

### 42. Lo que se descarga lleva autor y página
- **Contexto:** un recurso descargado circula sin el sitio alrededor, y casi ninguno decía de quién era ni de dónde salió.
- **Decisión:** al descargar un recurso se le añade al final una franja con el nombre y el enlace (`lib/firmaDescarga.ts`); los
  artículos en PDF llevan la página al pie, y los nombres de archivo empiezan por `raul-dubon_`. El archivo guardado no cambia.
- **Sin firma:** la edición completa del juego, que ocupa toda la pantalla.

### 43. Publicaciones ligeras y agrupadas
- **Contexto:** Vercel guarda una copia de las funciones por cada publicación y el plan gratuito tiene un tope para la suma.
  Cada copia pesaba unos 177 MB, casi todo por el motor de Prisma repetido en seis funciones.
- **Decisión:** un solo tiempo máximo para todo el sitio, en `vercel.json` (Vercel arma una función aparte por cada valor
  distinto de `maxDuration`), y sin los motores de Prisma que no se usan (`outputFileTracingExcludes`). Queda en unos 84 MB.
- **Consecuencia:** una ruta nueva no declara `maxDuration`. Los cambios se juntan y se publican de una vez.
- **Cómo se mide:** `npx vercel build` en una copia aparte y se suman las carpetas de `.vercel/output/functions`.

### 44. Las series de infografías comparten una sola numeración
- **Contexto:** la Serie II venía numerada del 1 al 52, igual que la Serie I ya publicada. El panel empareja cada imagen por el
  número de su nombre y reemplaza la que hubiera: subirla tal cual habría cambiado las imágenes de la Serie I.
- **Decisión:** el número es único en todo el sitio. La Serie II ocupa del 53 al 104 y sus archivos se llaman `53_….png` y
  `53_…-boletin.png`; en la imagen se conserva «Serie II · N.º 1». Se publica por tema y sin fecha, como en la 39, así que las
  imágenes no llevan fecha impresa ni prometen un envío semanal.
- **Enlaces entre series:** cada ficha nueva enlaza a la Serie I, a libros y a recursos ya publicados, y las de la Serie I
  enlazan de vuelta. No se enlaza a una infografía con fecha pendiente: para el público todavía no existe.
- **Cómo se comprueba:** antes de subir una serie, se ensaya la carga en el panel con una base local que ya tenga las anteriores.

### 45. Una descarga cuenta cuando sale de un enlace del sitio
- **Contexto:** el panel decía cuántos PDF se descargaban, pero no cuáles. Al mirar los datos, la mayoría parecían aperturas
  automáticas: la vista del PDF anotaba una descarga con solo abrirse, y se abría texto tras texto cada uno o dos minutos.
- **Decisión:** `/admin/metricas` lista todo lo descargado (textos, libros, recursos y Excel) y separa lo pedido desde un enlace
  o botón del sitio de lo pedido directamente. Lo dice el navegador en cada petición (`Sec-Fetch-Site`), así que no hace falta
  guardar ninguna huella de quien descarga. En todo el panel, «descarga» es solo la primera clase.
- **El PDF de un texto:** se cuenta al pulsar «PDF» en el artículo o «Descargar PDF» en la vista de impresión. Contar solo el
  segundo perdería a casi todos: el cuadro de imprimir se abre solo. Si al final se guardó, el sitio no puede saberlo.
- **Lo anterior no se borra ni se corrige:** queda «sin clasificar», porque no hay forma de saber de dónde vino.
- **El número público de cada libro** deja de sumar las directas o automáticas (`DESCARGAS_PUBLICAS`) y conserva las sin
  clasificar: restarlas supondría que ninguna fue de una persona, y eso tampoco se sabe.
- **Límites:** es una señal, no una prueba; un navegador muy antiguo o un enlace directo compartido caen en «directas». Las
  infografías se descargan del almacén sin pasar por el sitio y no se cuentan. Las del administrador tampoco.

### 46. Un pago completa un pedido solo si es el pago de ese pedido
- **Contexto:** la firma de un aviso prueba que lo envió PayPal, no que corresponda a un pedido concreto. Además, PayPal separa el
  estado de la orden del estado del cobro: una orden puede cerrarse con el dinero todavía en revisión.
- **Decisión:** el aviso y la página de regreso comprueban lo mismo antes de dar acceso: la orden que creó el servidor, la moneda,
  un monto que cubra el precio guardado en el pedido y el cobro terminado. Si el dinero está en revisión, el pedido sigue
  pendiente y lo completa el aviso de PayPal cuando se cobra.
- **Contracargos:** `PAYMENT.CAPTURE.REVERSED` cierra el acceso igual que un reembolso.
- **Orden de llegada:** PayPal no lo garantiza. Un rechazo atrasado no toca un pedido ya pagado, y un pedido rechazado se completa si
  el reintento se cobra. Un reembolso sigue siendo definitivo.
- **Donaciones:** llevan su identificador en `custom_id`, porque el aviso de un reembolso no trae el número de la orden.
- **Consecuencia:** para un pago en revisión, el acceso depende de que el webhook esté bien configurado en PayPal.

### 47. Los límites se cuentan en un solo paso y lo no publicado no se insinúa
- **Límites de uso:** `checkRateLimitDb()` primero suma en la base y decide con el número que devuelve. Leer el contador y
  escribirlo después no sirve cuando varias peticiones llegan a la vez. Va con Prisma y no con SQL a mano porque la tabla guarda
  las fechas con zona en producción y sin zona en una base local creada desde el esquema.
- **Suscripción:** cada alta envía un correo a la dirección que alguien escribió, así que hay un tope por correo (3 al día) y otro
  para todo el sitio (la mitad de `TOPE_DIARIO_RESEND`); la otra mitad queda para los enlaces de compra. Los dos se cuentan antes
  de mirar si el correo ya está suscrito, para que la respuesta no revele quién lo está. **Costo aceptado:** si un día se agota el
  tope, quien se suscriba de buena fe verá que intente mañana.
- **Borradores:** el título y la descripción de una página siguen la misma regla de acceso que su contenido.
- **Tableros:** de pago y sin precio significa cerrado, no gratis. La ruta de administración valida cómo quedaría el tablero, no
  solo los campos que llegan.
- **Filtro del asistente:** los patrones no llevan la bandera `g`, que hace que `.test()` recuerde dónde se quedó entre una
  pregunta y la siguiente. Una prueba comprueba que no bloquee ninguna pregunta del banco de evaluación.

### 48. Las consultas del asistente las cuenta el sitio, no el Worker
- **Contexto:** el Worker solo ve la dirección de Vercel, igual para todos los visitantes, así que un límite por dirección allí no
  distingue a nadie. Enviarle la del visitante, o una huella, contradiría el aviso de privacidad.
- **Decisión:** `/api/chat` cuenta 5 consultas cada 24 horas por visitante con `checkRateLimitDb()`, que ya guarda solo huellas y las
  borra. Al Worker le llega una firma (`X-Sitio`, con `D1_SYNC_SECRET`) que dice «esta pregunta ya pasó por el límite». Sin firma
  válida, el Worker aplica el suyo por dirección, también guardada como huella.
- **Cada consulta cuenta una vez.** Antes contaba dos: las 5 anunciadas eran unas 3. Puede subir un poco el consumo de Workers AI.
- **Orden de despliegue:** da igual cuál se publique primero; mientras falte uno, rige el límite por dirección.
- **Confirmación del boletín sin nombre:** quien llena el formulario puede no ser el dueño del correo, y lo que escriba no debe
  llegarle a un desconocido con el remitente del sitio. El nombre se usa a partir de que la persona confirma.
- **Formularios:** toda ruta pública lee el JSON con `leerCuerpo()` (`lib/cuerpo.ts`) y comprueba el tipo de cada campo. Una prueba
  recorre todas con datos mal formados y falla si aparece una ruta nueva sin incluir.

### 49. Abrir un enlace no da de baja, un reembolso parcial no cierra y el buscador no revela
- **Baja del boletín:** el enlace del correo lleva a `/suscribir/cancelar`, con un botón que envía un formulario. Algunos antivirus
  abren solos los enlaces de cada mensaje y podían dar de baja a quien no lo pidió. Los enlaces de correos anteriores siguen sirviendo.
- **Confirmar la suscripción** sigue siendo un solo clic: pedir otro haría que se perdieran altas de buena fe.
- **Reembolso parcial:** no cierra el acceso ni anula la donación; se cierra cuando lo devuelto llega al precio. PayPal dice el total en
  `seller_payable_breakdown.total_refunded_amount`. Un monto que no se entiende se toma como reembolso completo, y un
  contracargo cierra siempre. El monto de una donación devuelta en parte no se descuenta de los totales del panel.
- **Buscador:** en los textos de pago busca por título, resumen y etiquetas, no por el cuerpo. **Costo aceptado:** quien busque una
  palabra que solo está dentro de un texto de pago no lo encontrará.
