# Respaldo y restauración

El plan gratuito de Supabase no hace respaldos automáticos. El sitio permite descargar una copia
desde **`/admin/configuracion`, sección 5**.

| Botón | Qué trae |
|---|---|
| Textos y datos | Todas las tablas en JSON (salvo sesiones y registros de seguridad) y cada texto en Markdown |
| Libros · Cómics · Tableros | Los archivos de cada almacén, con sus carpetas |

**No trae** las claves del sitio (viven en Vercel y Cloudflare) ni el índice del asistente, que se
vuelve a crear desde el panel.

**Contiene datos personales** (correos de suscriptores y compradores) y los enlaces de acceso de las
compras. Guárdalo en un lugar privado; nunca en este repositorio, que es público.

## Restaurar los datos

Sirve para levantar el sitio en una base **nueva y vacía**. El programa no borra ni reemplaza: si
encuentra filas, se detiene; y si algo falla a la mitad, no deja nada escrito.

Desde la versión del código que corresponda a la fecha del respaldo:

```bash
npm ci
```

```bash
DATABASE_URL="postgresql://…base-nueva…" DIRECT_URL="postgresql://…base-nueva…" npx prisma db push
```

```bash
DATABASE_URL="postgresql://…base-nueva…" npx tsx scripts/restaurar-respaldo.ts respaldo-rauldubon-datos-AAAA-MM-DD.zip
```

Después:

1. Crea los almacenes con los nombres `libros` y `datos` (**privados**) y `comics` (público), y sube
   el contenido de cada ZIP conservando las carpetas.
2. Las direcciones guardadas (portadas, PDF, tableros y cómics) incluyen el dominio del proyecto de
   Supabase: si el proyecto es otro, hay que actualizarlas en la base.
3. Cambia en Vercel las variables de la base y de Supabase, y vuelve a desplegar.
4. En el panel, sincroniza el asistente (`/admin/embed-backfill`).

## Qué está probado

`npm test` descarga un respaldo, lo restaura en una base vacía y compara fila por fila. Los pasos 1 a 4
dependen de cuentas externas y **no** se han ensayado.
