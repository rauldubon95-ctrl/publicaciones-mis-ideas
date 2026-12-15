# Cómo se construyó este sitio con IA

[rauldubon.org](https://rauldubon.org) lo construye una sola persona —un sociólogo y
analista político que programa en Python y R y está explorando el desarrollo web—
trabajando en pareja con **Claude Code** (el asistente de programación de Anthropic). Este documento cuenta **cómo funciona esa
colaboración**: qué decide el humano, qué hace la IA, qué reglas la mantienen honesta y
qué salió mal en el camino.

No es un tutorial de «la IA lo hizo todo». Es lo contrario: un método para que el trabajo
con IA sea **verificable y seguro** cuando lo que se construye maneja pagos, datos y un
asistente público.

## 1. Reparto de papeles

| Quién | Hace | No hace |
|---|---|---|
| **El autor** | Define el objetivo y el criterio editorial, **decide** (qué es una serie, qué entra al corpus, qué títulos se aplican), aprueba cada cambio que llega a producción y prueba lo que solo un humano puede probar (el panel con su sesión real) | No escribe la mayor parte del código |
| **La IA** | Propone, implementa, prueba, audita, documenta y deja el trabajo en una rama | No mezcla a `main`, no aplica migraciones en producción y no borra datos sin aprobación explícita |

La regla de fondo: **la IA tiene permiso para equivocarse en una rama; no lo tiene para
equivocarse en producción.**

## 2. Memoria persistente: dos archivos en la raíz

Una sesión de IA empieza «en blanco». Para que el trabajo tenga continuidad, el
repositorio guarda el contexto en dos archivos que la IA lee al empezar:

- [`CLAUDE.md`](../CLAUDE.md) — **qué es y cómo es** el proyecto: arquitectura,
  convenciones y reglas técnicas aprendidas (por ejemplo, «las cookies solo se fijan en
  *Route Handlers*»).
- [`AGENTS.md`](../AGENTS.md) — **cómo trabajar** sobre él: reglas duras, y un catálogo de
  «agentes» (misiones de sesión) con su checklist de salida: seguridad, asistente de IA,
  crecimiento, calidad técnica, producto y operaciones.

Cada lección costosa se **convierte en una regla escrita**, de modo que la siguiente
sesión no repite el error.

## 3. Reglas de trabajo

1. **Una rama por sesión.** Nunca se trabaja sobre `main`.
2. **Nada llega a `main` sin aprobación humana explícita**, porque Vercel y Cloudflare
   despliegan solos desde allí. Una aprobación para una cosa no se extiende a otra.
3. **Veracidad absoluta.** La IA no inventa datos ni cifras; si no sabe, dice «no lo sé», y
   distingue entre hecho, estimación y opinión. Lo mismo se le exige al asistente público
   del sitio.
4. **Compuertas antes de proponer un merge:** comprobación de tipos del sitio y del Worker,
   compilación local, y *dry-run* del Worker si se tocó.
5. **Verificar contra el sistema real**, no solo leer código: contar filas en la base de
   datos antes y después de un arreglo, consultar el estado del despliegue, probar la
   página en vivo.
6. **Migraciones primero.** Si el código nuevo lee una columna nueva, la migración se
   aplica *antes* del despliegue. Se escriben aditivas e idempotentes y se ensayan dos
   veces en una base local.
7. **Nada de borrados masivos desde la IA.** Se deja el SQL documentado para que lo
   ejecute el humano.
8. **Se actualiza la documentación al cerrar cada sesión.**

## 4. Cómo se verifica el trabajo

El método que más repetidamente evitó errores fue **probar de verdad lo que se acaba de
construir**, con herramientas distintas a las que lo escribieron:

- **Base de datos local** (PostgreSQL) con datos públicos copiados, porque las vistas
  previas de Vercel no tienen base de datos. Ahí se ejecutan las migraciones y se arranca
  la aplicación compilada.
- **Navegador automatizado (Playwright)** para recorrer los flujos como una persona:
  crear, mover, guardar, comprobar lo que queda en la base.
- **Auditoría de accesibilidad automática (axe-core)** sobre cada pantalla nueva.
- **Conectores a las plataformas reales** (base de datos, hosting, Cloudflare) para
  comprobar el estado después de desplegar.
- **Bancos de evaluación** cuando lo que se mejora es un sistema con IA: un conjunto de preguntas
  con respuesta verificable y una métrica simple, para comparar «antes» y «después» con el código
  real (ver `workers/sociologia/eval/`).
- **Casos de fallo a propósito**: ¿qué pasa si el texto se borra mientras la pantalla está
  abierta? ¿si falla el segundo paso de una operación en dos pasos?

Y se reporta con franqueza **lo que no se pudo probar** (por ejemplo, un navegador concreto
o un panel que exige la sesión real del autor).

## 5. Cronología

Resumen por etapas de lo que fue entrando, de mayo a diciembre de 2026.

**Mayo–junio · Fundación.** Publicaciones con Markdown, categorías y etiquetas; recursos
HTML; cómics; panel de administración; servicios de consultoría y cotizaciones;
suscripción por correo con doble confirmación; donaciones, artículos, libros, recursos y
tableros de pago con PayPal; primer asistente de IA con tres skills académicas; SEO.

**Junio · Endurecimiento y resiliencia.** Revisiones de seguridad con corrección y prueba
de cada hallazgo, política de seguridad de contenido con *nonce*, tiempos máximos en
servicios externos, caché y paginación en el admin, política de caducidad para accesos de
pago, vigilante diario de salud, migración a Next.js 16 y Tailwind 4, y blindaje de la
cadena de suministro (instalaciones reproducibles, periodo de enfriamiento, *gate* en CI).

**Julio–agosto · Mantenimiento.** Un incidente real en pagos (ver §6), limpieza de
dependencias y paso a Node 24.

**Agosto–septiembre · Rediseño y moneda.** Rediseño editorial, visor de PDF dentro del
sitio y conversión de moneda **solo referencial** (el cobro sigue siendo en USD).

**Septiembre · El asistente de IA.** Búsqueda semántica con Vectorize, contexto por sección
del sitio, regla «no tengo información» antes que improvisar, arreglo de la recuperación
léxica y de los embeddings, y —tras un análisis de derechos de autor— el **corpus por lista
blanca** y los avisos legales.

**Octubre–noviembre · Contenido y herramientas.** Imágenes de Word en los artículos, subida
directa de PDF grandes, actualización de la biografía.

**Noviembre–diciembre · Interfaz, accesibilidad y series.** Una auditoría de interfaz con
una *skill* de buenas prácticas web, correcciones de formularios, menú y diálogos,
rediseño «editorial + estudio», auditoría integral de seguridad y **series editables
desde el panel** (el autor decide qué texto es parte de una serie).

## 6. Lo que salió mal (y qué se aprendió)

Los fallos reales son la parte más útil del registro:

- **Un modelo «más inteligente» rompió el chat.** Se migró a un modelo de razonamiento que
  agotaba su presupuesto pensando y devolvía respuestas vacías. Se revirtió y se escribió
  la regla: *comprobar de qué tipo es un modelo antes de cambiarlo*.
- **Un cambio de petición cambió la respuesta.** Al ajustar cómo se crea una orden de pago,
  el proveedor cambió el nombre del enlace de aprobación y las compras fallaron unos minutos
  en producción. Lección: al tocar una petición externa, revisar también su *respuesta*.
- **Un campo numérico convertía «7,50» en 750.** Según el idioma del navegador, un
  `input type=number` interpretaba la coma decimal como separador de miles y la orden de
  pago salía por $750. Se verificó en seis configuraciones regionales y se cambió por un campo
  de texto con teclado decimal.
- **Dos métricas en cero sin ningún error.** Dos rutas validaban identificadores como UUID
  cuando la base genera otro formato; rechazaban todo en silencio. Lección: validar contra
  el formato real y no tragarse los errores de las métricas.
- **Guardar cookies al renderizar una página no es válido** y producía errores 500. Los
  enlaces de acceso pasaron a ser *Route Handlers*.
- **Un registro de seguridad que nunca registraba.** Una llamada interna con una ruta
  relativa fallaba en el servidor y el error se ocultaba. Lección: probar el camino feliz
  de la observabilidad, no solo el de error.
- **El asistente veía el inicio de cada texto, no el pasaje.** Por intuición se habría tocado el
  prompt o el modelo. Medir primero mostró otra cosa: el texto correcto ya se encontraba, pero al
  modelo solo se le mostraba el principio (≈ 6 % de un artículo). Con pasajes, la frase con la
  respuesta llegó al modelo en el 93 % de las preguntas de prueba, frente al 11 %. Lección: antes de
  mejorar un sistema con IA, medir en qué etapa se pierde la información.
- **El asistente improvisaba.** Ante una pregunta fuera del corpus armaba un panorama
  general con fuentes irrelevantes. Se añadió la regla explícita de responder «no tengo
  información suficiente» y un control posterior a la respuesta.

## 7. Qué es transferible

Si quieres replicar el método en otro proyecto:

1. Escribe un `CLAUDE.md` corto con arquitectura, reglas técnicas y comandos de
   verificación, y un `AGENTS.md` con las reglas de trabajo.
2. Obliga a una rama por sesión y a una aprobación humana antes de producción.
3. Convierte cada error en una regla escrita.
4. Exige verificación contra el sistema real, incluidos los casos de fallo.
5. Que la IA reporte lo que **no** probó.
6. Mantén los secretos, los identificadores de infraestructura y el detalle de los
   hallazgos de seguridad **fuera del repositorio público**; documenta los principios, no
   los pendientes.
