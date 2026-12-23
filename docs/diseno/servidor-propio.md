# Apuntes: pasar el sitio a un servidor propio

**Estado:** idea para más adelante, no implementada. **Meta:** finales de 2027. Estos apuntes existen
para no decidir hoy nada que lo complique.

## Para qué

- Depender de menos suscripciones externas: la base de datos y los archivos están en Supabase y el
  sitio en Vercel.
- Que el sitio siga creciendo como **centro de información**: un lugar donde se llega, se encuentra
  un tema y se entiende, con lo profesional, lo divulgativo y lo académico enlazados entre sí.

## Qué se mueve y cuánto cuesta

| Pieza | Hoy | Dificultad | Por qué |
|---|---|---|---|
| Base de datos | PostgreSQL en Supabase, con Prisma | Baja | Es PostgreSQL normal. No se usan el inicio de sesión, las funciones ni el tiempo real de Supabase. |
| Archivos (PDF, tableros, imágenes) | Supabase Storage: `libros` y `datos` privados, `comics` público | **La mayor** | Unos 15 archivos del código llaman a ese almacén. Hay que cambiarlo por otro compatible y conservar qué es privado. |
| Direcciones guardadas en la base | Llevan el dominio del almacén actual | Media | Se actualizan una vez, con el cambio ya probado. |
| Sitio | Vercel | Media | Es Next.js estándar. Dependen de Vercel el país y la IP de la visita, el optimizador de imágenes, la tarea diaria (`vercel.json`) y el despliegue automático. |
| Asistente de IA | Cloudflare | No se mueve | Puede seguir igual: el sitio solo necesita su dirección. |
| Correo y cobros | Resend y PayPal | No se mueven | Montar un correo propio que no caiga en spam es otro proyecto. PayPal seguirá siendo externo. |

Conclusión: «sin ninguna suscripción» no es realista; **sin Supabase ni Vercel**, sí.

## Orden sugerido

1. **Ensayar la base.** Descargar un respaldo y restaurarlo en un PostgreSQL propio. Este paso ya
   está escrito y probado: [`../operacion/respaldo.md`](../operacion/respaldo.md).
2. **Juntar el almacén en un solo módulo.** Que todo el código pase por ahí, todavía con Supabase.
   Se puede hacer antes, sin mover nada.
3. **Levantar una copia completa** (sitio, base y archivos) en el servidor nuevo, sin público, y
   correr `npm test`.
4. **Cambiar el dominio** cuando la copia lleve unas semanas estable. Dejar Supabase y Vercel como
   respaldo un mes antes de cerrar las cuentas.

La base y el sitio deben **mudarse juntos**. Una base en casa con el sitio en Vercel obligaría a
abrir esa base a internet y haría más lenta cada página.

## Qué hay que resolver antes

- **Continuidad:** luz, internet y equipo de repuesto. Si el servidor está en casa, un corte apaga
  la página. Alternativa intermedia: un servidor alquilado, administrado por uno mismo.
- **Dirección pública con HTTPS:** los avisos de pago de PayPal y los de correo tienen que poder
  llegar siempre.
- **Respaldos fuera del lugar:** una copia automática y cifrada en otro sitio, y ensayar la
  restauración.
- **Mantenimiento:** actualizar el sistema, vigilar y responder a fallos pasa a ser tarea propia.
- **Datos personales:** el aviso de privacidad nombra a los proveedores; hay que actualizarlo.
- **Costo:** sin calcular. Comparar con lo que se pague entonces, con precios de ese momento.

## Regla desde hoy

No añadir funciones que solo existan en Supabase o en Vercel si hay una forma estándar de hacerlo:
la base se usa con Prisma y SQL normal, y los archivos, a través de `lib/supabase-admin.ts`.
