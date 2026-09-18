Documento de Cierre: Hito 9 (fix) — nombre propio por reserva (`Booking.contactName`)

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Tarea del tracker: `hito9-fix-booking-name`
Estado: implementado y verificado contra Postgres real (Docker `core-reservas-db`), API real y navegador
real (Playwright, fuera del repo). **No se hizo commit ni `git add`** (fuera del alcance del departamento).

## 1. Resumen

`findOrCreatePublicUser` reutiliza el `User` por `(tenantId, phoneNumber)` sin actualizar el nombre, así que
toda reserva hecha con el mismo teléfono aparecía a nombre de la primera (verificado antes del fix: 1 `User`
con 5 reservas). Decisión del founder (Opción 2): cada `Booking` guarda el nombre de SU formulario; el `User`
mantiene su registro global por teléfono y su nombre NO se sobrescribe desde input público. La regla de
find-or-create por teléfono no cambia.

- Nueva columna nullable `Booking.contactName`. Reservas antiguas = `null`, sin backfill.
- Regla de lectura única en todo el sistema: `contactName ?? user.name`.
- Cero dependencias nuevas, cero endpoints nuevos, cero cambios en auth/honeypot/rate limits.

Gate 4.1 aprobado explícitamente por el founder SOLO para esta migración. No se necesitó ningún otro gate.

## 2. Migración

Nombre del campo: `contactName` (agnóstico de nicho; describe "el nombre de contacto con el que se hizo esta
reserva", sin terminología de negocio). `prisma/schema.prisma`, modelo `Booking`:

```prisma
contactName String?
```

Generada primero con `npx prisma migrate dev --create-only --name add_booking_contact_name` para mostrar el
SQL ANTES de aplicarlo, y comprobar que solo contiene un `ADD COLUMN`. Luego aplicada con
`npx prisma migrate dev`.

```sql
-- prisma/migrations/20260918185119_add_booking_contact_name/migration.sql
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "contactName" TEXT;
```

```
$ npx prisma migrate status
5 migrations found in prisma/migrations

Database schema is up to date!
```

Cliente Prisma regenerado (`✔ Generated Prisma Client (v6.19.3)`).

## 3. Cambios

### Backend (`apps/api/src`)

- `validation/booking-contact-name.rules.ts` (nuevo, funciones puras): `normalizeContactName`,
  `resolveContactNameForCreate(explicit, userName)`, `resolveBookingContactName(booking, userName)`.
- `schemas/booking.schema.ts`: `createBookingSchema` gana `contactName` opcional (si se envía no puede estar
  en blanco; reutiliza `isNonBlankName`).
- `services/booking.service.ts#createBooking`: guarda `contactName = explícito ?? nombre del User elegido`.
  `assertUserBelongsToTenant` ahora devuelve el `User` (antes `void`) para tomar su nombre sin otra consulta.
  El disparo del email de estado pasa `contactName` de la reserva.
- `services/public-booking.service.ts`: pasa `contactName: input.name` a `createBooking`; el `User`
  existente conserva su nombre (sin tocar `findOrCreatePublicUser`, solo su comentario). El email al Operator
  recibe el nombre de la reserva.
- `services/notification.service.ts`: `NewBookingPendingNotificationInput.customer: User` sustituido por
  `customerName: string` (ya resuelto); `BookingStatusUpdateNotificationInput` gana `contactName: string | null`
  y el saludo usa `contactName ?? user.name`.
- Plantillas (`infrastructure/email/templates/*`): SIN cambios; ya recibían `customerName` y aplican
  `escapeHtml`. Solo cambia qué nombre se les pasa.
- Respuestas de API: todas las que devuelven un `Booking` son la fila Prisma cruda
  (`POST/GET/GET :id/PATCH /api/bookings`), por lo que exponen `contactName` sin más cambios. Ningún endpoint
  embebe `Booking` (verificado por grep: no hay `include`/`select` en `apps/api/src`).

### Frontend (`apps/web`)

- `types/booking.ts`: `BookingDto.contactName: string | null`.
- `lib/booking-lookups.ts`: helper puro `getBookingClientName(booking, userMap)` (`contactName ?? user.name`;
  en blanco = ausente; último recurso "Cliente no disponible").
- Sitios cambiados (grep exhaustivo de `getUserName`, `user.name`, `.name`, `BookingDto` en `apps/web`):
  1. `app/(dashboard)/booking-agenda-view.tsx` — nombre en la tarjeta de la Agenda.
  2. `app/(dashboard)/booking-calendar-view.tsx` — título del evento (`events`), y `clientName` del chip y del
     HoverCard. **Archivo con cambios ajenos sin commitear (Diseño)**: solo se tocaron el import y 2 líneas de uso
     (`getUserName` -> `getBookingClientName`); nada más.
- Sitios revisados que NO necesitan cambio: KPIs y tarjetas de `app/(dashboard)/page.tsx` (no muestran nombres),
  badge del sidebar (idem), `app/(dashboard)/clients/page.tsx` (lista `User`s, no reservas),
  `components/public/step4-confirmation.tsx` (no muestra el nombre del cliente, solo negocio/servicio/recurso/hora/
  teléfono), `booking-form-dialog.tsx` (elige un `User` existente y envía `userId`; el backend guarda su nombre en
  `contactName`; no se añadió un campo de nombre nuevo, no fue pedido).

### Documentación

`apps/api/CLAUDE.md`, `apps/web/CLAUDE.md` (sección añadida al final, junto a los cambios ajenos ya presentes),
`docs/architecture.md` (viñeta en Hito 9), este documento.

## 4. Decisiones y desviaciones

1. **Nombre `contactName`**: agnóstico y descriptivo; `name` se descartó por ambiguo frente a `User.name`.
2. **Normalización**: `contactName` se guarda con `trim()`; un valor en blanco cuenta como ausente (en escritura
   cae al nombre del `User`; en lectura cae a `user.name`). `User.name` sigue guardándose tal cual (sin trim),
   comportamiento previo intacto.
3. **`POST /api/bookings` sin `contactName`** guarda una copia (snapshot) del nombre del `User` en ese momento,
   como pidió el encargo. Si más adelante se edita `User.name` (`PATCH /api/users/:id`), las reservas ya creadas
   conservan el nombre con el que se hicieron; solo las reservas `null` siguen al `User`.
4. **`assertUserBelongsToTenant` devuelve el `User`** (cambio de firma interno, no exportado).
5. **`sendNewBookingPendingNotification` cambia de firma** (`customer: User` -> `customerName: string`): el único
   uso de `customer` era `.name`. Único llamador: `public-booking.service.ts`.
6. **Sin campo de nombre en `booking-form-dialog.tsx`**: la API acepta `contactName`, la UI del Operator aún no lo
   expone (el formulario elige un cliente existente). Ver pendientes.
7. **Tests**: `apps/api` y `apps/web` no tienen runner y no se pueden añadir dependencias; se usa `node:test` vía el
   `tsx` ya presente (mismo patrón que `apps/web/lib/calendar-range.test.ts`). El `.test.ts` de `apps/api` queda
   dentro de `src` y por tanto `tsc` lo compila también a `dist` (inocuo).

## 5. Verificación (salida real)

Servidores `apps/api` (puerto 4000) y `apps/web` (3000) levantados por mí y **apagados al terminar** (comprobado:
`lsof -i :4000 -i :3000` sin resultados). `apps/api` se arrancó con `RESEND_API_KEY` sustituida por un valor
ficticio para que NINGÚN email real saliera durante las pruebas. Tenant de prueba nuevo
(`hito9g-verify-<timestamp>`), Operator `TENANT_ADMIN`, 1 `Resource`, 1 `Service`. Nada se borró de Postgres; las
credenciales/JWT no se imprimieron.

### 5.1 Checks estáticos y unitarios

```
$ (apps/api) npx tsc --noEmit -p tsconfig.json     -> exit 0, sin salida
$ (apps/api) npx eslint src                        -> exit 0, sin salida
$ (apps/web) npx tsc --noEmit                      -> exit 0, sin salida
$ (apps/web) npx eslint                            -> exit 0, sin salida
$ npm run build:server                             -> "tsc -p tsconfig.json", sin errores
$ npm run build:client                             -> Next build OK; rutas: / /_not-found /[slug] /clients /login /resources /services /settings /team
$ npx tsx --test apps/web/lib/booking-lookups.test.ts apps/api/src/validation/booking-contact-name.rules.test.ts
  ℹ tests 9   ℹ pass 9   ℹ fail 0
```

### 5.2 Reservas públicas con el mismo teléfono

```
POST /api/public/tenants/<slug>/bookings  {"name":"Ana Garcia","phoneNumber":"+34699000111",...}     -> 201 {"success":true,"data":{"status":"PENDING"}}
POST /api/public/tenants/<slug>/bookings  {"name":"Beatriz Lopez","phoneNumber":"+34699000111",...}  -> 201 {"success":true,"data":{"status":"PENDING"}}

 user_name  |  contactName  |      startTime
------------+---------------+---------------------
 Ana Garcia | Ana Garcia    | 2026-09-21 09:00:00
 Ana Garcia | Beatriz Lopez | 2026-09-21 10:00:00

 users_for_phone = 1
```

Ambas reservas guardan su propio nombre y el `User` conserva el nombre A.

### 5.3 `POST /api/bookings` y `GET`

```
POST /api/bookings sin contactName            -> True 'Ana Garcia'   (nombre del User)
POST /api/bookings con contactName "Carla Ruiz" -> True 'Carla Ruiz'
POST /api/bookings con contactName "   "        -> 400 VALIDATION_ERROR "contactName must not be blank."

GET /api/bookings (startTime, contactName, status):
2026-09-21T09:00:00.000Z 'Ana Garcia'    PENDING
2026-09-21T10:00:00.000Z 'Beatriz Lopez' PENDING
2026-09-21T11:00:00.000Z 'Ana Garcia'    PENDING
2026-09-21T12:00:00.000Z 'Carla Ruiz'    PENDING
2026-09-21T14:00:00.000Z None            PENDING     <- reserva "antigua" (contactName NULL)
GET /api/bookings/:id (antigua) -> 'contactName' in data: True, valor None
GET /api/users -> ['Ana Garcia']
```

La reserva "antigua" de la prueba se simuló con un `UPDATE ... SET "contactName" = NULL` sobre una fila del
propio tenant de prueba. Además, en la BD real hay filas antiguas genuinas: `select count(*) filter (where
"contactName" is null) ... from "Booking"` -> `legacy_null = 91, total = 96` (las 5 no nulas son de esta
verificación); siguen mostrando el nombre del `User`.

### 5.4 Emails (contenido; NO entrega)

Con `resendClient.emails.send` sustituido por un capturador en un script tsx fuera del repo
(`/tmp/h9g/capture*.ts`), invocando los servicios reales contra la BD real:

```
SUBJECT: Confirmado: tu reserva en Verificacion 9g | GREETING: Hola Beatriz Lopez,<br | raw <b> present: false
SUBJECT: Confirmado: tu reserva en Verificacion 9g | GREETING: Hola Eve &lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;,<br | raw <b> present: false
operator emails captured: 1 | contains Beatriz Lopez: true | contains Ana Garcia: false
```

El `User` de esas reservas se llama "Ana Garcia" y tiene email; el email del cliente y el del Operator usan el
nombre de la reserva ("Beatriz Lopez"), y el HTML del nombre se escapa igual que antes. Las 3 confirmaciones
`PENDING -> CONFIRMED` reales por `PATCH` (con `expectedStatus`) devolvieron `200` y su `contactName`; el envío
falló de forma segura por la key ficticia (`[notification] Resend rejected ... API key is invalid`, sin PII), sin
afectar la respuesta.

### 5.5 Navegador real (Playwright, `/tmp/qa-project-tanda2/h9g.mjs`, fuera del repo)

Login real como Operator, navegación al 21 sep:

```
AGENDA text has Beatriz Lopez: 1
AGENDA Ana Garcia count: 3          (09:00Z, 11:00Z confirmadas + la reserva antigua NULL que cae al User)
AGENDA Carla Ruiz: 1
AGENDA Eve escaped literal: 1       (el nombre con HTML se pinta como texto literal)
CALENDAR event title count Beatriz Lopez: 1
HOVERCARD Beatriz Lopez -> Beatriz Lopez
CALENDAR event title count Ana Garcia: 3
HOVERCARD Ana Garcia -> Ana Garcia
```

Capturas (no versionadas): `/tmp/h9g/agenda.png`, `/tmp/h9g/hover-Beatriz.png`, `/tmp/h9g/hover-Ana.png`.
Agenda y HoverCard muestran nombres distintos para el mismo cliente (mismo `User`).

## 6. NO verificado

- **Entrega real de email**: sigue bloqueada por el sandbox de Resend; solo se verificó el contenido renderizado y
  el nombre pasado a las plantillas (capturador), no que llegue a una bandeja.
- **Paso 4 del portal** y **formulario de reserva**: sin cambios, por lo tanto sin prueba nueva de navegador
  (el Paso 4 no muestra el nombre del cliente; el formulario no tiene campo de nombre).
- Vista Mes/Semana del Calendario y accesibilidad de teclado del HoverCard: no probadas en este fix (solo Día).
- Rendimiento con volúmenes grandes: no aplica (columna nullable sin índice).

## 7. `git diff --stat` (archivos de esta tarea)

```
 apps/api/CLAUDE.md                                 | 17 ++++++++
 apps/api/src/schemas/booking.schema.ts             |  7 ++++
 apps/api/src/services/booking.service.ts           | 13 ++++--
 apps/api/src/services/notification.service.ts      | 19 ++++++---
 apps/api/src/services/public-booking.service.ts    | 12 +++++-
 apps/web/app/(dashboard)/booking-agenda-view.tsx   |  4 +-
 apps/web/app/(dashboard)/booking-calendar-view.tsx | 46 +++++++++++++++++++--- (incluye cambios ajenos de Diseño; los míos: import + 2 líneas)
 apps/web/lib/booking-lookups.ts                    | 22 +++++++++++
 apps/web/types/booking.ts                          |  7 ++++
 prisma/schema.prisma                               |  5 +++
```

Más `apps/web/CLAUDE.md` y `docs/architecture.md` (secciones añadidas; `apps/web/CLAUDE.md` ya llevaba cambios ajenos),
y archivos nuevos: `prisma/migrations/20260918185119_add_booking_contact_name/migration.sql`,
`apps/api/src/validation/booking-contact-name.rules.ts`, `apps/api/src/validation/booking-contact-name.rules.test.ts`,
`apps/web/lib/booking-lookups.test.ts`, este documento.

## 8. Pendientes

1. Decidir si el Operator debe poder editar/introducir `contactName` desde `booking-form-dialog.tsx` (la API ya lo
   acepta).
2. Cuando Resend deje de estar en sandbox: prueba de entrega real de los 3 emails con el nombre de la reserva.
3. Opcional: backfill de reservas antiguas (hoy `null` -> nombre del `User`, que es el mismo error histórico que
   se decidió no reescribir; requiere aprobación aparte si se quisiera).
4. Conocido y no tocado (heredado del Hito 8): el tope de 3 `PENDING` / 5 creaciones por 24h es por
   `(tenantId, phoneNumber)`, es decir, compartido entre personas distintas que usan el mismo teléfono.
