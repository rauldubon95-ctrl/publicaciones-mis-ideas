# rauldubon.org — plataforma académica personal, construida con IA

Sitio web de **Raúl Dubón** (sociólogo y analista político) para publicar artículos, series
de textos, libros, recursos, cómics y tableros de datos, con un **asistente de IA** que
responde sobre sus publicaciones.

**Producción:** [rauldubon.org](https://rauldubon.org)

Lo que hace especial a este repositorio no es solo el sitio, sino **cómo se construyó**: por
una sola persona, en pareja con [Claude Code](https://claude.com/claude-code), con un método
pensado para que el trabajo con IA sea **verificable y seguro**. Todo ese proceso está
documentado aquí.

> **English summary.** Personal academic platform (Next.js 16, Supabase, Cloudflare Workers AI)
> built by a sociologist, pair-programming with Claude Code. The repo documents the
> *process*: persistent AI context files, branch-per-session, human approval before
> production, verification against real systems, and the lessons from what went wrong.
> Start with [`docs/proceso-con-ia.md`](docs/proceso-con-ia.md) (Spanish).

---

## Qué incluye

- **Publicaciones y series.** Artículos en Markdown con categorías y etiquetas; *series* de
  textos que el autor decide agrupar (capítulos de un libro por entregas) desde un panel.
- **Libros, recursos HTML, cómics y tableros de datos**, gratuitos o de pago.
- **Pagos con PayPal** con enlaces de acceso por correo, caducidad de accesos y webhooks
  firmados e idempotentes. Donaciones.
- **Asistente de IA** en un Cloudflare Worker: recuperación híbrida (léxica + semántica),
  tres skills de análisis (sociológica, histórica, política) y regla de «no tengo
  información» antes que improvisar.
- **Panel de administración**: contenido, ventas, métricas, series, observabilidad.
- **Suscripción por correo** con doble confirmación, servicios de consultoría con
  cotizaciones, conversión de moneda *referencial*.
- **SEO/GEO** cuidado (JSON-LD, sitemap, canonical) y **accesibilidad** auditada
  automáticamente.

## Cómo está hecho

| Capa | Tecnología |
|---|---|
| Web | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4 |
| Datos | PostgreSQL (Supabase) con Prisma; Supabase Storage |
| IA | Cloudflare Workers + Workers AI (Llama 3.1 8B), D1 (FTS5), Vectorize, KV |
| Pagos y correo | PayPal Orders API v2, Resend |
| Despliegue | Vercel (web) y Cloudflare (Worker), automáticos desde `main` |
| Calidad | GitHub Actions (auditoría de dependencias, revisión asistida), Dependabot |

Diagrama y detalle en [`docs/arquitectura.md`](docs/arquitectura.md); las razones de cada
decisión, en [`docs/decisiones.md`](docs/decisiones.md).

## El proceso asistido por IA

El método se resume en cuatro ideas (desarrolladas en
[`docs/proceso-con-ia.md`](docs/proceso-con-ia.md)):

1. **Memoria persistente en el repositorio.** [`CLAUDE.md`](CLAUDE.md) describe el proyecto y
   sus reglas técnicas; [`AGENTS.md`](AGENTS.md) define cómo trabajar (reglas duras y
   misiones por sesión). Cada error costoso se convierte en una regla escrita.
2. **Una rama por sesión y aprobación humana antes de producción.** La IA propone y
   prueba; el autor decide y aprueba. Nada llega a `main` sin su OK.
3. **Verificar contra el sistema real**: base de datos local para ensayar migraciones,
   navegador automatizado para recorrer los flujos, auditoría de accesibilidad automática
   y comprobación del despliegue en vivo, incluidos los casos de fallo.
4. **Decir qué no se probó.** Cada entrega indica sus límites.

Para dimensionar el trabajo (cifras a la fecha de este README; reproducibles con
`git shortlog -sn main` y `git ls-files`): más de 90 *commits* en `main`, la mayoría
escritos por Claude bajo supervisión; unas 27 000 líneas de TypeScript, 57 páginas y 76 rutas
de API.

## Seguridad

El sitio maneja pagos, contenido de pago y un asistente público, por lo que la seguridad se
trata como parte del diseño: defensa en profundidad, acceso a datos solo desde el servidor,
seguridad por fila en todas las tablas, webhooks firmados, secretos fuera del repositorio y
cadena de suministro vigilada. Descripción completa en
[`docs/seguridad.md`](docs/seguridad.md). **Para reportar una vulnerabilidad:**
[`SECURITY.md`](SECURITY.md).

## Ejecutar en local

Requisitos: Node 24 y una base PostgreSQL (local o Supabase).

```bash
git clone https://github.com/rauldubon95-ctrl/publicaciones-mis-ideas
cd publicaciones-mis-ideas
npm ci
cp .env.example .env.local     # completa los valores (ver el archivo)
npx prisma db push             # crea las tablas en tu base
npm run dev                    # http://localhost:3000
```

Compuertas de calidad antes de proponer un cambio:

```bash
npx tsc --noEmit
(cd workers/sociologia && npx tsc --noEmit)
npm run build
npm test                       # cobro, acceso y respaldo, contra una base local
```

> Las funciones de pago, correo y el asistente de IA necesitan credenciales de esos
> servicios; sin ellas, el resto del sitio funciona.

## Estructura

```
app/                páginas y rutas de API
components/         interfaz
lib/                lógica de dominio
prisma/             esquema de datos
migrations/sql/     migraciones versionadas
workers/sociologia/ Worker de IA (Cloudflare)
docs/               arquitectura, decisiones, seguridad, proceso, diseños y playbooks
.github/            CI y Dependabot
proxy.ts            capa de entrada: CSP con nonce, filtro de bots, guardia de /api/admin
```

## Licencia y contenido

El **código** está bajo la licencia [Apache-2.0](LICENSE). Los textos publicados en el sitio,
sus imágenes y la identidad personal del autor viven en la base de datos y el
almacenamiento del sitio, no en este repositorio, y **no quedan cubiertos por esa
licencia**. Tampoco la cubre el juego «Observatorio: los tres clásicos» (`lib/juego/observatorio-gratis.html`
y `public/juego/`): todos los derechos reservados, salvo sus tipografías, que usan la SIL Open Font License 1.1. La carpeta `.agents/` contiene una *skill* de terceros
([`modern-web-guidance`](https://github.com/GoogleChrome/modern-web-guidance), Apache-2.0).
