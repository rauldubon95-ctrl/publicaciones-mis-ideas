# Archivo — material histórico (NO describe producción)

Estos archivos se movieron aquí en la auditoría de diciembre de 2026 porque
describen una arquitectura **de diseño** (mayo–junio 2026) que nunca se
desplegó tal cual, o que ya cambió. Se conservan por su valor histórico; **no
los uses como referencia del estado actual**. La fuente de verdad es `CLAUDE.md`.

| Archivo | Qué es | Por qué NO usarlo hoy |
|---|---|---|
| `ARQUITECTURA-diseno-2026-05.md` | Diseño de un sistema multi-worker de IA documental | Producción tiene 1 Worker (`sociologia`) y una tabla D1 (`documentos`) |
| `ESTRUCTURA-AI-SYSTEM-diseno-2026-05.md` | Árbol de carpetas "target" (todo marcado `[NUEVO]`) | Nada de eso existe |
| `ERRORS-bitacora-2026-05.md` | Bitácora de cambios de la fase 1 | Histórico; el estado vigente está en `CLAUDE.md` |
| `GUIA-DEPLOY-2026-05.md` | Guía de despliegue inicial "sin programar" | Obsoleta (Prisma, Node 24, PayPal, Worker, etc.) |
| `supabase-setup-2026-05-NO-USAR.sql` | SQL de las primeras ~6 tablas | **Peligroso**: faltan ~20 tablas y NO activa RLS; en un proyecto nuevo dejaría datos expuestos. El esquema real es `prisma/schema.prisma` + `migrations/sql/` |
| `skill-diseno-original/` | Primer borrador de la skill sociológica | La skill real vive en `workers/sociologia/src/skills/` |

Se eliminaron del repositorio (siguen en el historial de git) `scripts/setup-d1.sh`
y `scripts/migrate-chunks.js`: apuntaban a una base D1 llamada
`sociologia-knowledge` que no existe (la real es `llm_sociolog`).
