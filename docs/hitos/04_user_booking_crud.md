Documento de Cierre: Hito 4 - CRUD de User y Booking (Backend)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 4 (CRUD de `User` y `Booking`, solo backend)
Estado: Completado y Aprobado (revisado y verificado independientemente por
  el CEO — ver commit de este hito).

**Corrección de infraestructura (2026-09-16, detectada durante Hito 6):**
la migración `add_user_phone_unique_per_tenant` y toda la evidencia de la
sección 6, descritas como corridas "contra Postgres real en Docker", en
realidad corrieron contra un proceso `embedded-postgres` sobrante de una
sesión anterior que interceptaba `localhost:5432` en lugar del contenedor
Docker real (que permanecía `healthy` pero vacío). Detalle completo del
hallazgo y su corrección en `docs/hitos/02_tenant_crud.md` sección 0.1.
Impacto: ninguno en la lógica de negocio (la máquina de estados, el
anti-solapes y la validación cross-tenant son correctos y se
re-verificaron); la migración se re-aplicó desde cero contra el contenedor
Docker real sin error, y los datos de prueba de esta sección ya no
existen.

## 1. Resumen del Hito

Tercera feature real sobre el esqueleto de Hito 1 y el patrón establecido en
Hitos 2 y 3: CRUD de `User` (sin `DELETE`) y CRUD de `Booking` (sin `DELETE`
físico — cancelar es `PATCH { status: 'CANCELLED' }`), ambas entidades
scoped por `tenantId`, siguiendo la misma Clean Architecture ya usada para
`Tenant`/`Resource`/`Service` (routes → validate middleware → controllers →
services → repositories → prisma-client). Incluye una migración de esquema
aprobada explícitamente por el founder (índice único compuesto
`(tenantId, phoneNumber)` en `User`), una máquina de estados estricta para
`Booking.status`, un anti-solapes a nivel de aplicación dentro de una
transacción Prisma, y el primer módulo de enmascarado de PII del proyecto
(`src/utils/pii.ts`). Sin autenticación, sin UI (`apps/web` no se tocó).

## 2. Cambios de esquema

Un único cambio, aprobado explícitamente por el founder antes de ejecutarse:

```prisma
model User {
  ...
  @@unique([tenantId, phoneNumber])
  @@index([tenantId])
}
```

### Detalle de la migración

- **Verificación previa de duplicados:** antes de tocar el esquema se
  consultó la tabla `User` real (`prisma.user.count()` y un
  `GROUP BY "tenantId","phoneNumber" HAVING COUNT(*) > 1` vía
  `$queryRawUnsafe`). Resultado: `0` filas en la tabla y `0` grupos
  duplicados — la tabla estaba vacía (nadie había creado `User`s todavía,
  al no existir aún el CRUD). Migración segura de ejecutar.
- **Método de ejecución (desviación documentada):** `npx prisma migrate dev
  --name add_user_phone_unique_per_tenant` fue el comando solicitado, pero
  esta shell no tiene TTY interactivo y Prisma 6.19.3 rechaza `migrate dev`
  en modo no interactivo con un error duro (`"Prisma Migrate has detected
  that the environment is non-interactive, which is not supported"`),
  incluso con `CI=true` o `--create-only`. Se usó el flujo no interactivo
  oficialmente documentado por Prisma como equivalente:
  1. `npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`
     — genera el SQL diff contra la base real (ya confirmada al día con las
     migraciones antes de este paso).
  2. Se creó manualmente la carpeta
     `prisma/migrations/20260916185247_add_user_phone_unique_per_tenant/`
     con ese `migration.sql` (contenido exacto: una sola sentencia
     `CREATE UNIQUE INDEX "User_tenantId_phoneNumber_key" ON "User"("tenantId", "phoneNumber");`).
  3. `npx prisma migrate deploy` — aplica la migración y la registra en
     `_prisma_migrations`, igual que habría hecho `migrate dev`.
  4. `npx prisma generate` — regenera el Prisma Client con el nuevo índice.
  El resultado final en base de datos y en el historial de migraciones es
  idéntico al que habría producido `migrate dev` en una sesión interactiva;
  solo cambió la forma de invocar las mismas operaciones de Prisma. No se
  modificó ningún otro modelo o campo del esquema.
- `npx prisma migrate status` confirmó `Database schema is up to date!`
  antes de la migración (1 migración, la de Hito 2) y después (2
  migraciones).

## 3. Infraestructura local

Se reutilizó el mismo contenedor Docker de Hitos 2 y 3: `core-reservas-db`
(`postgres:16`), verificado `healthy` en el puerto `5432` (`docker ps`)
antes de tocar el esquema y durante todas las pruebas de este hito. No fue
necesario ningún cambio de infraestructura.

## 4. Backend implementado (`apps/api/src`)

### `User` (sin `DELETE`)

- `validation/user.rules.ts` — `isNonBlankName`, `isValidPhoneNumber`
  (formato E.164-ish permisivo: `+` opcional seguido de 6-15 dígitos).
- `schemas/user.schema.ts` — `createUserSchema` (Zod: `tenantId` UUID,
  `name` no vacío, `phoneNumber` con el formato anterior);
  `updateUserSchema` es `.strict()` y **solo** define `name` — un body que
  incluya `phoneNumber` (o cualquier otro campo) es rechazado con
  `400 VALIDATION_ERROR` por `validateBody` (decisión tomada: **rechazar
  con 400**, no ignorar en silencio, para que el cliente de la API se
  entere explícitamente de que ese campo no es editable).
- `repositories/user.repository.ts` — `create`, `findById`,
  `findByTenantAndPhone` (usa el índice único compuesto
  `tenantId_phoneNumber` generado por Prisma para el pre-check de
  duplicados, mismo patrón que `tenantRepository.findBySlug`), `findMany`
  (filtro opcional por `tenantId`), `update` (solo `name`). Sin
  `softDelete`.
- `services/user.service.ts` — verifica que el `Tenant` exista (404 si no)
  antes de crear; pre-chequea `(tenantId, phoneNumber)` vía
  `findByTenantAndPhone` y lanza `409 CONFLICT` si ya existe (mismo patrón
  que el `slug` de `Tenant` en Hito 2 — pre-check antes de insertar, no
  captura de la violación de Prisma `P2002`, ya que ese es el patrón
  realmente usado en este código base para `Tenant`). Ningún mensaje de
  error incluye el `phoneNumber` en texto plano — los conflictos se
  reportan solo por `tenantId`.
- `controllers/user.controller.ts` / `routes/user.routes.ts` — 4 rutas:
  `POST`, `GET` (list, `?tenantId=` opcional), `GET /:id`, `PATCH /:id`.
  **Sin `DELETE`** (decisión firme del founder).

### `Booking` (sin `DELETE` físico)

- `validation/booking.rules.ts` — `isEndAfterStart(start, end)`; la máquina
  de estados `isValidStatusTransition(from, to)` (ver sección 5.1);
  `ACTIVE_BOOKING_STATUSES = [PENDING, CONFIRMED]` (estados que bloquean un
  `resourceId` a efectos del anti-solapes).
- `schemas/booking.schema.ts` — `createBookingSchema` (Zod: 4 UUIDs +
  `startTime`/`endTime` vía `z.coerce.date()`, con `.refine` que repite la
  regla `endTime > startTime` como defensa adicional en el borde HTTP).
  `updateBookingSchema` es `.strict()` y **solo** define
  `status: z.enum(BookingStatus, ...)` — cualquier otro campo (`startTime`,
  `resourceId`, etc.) es rechazado con `400 VALIDATION_ERROR` (decisión
  tomada: **rechazar con 400**, igual que en `User`). Se verificó en el
  código fuente instalado (`node_modules/zod/v4/classic/schemas.d.ts`) que
  `z.nativeEnum` está deprecado en Zod 4.6.5 en favor de `z.enum(EnumObject)`
  — se usó la API vigente, no la deprecada.
- `repositories/booking.repository.ts` — `create`, `findById`, `findMany`
  (filtros `tenantId` obligatorio + `resourceId`/`userId`/`status`
  opcionales), `updateStatus` (única vía de escritura tras la creación),
  `findOverlapping` (ver sección 5.2) y `transaction()` (envuelve
  `prisma.$transaction`, manteniendo el import de `@prisma/client`
  confinado a este repositorio).
- `services/booking.service.ts` — orquesta, en este orden: validación de
  rango de fechas → existencia de `User`/`Resource`/`Service` **y**
  pertenencia al mismo `tenantId` (404 uniforme, ver sección 5.3) →
  `isActive` de `Resource`/`Service` (409 si alguno está inactivo) →
  transacción Prisma con el chequeo de solapes + creación (`status:
  'PENDING'` por defecto) → `updateBookingStatus` (aplica la máquina de
  estados, 409 si la transición no es válida).
- `controllers/booking.controller.ts` / `routes/booking.routes.ts` — 4
  rutas: `POST`, `GET` (list, `tenantId` obligatorio en query,
  `resourceId`/`userId`/`status` opcionales), `GET /:id`, `PATCH /:id`
  (solo `{ status }`). **Sin `DELETE`** — cancelar es
  `PATCH { status: 'CANCELLED' }`.

### PII

- `utils/pii.ts` — `maskPhoneNumber(phone)`: conserva los primeros 6
  caracteres (código de país + primeros dígitos) y los últimos 3, enmascara
  el resto con `*`. Ejemplo: `+34600000123` → `+34600***123` (formato
  exacto solicitado). Con fallback seguro para strings más cortos que el
  prefijo+sufijo visibles (nunca revela más de lo que revelaría el
  formato feliz).
- Revisado manualmente `user.service.ts` y `booking.service.ts`: ningún
  `throw` incluye `phoneNumber` en texto plano; todas las referencias de
  error usan `id`/`tenantId`. Confirmado también contra el log real del
  servidor durante las pruebas (sección 6).

### `app.ts`

Se registraron `userRouter` y `bookingRouter` junto a los routers
existentes (`healthRouter`, `tenantRouter`, `resourceRouter`,
`serviceRouter`).

No se instaló ninguna dependencia nueva (Zod y `@prisma/client` ya estaban
disponibles). No se tocó ningún middleware de autenticación/seguridad. No
se tocó `apps/web`.

## 5. Secciones dedicadas

### 5.1 Máquina de estados de `Booking.status`

```
PENDING   -> CONFIRMED | CANCELLED
CONFIRMED -> CANCELLED | COMPLETED
CANCELLED -> (terminal, sin transiciones de salida)
COMPLETED -> (terminal, sin transiciones de salida)
```

Implementada como una tabla de adyacencia
(`ALLOWED_STATUS_TRANSITIONS` en `validation/booking.rules.ts`) consultada
por `isValidStatusTransition(from, to)`. Cualquier transición no listada —
incluyendo cualquier salida desde `CANCELLED`/`COMPLETED`, transiciones
"hacia atrás" (`COMPLETED -> PENDING`) o repetir una transición ya terminal
(`CANCELLED -> CANCELLED`) — devuelve `409 CONFLICT` con el mensaje
`"Invalid status transition: '<from>' -> '<to>'."`. Verificado con 4
transiciones válidas y 3 inválidas en la sección 6.

### 5.2 Anti-solapes de `Booking` (a nivel de aplicación)

Dentro de `bookingRepository.transaction()` (que envuelve
`prisma.$transaction`), antes de crear un `Booking` se ejecuta
`findOverlapping(resourceId, startTime, endTime, tx)`, que busca bookings
existentes con el mismo `resourceId` y `status IN ('PENDING','CONFIRMED')`
cuyo rango se solape: `existing.startTime < nuevoEndTime AND
existing.endTime > nuevoStartTime`. Si hay alguno, se lanza `409 CONFLICT`
dentro de la transacción (que revierte automáticamente, no crea nada). Un
booking "back-to-back" (uno termina exactamente cuando empieza el otro) NO
cuenta como solape, porque la comparación es estrictamente `<`/`>` en ambos
lados — verificado en la sección 6 (caso B4).

**Condición de carrera conocida y aceptada (decisión firme del founder para
este MVP):** esta comprobación y la posterior inserción corren dentro de la
misma transacción Prisma, pero el nivel de aislamiento por defecto de
Postgres (`READ COMMITTED`) no impide por sí solo que dos transacciones
concurrentes lean ambas "no hay solape" y después ambas inserten, si llegan
casi simultáneamente al límite exacto de la ventana. Cerrar esa ventana por
completo requeriría una **exclusion constraint** de Postgres (extensión
`btree_gist` + `EXCLUDE USING gist`), explícitamente fuera de alcance de
este hito por instrucción del founder. Se acepta el riesgo para el volumen
de tráfico esperado en este MVP; queda documentado aquí para que cualquier
futura revisión de concurrencia lo tenga en cuenta.

### 5.3 404 uniforme entre "no existe" y "pertenece a otro tenant"

`createBooking` valida que `User`, `Resource` y `Service` existan **y**
pertenezcan al mismo `tenantId` recibido en el body. En ambos casos —el id
no existe en absoluto, o existe pero pertenece a otro tenant— se lanza el
mismo `404 NOT_FOUND` con el mismo formato de mensaje (`"<Entidad> '<id>'
not found."`), deliberadamente, para que un caller no pueda usar este
endpoint para distinguir "no existe" de "existe en otro tenant" (evita
filtrar existencia entre inquilinos). Verificado en la sección 6 (casos B6a
y B6b).

## 6. Evidencia de pruebas (contra Postgres real en Docker)

`apps/api` corriendo en `localhost:4000` (`npm run dev --workspace=apps/api`).
Datos ficticios en todas las pruebas (`+346000001XX`, `+34600000101`, etc.,
siguiendo la convención de Hitos 2/3). Fixtures creados para este hito:

- Tenant A: `1ac42eda-993a-4189-b5a6-07afa5a058bf` (`hito4-test-tenant-a`).
- Tenant B: `5de3ff4c-7fd3-49a2-adf7-5ced7292d8a6` (`hito4-test-tenant-b`,
  usado solo para probar el scoping cross-tenant).
- Resource A1 (activo): `3b44c5fa-0512-408f-be17-478d67c62322`.
- Resource A2 (soft-deleted, `isActive:false`): `f163e2ab-ff4f-4bcc-92b6-339a2a7e4082`.
- Resource A3 (activo): `6a95bde1-6bfa-4dd9-8156-1ae96583bad6`.
- Resource B1 (tenant B): `961dd633-df9e-4e91-b348-75e39349da3a`.
- Service A1 (activo): `6b8caf3c-0ed1-4b04-99fb-3f158e5aaf86`.
- Service A2 (soft-deleted, `isActive:false`): `b52ded5c-7dc1-49ce-8d92-3a2012437659`.

### `User` (`/api/users`)

1. `POST /api/users` (tenant A, `phoneNumber: "+34600000101"`) → `201`.
2. `POST /api/users` (mismo `tenantId` + mismo `phoneNumber`) →
   `409 CONFLICT` (`"A user with this phone number already exists for
   tenant '...'."`).
3. `POST /api/users` (mismo `phoneNumber`, `tenantId` de tenant B) →
   `201` — confirma que el índice único es compuesto, no global.
4. `POST /api/users` (`tenantId` UUID inexistente) → `404 NOT_FOUND`.
5. `GET /api/users/:id` (UUID inexistente) → `404 NOT_FOUND`.
6. `PATCH /api/users/:id` (UUID inexistente) → `404 NOT_FOUND`.
7. `PATCH /api/users/:id` (`name` actualizado) → `200`, campo actualizado.
8. `PATCH /api/users/:id` (`{ "phoneNumber": "+34600009999" }`, intento de
   cambiar el teléfono) → `400 VALIDATION_ERROR` (`"Unrecognized key:
   \"phoneNumber\""`) — confirma la decisión tomada de rechazar, no
   ignorar.
9. `GET /api/users?tenantId=<A>` → `200`, lista scoped (solo el usuario del
   tenant A).

### `Booking` (`/api/bookings`)

1. `POST /api/bookings` (Resource A1, 10:00-10:30) → `201`,
   `status: "PENDING"`.
2. `POST /api/bookings` (mismo rango exacto, mismo `resourceId`) →
   `409 CONFLICT` (`"already has a booking overlapping this time range."`).
3. `POST /api/bookings` (10:15-10:45, se cruza a mitad con el anterior) →
   `409 CONFLICT`.
4. `POST /api/bookings` (10:30-11:00, empieza justo cuando termina el
   booking #1, back-to-back exacto) → `201` — confirma que no cuenta como
   solape.
5. `POST /api/bookings` (10:00-10:30, mismo horario que #1 pero
   `resourceId` distinto dentro del mismo tenant) → `201`.
6a. `POST /api/bookings` (`resourceId` de Resource B1, perteneciente a
    tenant B, con `tenantId` de tenant A) → `404 NOT_FOUND`.
6b. `POST /api/bookings` (`userId` del usuario creado en tenant B, con
    `tenantId` de tenant A) → `404 NOT_FOUND`.
7. `POST /api/bookings` (`endTime <= startTime`) → `400 VALIDATION_ERROR`.
8. `POST /api/bookings` (contra Resource A2, `isActive:false`) →
   `409 CONFLICT` (`"Resource '...' is not active."`).
9. `POST /api/bookings` (contra Service A2, `isActive:false`) →
   `409 CONFLICT` (`"Service '...' is not active."`).
10. Transiciones válidas (todas `200`):
    - `PENDING -> CONFIRMED`.
    - `CONFIRMED -> COMPLETED`.
    - `PENDING -> CANCELLED` (en un segundo booking).
    - `CONFIRMED -> CANCELLED` (en un tercer booking, tras
      `PENDING -> CONFIRMED`).
11. Transiciones inválidas (todas `409`, mensaje
    `"Invalid status transition: '<from>' -> '<to>'."`):
    - `COMPLETED -> PENDING`.
    - `CANCELLED -> CONFIRMED`.
    - `CANCELLED -> CANCELLED` (repetir un estado terminal).
12. `PATCH /api/bookings/:id` con `{ "status": "CANCELLED", "startTime":
    "..." }` (campo no permitido junto a uno válido) →
    `400 VALIDATION_ERROR` (`"Unrecognized key: \"startTime\""`).
13. `GET /api/bookings?tenantId=<A>` → `200`, lista con los 4 bookings del
    tenant A.
14. `GET /api/bookings?tenantId=<A>&resourceId=<A1>&status=CANCELLED` →
    `200`, filtro combinado funcionando (1 resultado).
15. `GET /api/bookings` (sin `tenantId`) → `400 VALIDATION_ERROR`
    (`tenantId` es obligatorio en el listado, a diferencia de `User`,
    `Resource`/`Service`, que lo tratan como filtro opcional — decisión
    explícita del founder solo para `Booking`).
16. `GET /api/bookings/:id` (UUID inexistente) → `404 NOT_FOUND`.

### Verificación de ausencia de PII en logs

Se inspeccionó el log completo del servidor (`stdout`/`stderr` de
`npm run dev --workspace=apps/api` durante toda la sesión de pruebas) con
`grep "+346"` (prefijo de los números ficticios usados): **cero
coincidencias**. Todos los mensajes de error logueados (`[api] Unhandled
error: ...`) referencian entidades por `id`/`tenantId`/`status`, nunca por
`phoneNumber`.

### Comandos de calidad

- `npm run build --workspace=apps/api` (`tsc -p tsconfig.json`) → sin
  errores (ejecutado dos veces: tras implementar y tras finalizar
  pruebas).
- `npm run lint --workspace=apps/api` (`eslint src`) → sin errores (mismo
  doble check).

## 7. Gobernanza y alcance (cumplimiento de CLAUDE.md)

- **Approval gate — migración de esquema (sección 4.1):** aprobada
  explícitamente por el founder antes de ejecutarse (ver tarea recibida).
  Verificado que no había filas duplicadas de `(tenantId, phoneNumber)`
  antes de migrar (tabla `User` vacía). Ejecutada mediante el flujo no
  interactivo equivalente documentado en la sección 2 (desviación de forma,
  no de fondo, respecto al comando `prisma migrate dev` literal, por
  restricción de entorno — sin TTY).
- **Sin instalación de dependencias:** ningún `package.json` fue
  modificado (`git diff --stat -- package.json apps/api/package.json
  apps/web/package.json package-lock.json` → vacío).
- **Sin cambios de auth/seguridad:** ningún middleware de
  autenticación/autorización añadido — `/api/users` y `/api/bookings`
  quedan públicos, por instrucción explícita del founder para este hito,
  igual que el resto de endpoints.
- **`apps/web` no tocado:** `git status --porcelain -- apps/web` vacío.
- **PII (sección 4):** `utils/pii.ts#maskPhoneNumber` implementado; ningún
  mensaje de error del dominio incluye `phoneNumber` en texto plano;
  ningún log de la sesión de pruebas contiene un teléfono real o ficticio
  sin enmascarar más allá de los datos de request/response ya devueltos al
  propio cliente HTTP que los envió (nunca logueados por el servidor).
- **Condición de carrera del anti-solapes (sección 5.2):** aceptada
  explícitamente por el founder para este MVP; requeriría una exclusion
  constraint de Postgres (fuera de alcance) para cerrarse por completo.
- **Fuera de alcance respetado:** sin `DELETE` en `User`; sin `DELETE`
  físico en `Booking`; sin reprogramación de bookings (cambiar
  horario/recurso de una reserva existente); sin exclusion constraints ni
  extensiones nuevas de Postgres; sin cambios de esquema más allá del
  índice único descrito.
