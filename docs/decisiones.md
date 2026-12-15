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
