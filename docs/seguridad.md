# Seguridad: postura y prácticas

Este documento describe **cómo se protege** el sitio y **cómo se trabaja** la seguridad en
un proyecto desarrollado con asistencia de IA. Para reportar un problema, ver
[`../SECURITY.md`](../SECURITY.md).

> Nada de lo que sigue es una garantía: es una descripción honesta de las capas que hay.
> Los hallazgos de cada revisión se gestionan en privado hasta que están corregidos; este
> documento solo recoge los principios, no el detalle de lo pendiente.

## Principios

1. **Defensa en profundidad.** Ninguna protección depende de una sola capa: lo que filtra
   la capa de entrada se vuelve a comprobar en cada ruta.
2. **Mínimo privilegio.** El navegador no tiene acceso directo a datos; los permisos viven
   en el servidor.
3. **Fallar cerrado.** Ante un error en un control (límites, autenticación), se rechaza en
   lugar de dejar pasar.
4. **Secretos fuera del repositorio.** Solo variables de entorno; el repositorio incluye
   únicamente [`.env.example`](../.env.example) con nombres, nunca valores.
5. **Lo que no se puede probar, no se afirma.** Los textos legales son borradores para
   revisión profesional; ninguna sección afirma cumplimiento.

## Capas

### Entrada (`proxy.ts`)
- **Política de seguridad de contenido (CSP)** con *nonce* por petición para los scripts.
- Cabeceras de seguridad estándar (HSTS, tipo de contenido, marcos).
- Filtrado de bots y de rutas típicas de escáneres; los eventos relevantes se registran
  con la IP **cifrada** (nunca en claro).
- Para `/api/admin/*`, comprobación criptográfica de la cookie de sesión **antes** de
  llegar al código de la ruta. Después, cada ruta vuelve a verificar la sesión contra la
  base de datos (permite **revocar** sesiones).

### Autenticación del administrador
- Sesión por cookie firmada (HMAC), con identificador revocable en base de datos y
  expiración. Sin servicios externos de autenticación.
- Las páginas de administración que leen datos también comprueban la sesión en el
  servidor, no solo la firma de la cookie.

### Datos
- **Seguridad por fila (RLS) activada en todas las tablas, sin políticas públicas.** La
  clave pública del navegador no puede leer ni escribir.
- La aplicación accede por conexión de servidor; los permisos de cada recurso se
  evalúan en el código.
- **Rutas públicas con lista blanca de campos**: nunca se devuelve un modelo entero; el
  contenido completo solo sale donde se valida el acceso.
- Almacenamiento: sin escritura anónima; las descargas de pago pasan por el servidor,
  que verifica el acceso antes de entregar el archivo.

### Formularios
- Las rutas públicas leen el JSON con un único lector y comprueban el tipo de cada campo; una prueba las recorre todas con datos
  mal formados (decisión 48).

### Pagos
- El precio se lee de la base de datos, nunca del cliente.
- Webhook con **firma verificada** e **idempotencia** por evento; si algo falla, el evento no se da por
  procesado y PayPal lo reenvía (decisión 36).
- La página de regreso solo captura la orden que el servidor guardó en ese mismo pedido.
- Un pago completa un pedido solo si coinciden la orden, la moneda y el monto, y el dinero ya está cobrado. Un reembolso o
  un contracargo cierran el acceso (decisión 46); un reembolso parcial, no (decisión 49).
- Accesos con caducidad y, para descargas, tope por pedido; enlaces de acceso de un solo
  propósito enviados al correo del comprador.

### Correo
- Las confirmaciones del boletín tienen tope por dirección y por día, aparte del límite por conexión (decisión 47).
- El dominio publica SPF, DKIM y DMARC con reportes, para detectar mensajes que se hagan pasar por el sitio.
- Los avisos de correo entrante exigen la firma de Resend y tienen tope diario (decisión 37).

### Asistente de IA
- Detección de intentos de manipulación del modelo (*prompt injection*) antes de llegar a él.
- Corpus restringido por lista blanca; el contenido de pago nunca se indexa.
- Los patrones de detección tienen pruebas propias, que también vigilan que no bloqueen preguntas académicas.
- Límites de uso por visitante, contados en el sitio sin enviar su dirección al Worker (decisión 48), con un canal de acceso ampliado para el autor mediante tokens de vida corta.
- No se guarda el texto de las preguntas, salvo que la persona acepte de forma expresa colaborar
  con una (aporte): se verifica en el servidor y en el Worker, caduca y se borra con un código.

### Cadena de suministro
- Instalaciones reproducibles desde el archivo de bloqueo (`npm ci`).
- **Dependabot** mensual con periodo de enfriamiento (no se adopta una versión recién
  publicada) y un *gate* en CI que falla ante avisos de severidad alta o crítica.
- Versiones inseguras transitivas se fijan con `overrides` mientras el paquete padre no
  las actualiza. Ver [`operacion/playbook-actualizacion-dependencias.md`](operacion/playbook-actualizacion-dependencias.md).
- El flujo `pruebas` compila el sitio y recorre cobro, acceso y administración en cada cambio, sin secretos y sin
  salida a servicios reales.
- Flujos de CI con permisos mínimos y sin `pull_request_target`: un PR externo no obtiene
  secretos.

### Archivos de pago
- El servidor entrega los archivos después de comprobar la compra, y lo que debe leer un servicio externo va con
  un enlace firmado que caduca (decisión 30).

### Contenido interactivo (recursos HTML)
- El HTML con scripts propios se sirve con la directiva CSP `sandbox` **sin** permiso de
  mismo origen: el documento recibe un origen opaco, de modo que sus scripts no pueden
  leer el sitio, usar sus cookies ni llamar a sus rutas con la sesión de quien lo mira.
  Protege tanto dentro del `<iframe>` como al abrir la URL directamente. Sí puede abrir enlaces en otra
  pestaña y descargar archivos que él mismo genera (decisión 13).
- Tampoco alcanza a terceros ni a la API del sitio: su política solo admite las carpetas con las copias
  propias de tipografías y librerías (decisión 29).
- Se verificó con un recurso de prueba que intenta atacar al sitio, contrastado con un
  *control* que reproduce la configuración anterior (donde el ataque sí funcionaba).

### Privacidad
- Las IP y los correos que sirven para limitar abusos se guardan solo como huellas con clave
  secreta, con plazos cortos de conservación y una limpieza que se ejecuta a diario.
- Cada formulario que recoge datos informa para qué se usan y enlaza al aviso de privacidad.
- Avisos de privacidad y términos publicados en el sitio (borradores pendientes de
  revisión legal profesional).

## Cómo se trabaja la seguridad con IA

- **Auditorías periódicas** hechas por la IA con acceso a código, base de datos y
  plataforma, **verificando contra el sistema real** y no solo leyendo código (por
  ejemplo, contando filas expuestas antes y después de un arreglo).
- **Cada hallazgo se prueba al corregirlo** y se vuelve a probar en producción tras el
  despliegue.
- **Los cambios que tocan permisos o datos exigen aprobación humana** antes de llegar a
  producción, y las migraciones se ensayan primero en una base local.
- **Se revisa el historial de Git completo** (todas las ramas) en busca de secretos con
  patrones conocidos antes de publicar.
- **Lecciones generales** que salieron de ahí, aplicables a cualquier proyecto:
  - Un control de observabilidad que nunca registra nada es peor que no tenerlo: probar el
    «camino feliz» del registro.
  - Una ruta pública que devuelve «el modelo entero» filtra datos aunque la pantalla no
    los muestre: usar siempre lista blanca de campos.
  - Cada vista alternativa del mismo contenido (PDF, exportación, JSON-LD) necesita la
    misma regla de acceso que la vista principal.
  - Revisar las **respuestas** de un servicio externo cada vez que se cambia la petición.
