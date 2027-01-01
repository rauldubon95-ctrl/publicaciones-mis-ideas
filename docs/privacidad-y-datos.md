# Privacidad y datos personales

Cómo trata este sitio los datos personales y *dónde vive cada garantía en el código*. El
texto que ve el público está en [`/privacidad`](../app/privacidad/page.tsx); este documento
explica el diseño que lo respalda.

> **Estado de los textos legales:** el aviso de privacidad y los términos son **borradores**
> redactados con la [Ley para la Protección de Datos Personales de El Salvador](#marco-legal)
> en mente. Están pendientes de revisión por una persona profesional del derecho. Nada de lo
> que sigue afirma que el sitio «ya cumple».

## Principios

1. **Minimizar.** Se pide solo lo que cada función necesita. No hay cuentas de lector, no hay
   analítica ni publicidad de terceros, no se piden datos sensibles.
2. **Informar donde se recoge.** Cada formulario (boletín, comentarios, cotización, compra,
   donación) lleva un aviso corto con enlace al aviso completo
   (`components/AvisoRecoleccion.tsx`).
3. **Consentimiento expreso para lo que no es imprescindible.** El caso principal es el
   asistente de IA (abajo): por defecto no se guarda nada; guardar una pregunta exige una
   casilla marcada por la persona.
4. **No guardar en claro lo que no hace falta.** IP y correos usados para limitar abusos se
   guardan como *huellas* con clave secreta (`lib/huella.ts`), nunca en claro.
5. **Plazos de conservación que se cumplen.** Cada dato con plazo tiene una tarea que lo borra
   (`limpiarDatosVencidos` en `lib/security.ts`, desde el cron diario y de forma oportunista;
   y la limpieza programada del Worker para los aportes).
6. **Lo que se promete y lo que se hace no deben separarse.** Las constantes compartidas
   (`lib/privacidadConfig.ts`) fijan la versión del aviso y los plazos que usan a la vez el
   texto, la interfaz y el servidor.

## Plazos de conservación

| Dato | Para qué | Plazo |
|---|---|---|
| Huella de IP en vistas | no contar dos veces la misma visita | se borra a más tardar a los 2 días (queda el conteo por país, dispositivo y si hubo actividad, sin identificar a nadie) |
| Descargas (qué, cuándo, país aproximado, si salió de un enlace del sitio; en libros, tipo de dispositivo) | saber qué se descarga y separar lo automático | sin plazo; **no guarda a quién**, ni huella de IP |
| Huella de IP/correo en límites de uso | frenar abusos | se borra en 1–2 días |
| Eventos de seguridad (huella de IP) | detectar abusos | ~30 días |
| Huella de IP en solicitudes de cotización | detectar abusos | ~30 días |
| Telemetría del asistente (sin texto) | vigilar errores y tiempos | 7 días |
| **Aporte al asistente** (pregunta, respuesta, comentario) | revisarlo para mejorar el asistente | **180 días**, o antes si la persona lo borra con su código |
| Correo del boletín **sin confirmar** | esperar a que la persona confirme | **30 días**; pasado ese plazo se borra la fila (`limpiarDatosVencidos`) |
| Correo del boletín confirmado | avisar de cada texto nuevo | hasta la baja; se conserva marcado como «dado de baja» |
| Registro de avisos enviados (`EmailEnvio`) | saber cuántos salieron y cuántos fallaron | sin plazo; **no guarda a quién** |
| Sesiones de administración vencidas | solo mantenimiento | se borran 7 días después de vencer |

## El asistente de IA y la retroalimentación

- Una pregunta al asistente **no se guarda**. Las métricas que quedan no contienen texto.
- El proxy `/api/chat` no reenvía la IP ni las cookies del visitante al Worker, tampoco una huella: las consultas del día se
  cuentan en el sitio y al Worker solo le llega una firma igual para todos (decisión 48).
- Tras cada respuesta, 👍/👎 **solo suma un contador anónimo** por día. No viaja texto.
- Después se *ofrece* colaborar. Guardar la pregunta y la respuesta exige que la persona marque
  una casilla (nunca premarcada) y se verifica **en el servidor**, no solo en la interfaz:
  - `app/api/chat/feedback/route.ts` rechaza el aporte si `acepto !== true` o si la versión del
    aviso no es la vigente (`AVISO_VERSION`).
  - `workers/sociologia/src/feedback.ts` vuelve a exigirlo y **no escribe nada** sin él (hay
    pruebas que lo demuestran).
- Lo que se guarda: pregunta, respuesta, comentario opcional, fecha, contexto de página y la
  versión del aviso aceptada (es la prueba del consentimiento). **No** se guarda IP, nombre,
  correo ni identificador de navegador.
- Antes de guardar se tachan correos, teléfonos, DUI y tarjetas (`redactarDatosPersonales`).
  Es una red de seguridad, no una garantía: no detecta nombres.
- La persona recibe un **código** de borrado (60 bits). Solo se guarda su hash, así que ni la
  administración puede borrar «en nombre de» alguien ni ligar un aporte a una persona.
- Los aportes son material de **revisión humana** (`/admin/aportes`). No alimentan al modelo ni
  al índice, no se usan para entrenar y no se comparten.
- Un cron del Worker (`[triggers]` en `wrangler.toml`) borra los aportes vencidos cada día.

## Ejercicio de derechos

El aviso fija cómo se piden (correo) y los plazos que el responsable se compromete a cumplir.
La operación (cómo localizar y borrar los datos de una persona en cada tabla, plantillas de
respuesta, registro de solicitudes) se gestiona **fuera del repositorio público**.

## Cómo cambiar el aviso sin romper nada

1. Edita `app/privacidad/page.tsx`.
2. Si el cambio es sustancial, **sube `AVISO_VERSION`** en `lib/privacidadConfig.ts` y la fecha
   visible. Mientras no coincidan, el servidor rechaza aportes hechos con un aviso viejo.
3. Si cambias `RETENCION_APORTES_DIAS`, cámbialo también en `workers/sociologia/src/feedback.ts`.
4. El domicilio (solo la localidad) es `DOMICILIO_PUBLICO`, en `lib/contacto.ts`. El teléfono no se
   publica: el contacto es por correo. Si la revisión legal pide otra cosa, se decide con ella.

## Marco legal

- Ley para la Protección de Datos Personales: Decreto Legislativo n.° 144 (12-nov-2024),
  Diario Oficial n.° 219, tomo 445 (15-nov-2024).
- Reforma: Decreto Legislativo n.° 659 (17-sep-2026), Diario Oficial n.° 173, tomo 452
  (18-sep-2026).
- Autoridad: Agencia de Ciberseguridad del Estado (ACE).

Los textos oficiales se publican en el Diario Oficial y en el sitio de jurisprudencia del
Órgano Judicial.
