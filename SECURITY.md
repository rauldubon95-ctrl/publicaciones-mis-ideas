# Política de seguridad

Este es un proyecto personal. Se toma en serio la seguridad, pero lo mantiene una sola
persona: las respuestas son *de mejor esfuerzo*, sin plazos garantizados.

## Versiones cubiertas

Solo lo que está en la rama `main`, que es lo que corre en producción en
[rauldubon.org](https://rauldubon.org). Las ramas antiguas no reciben correcciones.

## Cómo reportar una vulnerabilidad

**No abras un *issue* público** ni publiques el detalle antes de que esté corregido.

1. **Preferido:** usa *Report a vulnerability* en la pestaña **Security** de este
   repositorio (reporte privado de GitHub).
2. Si esa opción no está disponible, escribe a través de la sección de contacto de
   [rauldubon.org](https://rauldubon.org) indicando que es un reporte de seguridad.

Incluye, si puedes: qué encontraste, dónde, pasos mínimos para reproducirlo, el impacto
que crees que tiene y tu valoración de severidad. Una prueba de concepto mínima vale más
que un informe largo.

## Qué esperar

- Acuse de recibo cuando sea posible.
- Valoración, corrección y, si procede, mención de tu aporte (si lo deseas) una vez resuelto.
- Divulgación coordinada: te pido que esperes a que haya corrección antes de publicar.

## Alcance

**Dentro:** el sitio rauldubon.org, el código de este repositorio y el Worker de IA.

**Fuera de alcance:**
- Denegación de servicio y pruebas de carga.
- Ingeniería social, *phishing* o acceso físico.
- Vulnerabilidades en servicios de terceros (PayPal, Supabase, Vercel, Cloudflare, Resend):
  repórtalas a esos proveedores.
- Resultados de escáneres automáticos sin una explotación demostrada.
- Hallazgos que exijan ya tener credenciales de administrador.

## Reglas para quien investiga

- No accedas a datos de otras personas ni los modifiques; detente en cuanto confirmes el
  problema.
- No hagas pruebas destructivas ni de alto volumen.
- No realices pagos reales para probar el flujo de compra.
- No intentes manipular al asistente de IA para obtener contenido de pago o datos internos
  más allá de lo necesario para demostrar el hallazgo.

## Prácticas de seguridad del proyecto

Una descripción de las capas de protección y de cómo se trabaja la seguridad con IA está
en [`docs/seguridad.md`](docs/seguridad.md). Los secretos nunca se guardan en el
repositorio (ver [`.env.example`](.env.example)).
