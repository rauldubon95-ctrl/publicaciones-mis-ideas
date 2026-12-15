# Contribuir

Este es el sitio personal de Raúl Dubón y se desarrolla en pareja con IA (ver
[`docs/proceso-con-ia.md`](docs/proceso-con-ia.md)). No es un proyecto abierto a
contribuciones de código en el sentido habitual, pero **las ideas, los errores
encontrados y las preguntas son bienvenidas**.

## Si encontraste un error o tienes una idea

Abre un *issue* describiendo qué esperabas, qué pasó y cómo reproducirlo. **Si es un
problema de seguridad, no uses un *issue*:** sigue [`SECURITY.md`](SECURITY.md).

## Si quieres proponer un cambio

1. Abre primero un *issue* para acordar el enfoque.
2. Trabaja en una rama propia (nunca sobre `main`) y mantén el cambio pequeño y enfocado.
3. Antes de pedir revisión, pasa las compuertas:

   ```bash
   npx tsc --noEmit
   (cd workers/sociologia && npx tsc --noEmit)   # si tocaste el Worker
   npm run build                                  # necesita DATABASE_URL local
   ```
4. Si el cambio toca el esquema de datos, incluye la migración SQL en `migrations/sql/`
   (aditiva e idempotente) y explica en el PR en qué orden aplicarla.
5. **No incluyas secretos, identificadores de infraestructura ni datos personales** en
   el código, los comentarios, los *issues* ni los PR.

Cualquier cambio que llegue a `main` se despliega solo, así que **todo se revisa a mano
antes de integrarse**, incluidos los cambios escritos con IA. Si usaste IA para tu
propuesta, indícalo en el PR.

## Estilo

- Interfaz y documentación en español.
- Sigue las reglas técnicas de [`CLAUDE.md`](CLAUDE.md) (identificadores, cookies, acceso a
  datos, series, pagos).
- Un cambio, un propósito, un commit con mensaje que explique el *porqué*.
