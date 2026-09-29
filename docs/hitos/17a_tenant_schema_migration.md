# Hito 17a — Migración de esquema `Tenant`: `coverImageUrl` + `currencyCode`

**Gate 4.1 aprobado explícitamente por el founder**, acotado a esto y solo esto: añadir a
`prisma/schema.prisma`, modelo `Tenant`, 2 campos nuevos y aditivos:

- `coverImageUrl String?` — mismo patrón que `logoUrl` ya existente.
- `currencyCode String` con un valor por defecto razonado.

Desbloquea, como trabajo **futuro no implementado en este hito**, el selector de Mood/Dashboard y el
panel de Finanzas (`docs/hitos/16d_finanzas_analytics_spec.md`). Este hito NO implementa ninguno de
los dos, NO toca `components/public/**` ni `components/dashboard/sidebar.tsx`, y NO añade
dependencias nuevas.

## 1. Resumen

| | |
|---|---|
| Migración | `20260928212802_add_tenant_cover_and_currency` |
| Tipo | Aditiva, sin `DROP`/`ALTER` destructivo, sin backfill manual |
| Endpoint tocado | `PATCH /api/tenants/:id/branding` (existente, Hito 7 — extendido, no creado) |
| Endpoints nuevos | Ninguno |
| Dependencias nuevas | Ninguna |
| Tipos web | `apps/web/types/tenant.ts#TenantBrandingDto` |

## 2. Migración de esquema

`prisma/schema.prisma`, modelo `Tenant`:

```prisma
model Tenant {
  ...
  logoUrl        String?
  coverImageUrl  String?
  primaryColor   String
  secondaryColor String

  timezone       String
  businessHours  Json
  configJson     Json?     @default("{}")
  whatsappNumber String
  currencyCode   String    @default("EUR")
  ...
}
```

Generada primero como `--create-only` para inspección antes de aplicar:

```bash
npx prisma migrate dev --create-only --name add_tenant_cover_and_currency
```

SQL exacto generado (`prisma/migrations/20260928212802_add_tenant_cover_and_currency/migration.sql`),
verificado línea por línea antes de aplicar — **solo 2 `ADD COLUMN`, nada más**:

```sql
-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "coverImageUrl" TEXT,
ADD COLUMN     "currencyCode" TEXT NOT NULL DEFAULT 'EUR';
```

Aplicada contra Postgres real (`core-reservas-db`, sin detener ni reiniciar el contenedor):

```bash
npx prisma migrate dev
```

```
Applying migration `20260928212802_add_tenant_cover_and_currency`
Your database is now in sync with your schema.
✔ Generated Prisma Client (v6.19.3) to ./node_modules/@prisma/client in 37ms
```

`coverImageUrl` es `NULL`-able sin default: las filas existentes quedan en `NULL` (mismo patrón que
`logoUrl`). `currencyCode` es `NOT NULL` con `DEFAULT 'EUR'`: Postgres aplica el default a las filas
existentes al vuelo, sin necesidad de un `UPDATE` de backfill separado — no hay ventana en la que una
fila quede con un valor inválido o `NULL` en una columna `NOT NULL`.

## 3. Decisión razonada: `currencyCode` por defecto = `'EUR'`

Instrucción de la tarea: revisar primero `docs/hitos/16d_finanzas_analytics_spec.md` y otros
documentos por pistas de mercado objetivo; si no hay pista, usar `EUR` (founder en España).

**Sí hubo pista, y apunta a `EUR`:**

- `docs/hitos/16d_finanzas_analytics_spec.md` (líneas 25-26, 100-119) confirma que `Tenant` no tenía
  ningún campo de moneda hasta ahora y recomienda `Tenant.currencyCode` como la migración aditiva
  correcta — pero no fija el valor por defecto, lo deja "a evaluar por el founder bajo el gate 4.1"
  (línea 298).
- `docs/hitos/15a_analisis_competitivo.md` (líneas 23, 38) identifica el mercado objetivo
  explícitamente: **"Pequeños negocios en España/LatAm"**, y su competidor más cercano (TuCalendi,
  "jugador español/hispanohablante") tiene planes de entrada en **EUR** (9-25 €/mes).
- `docs/hitos/14e_concierge_onboarding_runbook.md` usa `Europe/Madrid` como zona horaria de ejemplo
  del onboarding.
- El único documento que usa USD (`docs/hitos/15b_precios_monetizacion.md`) lo hace con un descargo
  explícito en su propia primera línea: *"Toda cifra en USD de este documento es una estimación de
  trabajo propia del CMO, no un [dato de mercado objetivo]"* — es decir, es una unidad de trabajo
  interna del CMO para modelar costes propios (VPS, dominio), no una señal de en qué moneda facturan
  los `Tenant`s reales del sistema. No contradice la señal de mercado de `15a`.

**Decisión:** `currencyCode` por defecto = `'EUR'`. Coincide además con la instrucción de fallback
(founder radicado en España), así que no hay tensión entre "seguir la pista documental" y "usar el
fallback por defecto" — ambas apuntan al mismo valor.

**Limitación declarada:** esto es un default de fila nueva/existente, no una detección de mercado por
tenant. Un negocio real en LatAm o fuera de la eurozona necesitará `PATCH .../branding` con su
`currencyCode` real tras el alta — el mismo patrón que ya existe hoy para `primaryColor`/
`secondaryColor` (el founder/negocio los ajusta tras el alta, no se infieren).

## 4. Endpoint extendido: `PATCH /api/tenants/:id/branding`

**Ningún endpoint nuevo.** Se extendió el mismo endpoint del Hito 7, Tanda 3, Fase 6
(`authenticate` + `authorize('TENANT_ADMIN')`, ya autenticado y ya aprobado):

- `apps/api/src/schemas/tenant.schema.ts#updateTenantBrandingSchema` gana `coverImageUrl` (mismo
  patrón que `logoUrl`: `z.string().url().nullable()`) y `currencyCode` (`z.string().refine(isValidCurrencyCode, ...)`,
  **no** `.nullable()` porque la columna es `NOT NULL`). Sigue `.partial().strict()`: ambos opcionales,
  cualquier otro campo del body sigue devolviendo `400 VALIDATION_ERROR` (verificado en vivo, sección 6).
- `apps/api/src/validation/tenant.rules.ts#isValidCurrencyCode` — nueva regla pura, mismo patrón
  ligero que `isValidHexColor`: comprueba forma (3 letras mayúsculas, `^[A-Z]{3}$`), **no** una lista
  real de códigos ISO 4217 (documentado explícitamente como limitación, igual que `isValidHexColor`
  no valida que un color "exista").
- `apps/api/src/services/tenant.service.ts#updateTenantBranding` re-valida `currencyCode` (defensa en
  profundidad, mismo patrón que `primaryColor`/`secondaryColor`) y añade ambos campos al `data` del
  repositorio solo si vienen definidos en el input (mismo patrón `!== undefined` que el resto del
  método).
- `createTenantSchema`/`updateTenantSchema` (rutas de plataforma, `platformAuth`, `POST`/`PATCH`
  `/api/tenants` y `/api/tenants/:id`) **NO se tocaron** — fuera del alcance aprobado. Un
  `POST /api/tenants` nuevo simplemente recibe el `DEFAULT` de Postgres para `currencyCode` y `NULL`
  para `coverImageUrl` (verificado en vivo, sección 6).

## 5. `GET`s que devuelven `Tenant`

`GET /api/tenants/:id` (el que usa el dashboard vía `apps/web/lib/api-server.ts#getTenantBranding`) y
`GET /api/tenants` (listado de plataforma) devuelven la fila Prisma **cruda** —
`tenant.controller.ts#getTenantById`/`listTenants` hacen `res.json({ success: true, data: tenant })`
sin ningún DTO intermedio en el backend (mismo patrón ya documentado para `Booking.contactName` en el
fix `09g`). Esto significa que **ambos campos nuevos ya se exponen sin ningún cambio de código en el
backend** — el cliente Prisma regenerado (`prisma generate`, parte de `prisma migrate dev`) ya incluye
`coverImageUrl`/`currencyCode` en el tipo `Tenant`. No es una asunción: verificado con un `GET` real
tras el `PATCH` de prueba (sección 6.3) — ambos campos vienen en la respuesta con los valores
correctos.

`GET /api/public/tenants/:slug` (el DTO del portal público, `PublicTenantDto`) **NO** se tocó: excluye
deliberadamente `id`/`whatsappNumber`/`configJson` desde el Hito 8 y esta tarea no pidió añadir
`coverImageUrl`/`currencyCode` a esa superficie pública — hacerlo sería empezar a construir el
selector de Mood/panel de Finanzas, explícitamente fuera de alcance.

## 6. Tipos (`apps/web`)

`apps/web/types/tenant.ts#TenantBrandingDto` (el DTO que espeja la forma real de
`GET`/`PATCH /api/tenants/:id/branding`) gana `coverImageUrl: string | null` y `currencyCode: string`.
**Ningún componente los lee ni los escribe todavía** — `/settings`
(`app/(dashboard)/settings/page.tsx`) sigue enviando solo `logoUrl`/`primaryColor`/`secondaryColor` en
su `PATCH` (el endpoint es `.partial()`, así que omitirlos es válido y no los toca; verificado que el
build/typecheck de `apps/web` sigue en verde sin tocar ese componente). Cablear un input de portada o
de moneda en `/settings`, un selector de Mood o un panel de Finanzas es trabajo de un hito posterior.

## 7. Verificación (Postgres real + API real)

### 7.1 `npx prisma migrate status`

Antes de la migración:
```
5 migrations found in prisma/migrations
Database schema is up to date!
```

Después de aplicarla:
```
6 migrations found in prisma/migrations
Database schema is up to date!
```

### 7.2 `SELECT` directo contra Postgres — filas existentes

23 `Tenant`s preexistentes del historial de hitos anteriores, confirmados con `docker exec
core-reservas-db psql`:

```sql
SELECT count(*) AS total,
       count(*) FILTER (WHERE "currencyCode" = 'EUR') AS eur_count,
       count(*) FILTER (WHERE "coverImageUrl" IS NULL) AS null_cover
FROM "Tenant";
```
```
 total | eur_count | null_cover
-------+-----------+------------
    23 |        23 |         23
```

Las 23 filas existentes: `currencyCode = 'EUR'` (el default elegido), `coverImageUrl IS NULL`. Cero
filas con valores inesperados.

### 7.3 `PATCH`/`GET` real contra un `Tenant` de prueba (Postgres + API reales)

Servidor real levantado con `npm run dev:server` contra `core-reservas-db` (sin tocar el contenedor).
Tenant de prueba `hito17-verify-<timestamp>` creado vía `POST /api/tenants` (platform auth), operador
sembrado (`seed:operator`), sesión real vía `POST /api/auth/login`.

**`POST /api/tenants` sin `currencyCode`/`coverImageUrl` en el body** → `201`, respuesta ya incluye
`"coverImageUrl": null, "currencyCode": "EUR"` (el `DEFAULT` de Postgres, sin que el servicio los
mencione en absoluto).

**`PATCH /api/tenants/:id/branding`** con `{"coverImageUrl":"https://example.com/cover.jpg","currencyCode":"USD"}`
→ `200`, respuesta:
```json
{
  "coverImageUrl": "https://example.com/cover.jpg",
  "currencyCode": "USD",
  ...
}
```

**`GET /api/tenants/:id` posterior** → `200`, misma fila, mismos 2 valores — confirma persistencia real
(no solo el eco de la respuesta del `PATCH`).

**Confirmado también con un `SELECT` directo** (no solo confiando en la API):
```sql
SELECT slug, "coverImageUrl", "currencyCode" FROM "Tenant" WHERE id = '<id>';
```
```
           slug            | coverImageUrl              | currencyCode
---------------------------+-----------------------------+--------------
 hito17-verify-1790631066  | https://example.com/cover.jpg | USD
```

**Validación de rechazo, todas verificadas en vivo:**
- `{"currencyCode":"eur"}` (minúsculas) → `400 VALIDATION_ERROR` ("must be a 3-letter uppercase ISO 4217 code").
- `{"whatsappNumber":"+34611111111"}` (campo fuera de alcance) → `400 VALIDATION_ERROR` ("Unrecognized key") — el `.strict()` sigue intacto, el endpoint sigue sin poder tocar nada fuera de los 5 campos de branding.
- `{"currencyCode":null}` → `400 VALIDATION_ERROR` ("expected string, received null") — coherente con la columna `NOT NULL`.
- `{"coverImageUrl":null}` → `200`, se guarda `NULL` correctamente (nullable, como `logoUrl`).

**Limpieza:** el tenant de prueba se soft-deleted (`DELETE /api/tenants/:id` con `X-Platform-Key`,
mismo patrón que el resto del repo — nunca un `DELETE` físico), el proceso `dev:server` se detuvo, y
`core-reservas-db` se dejó exactamente como estaba (contenedor nunca detenido ni reiniciado).

### 7.4 `tsc`, `eslint`, `build`

```
npm run typecheck --workspace=apps/api   # limpio
npm run lint:server                       # limpio
npm run build:server                      # limpio
```

Web, bajo el cerrojo `/tmp/alpha-web.lock`:
```
npm run typecheck --workspace=apps/web    # limpio (next typegen && tsc --noEmit)
npm run lint:client                       # limpio
npm run build:client                      # limpio (next build, 9 rutas, sin errores)
```

### 7.5 Tests (`node:test`)

Se añadió lógica de validación nueva al schema Zod del endpoint (`isValidCurrencyCode`), así que se
añadió `apps/api/src/validation/tenant.rules.test.ts` (5 casos: acepta mayúsculas de 3 letras, rechaza
minúsculas/mixtas, rechaza longitud incorrecta, rechaza caracteres no-letra, y documenta
explícitamente que NO valida contra la lista real ISO 4217, mismo patrón que `isValidHexColor`).

```bash
npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/validation/tenant.rules.test.ts
# ✔ 5 tests, 0 fail
```

Suite completa del monorepo:
```bash
npm test
# ℹ tests 290
# ℹ suites 35
# ℹ pass 290
# ℹ fail 0
```
(285 preexistentes + 5 nuevos de `isValidCurrencyCode`; nada se rompió.)

## 8. `git diff --stat`

```
 apps/api/CLAUDE.md                             | 25 +++++++++++++++++++
 apps/api/src/controllers/tenant.controller.ts  | 10 +++++---
 apps/api/src/routes/tenant.routes.ts           | 13 +++++-----
 apps/api/src/schemas/tenant.schema.ts          | 36 +++++++++++++++++++--------
 apps/api/src/services/tenant.service.ts        | 33 +++++++++++++++++-------
 apps/api/src/validation/tenant.rules.ts        | 10 ++++++++
 apps/web/CLAUDE.md                             | 11 ++++++++
 apps/web/types/tenant.ts                       | 14 +++++++++++
 docs/architecture.md                           |  7 ++++++
 prisma/schema.prisma                           | 11 ++++++++
 10 files changed, 140 insertions(+), 30 deletions(-)
```

Archivos nuevos (no rastreados, sin `git add`, según instrucción de la tarea):
- `apps/api/src/validation/tenant.rules.test.ts`
- `prisma/migrations/20260928212802_add_tenant_cover_and_currency/migration.sql`
- `docs/hitos/17a_tenant_schema_migration.md` (este archivo)

## 9. Fuera de alcance de este hito (deliberado)

- Selector de Mood/Dashboard — NO implementado.
- Panel de Finanzas — NO implementado.
- `components/public/**` — no tocado.
- `components/dashboard/sidebar.tsx` — no tocado.
- `createTenantSchema`/`updateTenantSchema` (rutas de plataforma) — no tocados; los 2 campos nuevos
  solo son editables vía `PATCH .../branding` por ahora.
- `PublicTenantDto` (portal público) — no expone los 2 campos nuevos.
- `/settings` UI — no gana ningún input nuevo para `coverImageUrl`/`currencyCode`.
- Dependencias nuevas — ninguna añadida.
