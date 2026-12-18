# Diseño: membresía recurrente con PayPal Subscriptions

**Estado:** PLANIFICADO — no implementado. Decisión del autor (2026-12-18): «no ahora, pero sí planificarlo a futuro».
No escribir código sin acordar antes el diseño con el autor (ver `AGENTS.md` §A5).

Este documento deja por escrito la idea para no perderla y para que, cuando se retome, la sesión
empiece con las preguntas ya hechas. Separa lo que está **verificado** de lo que **no se sabe**.

---

## 1. Qué ofrece PayPal (verificado en su documentación oficial, nov. 2026)

Fuentes: <https://developer.paypal.com/docs/subscriptions/> y
<https://developer.paypal.com/api/rest/webhooks/event-names/>.

- Una suscripción se construye con dos objetos: **Producto** (lo que se vende) y **Plan** (ciclo de cobro,
  precio y condiciones de prueba).
- Se pueden crear de dos maneras: en el **panel de PayPal Business** (sin código; PayPal da un botón para
  copiar en la web) o con la **Subscriptions API** desde el servidor.
- Soporta precio fijo, por volumen o por niveles; pruebas gratuitas o con descuento; subidas y bajadas de
  plan por parte del suscriptor; y recuperación automática de pagos fallidos.
- La API permite crear, suspender, cancelar y reactivar suscripciones y listar sus transacciones.
- Avisos (webhooks) relacionados: `BILLING.SUBSCRIPTION.CREATED`, `.ACTIVATED`, `.UPDATED`, `.SUSPENDED`,
  `.CANCELLED`, `.EXPIRED`, `.PAYMENT.FAILED`, y por cada cobro `PAYMENT.SALE.COMPLETED`
  (también `.DENIED`, `.PENDING`, `.REFUNDED`, `.REVERSED`).

**No verificado (hay que mirarlo en la cuenta del autor antes de diseñar):** si su cuenta de PayPal puede
usar Suscripciones (país, tipo de cuenta), las comisiones y las condiciones que PayPal aplica.

## 2. Requisitos previos (por qué esperar)

1. **El aviso automático de PayPal (webhook) debe estar comprobado de punta a punta.** En un pago único,
   la página de «gracias» cubre el caso en que el aviso falle. En una **renovación** (mes 2 en adelante) la
   persona no vuelve al sitio: el sitio solo se entera por el aviso. Hoy el panel «Estado del sitio» marca
   0 avisos recibidos; hay que aclarar el motivo antes de depender de esto.
2. **Escalón 5 del plan de escalamiento** (`AGENTS.md` §3): primero base legal, asistente, medición de
   tráfico y libros/SEO.
3. **Textos legales** (términos y privacidad) con condiciones de cobro recurrente, cancelación y
   reembolso. Son borradores para revisión profesional (regla 14 de `CLAUDE.md`); no afirmar que
   «ya cumplen».
4. **Decidir qué incluye la membresía** (sección 5).

## 3. Cómo encajaría en el sitio (cuando se haga)

Apoyado en las reglas de `CLAUDE.md`:

- **Webhook:** hoy discrimina por prefijo de `custom_id` y es idempotente (regla 15). Habría un prefijo
  nuevo (p. ej. `membresia:`) y manejo de los eventos de suscripción. Verificar en la API cómo se
  transporta el identificador propio en una suscripción.
- **Datos:** tabla nueva (estado de la membresía, plan, fechas, id de suscripción en PayPal, correo).
  Debe entrar en `lib/tablasInfo.ts` y `docs/modelo-de-datos.md` (regla 35) y, si guarda correos con plazo
  de conservación, en `limpiarDatosVencidos()` (regla 31).
- **Privacidad:** formulario nuevo con `<AvisoRecoleccion />` y subir `AVISO_VERSION` (regla 32).
- **Precio y permisos en el servidor** (regla 6): el plan se identifica por un id guardado en el servidor,
  nunca por datos del navegador.
- **Acceso:** hoy no hay cuentas de usuario; el contenido de pago se abre con enlace por correo + cookie
  (reglas 16–17). Una membresía debe reconocer al miembro en cada visita y **retirar el acceso al cancelar
  o vencer**. Opciones: (a) enlace por correo + cookie firmada que se revalida contra el estado guardado,
  o (b) cuentas de usuario. *Opinión:* (a) es coherente con lo que ya existe.
- **Asistente de IA:** el contenido de pago no se indexa (regla 9). Si la membresía promete «chat sin
  límite», definir con precisión qué significa.

## 4. Dos caminos posibles

| | A. Botón creado en el panel de PayPal | B. Subscriptions API desde el servidor |
|---|---|---|
| Código | Mínimo: el sitio solo escucha avisos | Más: crear/cancelar desde el sitio |
| Control | Menos | Más (p. ej. cancelar desde el admin) |
| Riesgo | Menos piezas propias | Más piezas, más pruebas |

*Opinión:* validar primero que hay demanda con el camino A antes de invertir en B. A confirmar cuando se
retome (por ejemplo, si el aviso de PayPal trae el correo del suscriptor).

## 5. Preguntas abiertas para el autor

- ¿Qué recibe quien se suscribe? (biblioteca, chat sin límite, otra cosa) ¿Qué sigue siendo gratis?
- ¿Precio y periodicidad (mensual, anual)? ¿Prueba gratuita?
- ¿Tu cuenta de PayPal y tu país permiten Suscripciones? (mirarlo en el panel de PayPal)
- ¿Qué pasa con el acceso cuando alguien cancela o falla un cobro?
- ¿Quién atiende las dudas de cobros?

## 6. Lista para cuando se retome

- [ ] Webhook de PayPal verificado con un pago real.
- [ ] Disponibilidad de Suscripciones comprobada en la cuenta.
- [ ] Respuestas a la sección 5.
- [ ] Sesión A5: diseño acordado antes del código, rama nueva, gates de `AGENTS.md` §0.5.
- [ ] Textos legales actualizados (borrador → revisión profesional).
- [ ] Todo probado primero en Sandbox.
