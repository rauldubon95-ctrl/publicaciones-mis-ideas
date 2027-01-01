# Revisión mensual de mantenimiento

Quince minutos, una vez al mes. Sirve para enterarse de un problema **antes** de que lo note una
lectora o un comprador. Marca lo que no puedas comprobar y anótalo: es mejor saber que no se
miró que suponer que está bien.

## 1. Dentro del sitio (`/admin`)

- [ ] **Estado del sitio** (`/admin/configuracion`): todos los servicios en verde; nada requerido
      por completar; el aviso de PayPal sin advertencias.
- [ ] **Portada del panel**: no hay alertas rojas ni amarillas sin atender.
- [ ] **Suscriptores** (`/admin/suscriptores`): los últimos avisos muestran «0 fallidos». Si hay
      fallidos, mira el motivo en Resend (sección de correos).
- [ ] **Cotizaciones**: nada «por atender» de hace semanas.
- [ ] **Métricas**: tráfico mensual (¿sube?) y el uso de Supabase (base de datos y almacenamiento).

## 2. En las plataformas (solo se ve allí)

- [ ] **Vercel → uso (Usage)**: datos transferidos, peticiones y funciones frente a los límites de tu
      plan. El panel del sitio **no** puede calcularlo (ver decisión 23).
- [ ] **Vercel → plan**: confirma en sus términos si el plan gratuito permite el uso comercial de un
      sitio que cobra por libros y servicios.
- [ ] **Supabase**: ancho de banda del mes (el sitio no lo mide) y avisos del proyecto. En el plan
      gratuito, no hay respaldos automáticos: usa el paso de la sección 3.
- [ ] **Resend**: entregas y rebotes del mes; el tope diario y mensual de tu plan frente a tus
      suscriptores activos (un aviso envía un correo a cada uno).
- [ ] **PayPal → desarrolladores → Webhooks**: la dirección del sitio registrada y sin entregas
      fallidas. Si el panel avisa «PayPal nunca ha avisado», empieza aquí. Avisos que el sitio atiende y que deben
      estar marcados: `PAYMENT.CAPTURE.COMPLETED`, `DENIED`, `DECLINED`, `REFUNDED` y `REVERSED`.
- [ ] **Cloudflare**: el Worker del asistente desplegado y sin errores.

## 3. Datos

- [ ] **Respaldo**: en `/admin/configuracion`, sección 5, descarga «Textos y datos» y guárdalo en un lugar privado.
      Los archivos (libros, cómics, tableros), solo si agregaste alguno. Detalle en [`respaldo.md`](respaldo.md).
- [ ] Textos recientes con **título limpio** (sin prefijos de archivo como «Articulo …» ni espacios
      al inicio) y sin duplicados: el título sale tal cual en el correo a suscriptores.
- [ ] Compras «pendientes» antiguas: son pagos que nunca se completaron; decide cuánto tiempo
      conservarlas (hoy no se borran solas porque pueden ser necesarias para conciliar con PayPal).
