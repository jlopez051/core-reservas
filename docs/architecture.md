# Arquitectura — Core Reservas (Hito 1: Fundamentos)

## Layout del monorepo

```
PROYECTO_ALPHA/
├── apps/
│   ├── web/        # Next.js (App Router) + TypeScript + Tailwind CSS. Dashboard admin.
│   └── api/         # Express + TypeScript. Clean Architecture (controllers/services/repositories/types).
├── packages/
│   └── types/       # @core-reservas/types — tipos compartidos entre apps/web y apps/api.
├── prisma/
│   └── schema.prisma # Fuente única de verdad del modelo de datos (Tenant/User/Resource/Service/Booking).
├── docs/
│   └── architecture.md
├── package.json      # npm workspaces (apps/*, packages/*)
└── CLAUDE.md          # Constitución del sistema (reglas de dominio, seguridad, estilo)
```

Se eligió **npm workspaces** (sin pnpm/yarn) por simplicidad, ya que el equipo no tenía
una preferencia previa y npm ya viene con Node.

## apps/api — Clean Architecture

```
apps/api/src/
├── controllers/   # Capa HTTP (Express req/res). No contiene lógica de negocio.
├── services/      # Lógica de negocio pura, sin conocer Express ni Prisma directamente.
├── repositories/  # Única capa autorizada a importar @prisma/client. Vacía en Hito 1
│                  # (ver apps/api/src/repositories/README.md).
├── routes/        # Definición de rutas Express, mapea path -> controller.
├── middleware/     # Middleware genérico (p.ej. error-handler). Sin auth/seguridad todavía.
├── types/         # Tipos internos de la API (DTOs HTTP). Los tipos compartidos entre
│                  # apps viven en packages/types.
├── app.ts         # Construye la app Express (sin bind de puerto) — testable.
└── server.ts      # Punto de entrada: bind de puerto y arranque.
```

Ruta implementada en Hito 1: `GET /health` — liveness check trivial, sin datos de
negocio, sin autenticación. Devuelve `{ success: true, data: { status, uptimeSeconds,
timestamp } }` usando el envelope estándar `ApiResponse<T>` de `packages/types`.

Manejo de errores: `src/middleware/error-handler.ts` es el manejador global de errores
de Express (firma de 4 argumentos). Todavía usa `console.error` como placeholder —
sustituir por un logger estructurado (p.ej. pino) cuando se implemente observabilidad,
sin registrar nunca PII (ver CLAUDE.md, sección 4). Desde Hito 2, además mapea
subclases de `DomainError` (`src/errors/domain-error.ts`: `NotFoundError` → 404,
`ConflictError` → 409, `ValidationError` → 400) a su código HTTP declarado; cualquier
otro error sigue devolviendo un 500 genérico sin filtrar detalles internos.

### Hito 2 — CRUD de `Tenant` (`/api/tenants`)

Primer feature real sobre el esqueleto de Hito 1, implementado con la separación
Clean Architecture ya definida:

- `src/repositories/prisma-client.ts` — instancia única de `PrismaClient` para todo
  el proceso. Es el único módulo, junto con `tenant.repository.ts`, autorizado a
  importar `@prisma/client` (ver `src/repositories/README.md`).
- `src/repositories/tenant.repository.ts` — acceso a datos puro: `create`,
  `findById`, `findBySlug`, `findMany` (excluye tenants con `isActive: false` por
  defecto), `update` y `softDelete` (fija `isActive = false`, nunca borra la fila).
- `src/validation/tenant.rules.ts` — reglas de formato puras y sin dependencias de
  framework (slug URL-safe, color hex válido, forma básica de `businessHours`).
  Reutilizadas tanto por los esquemas Zod como por el servicio, para que el mismo
  invariante se cumpla sin importar el llamador (HTTP hoy, el bot de WhatsApp más
  adelante).
- `src/schemas/tenant.schema.ts` — esquemas Zod (`createTenantSchema`,
  `updateTenantSchema`) para el DTO de request. Se aplican en `tenant.routes.ts` vía
  el middleware genérico `src/middleware/validate.ts` (`validateBody`), que responde
  400 (`ValidationError`) antes de que la request llegue al controller.
- `src/services/tenant.service.ts` — reglas de negocio: unicidad de `slug` (409 vía
  `ConflictError`), existencia de la entidad (404 vía `NotFoundError`), y
  re-validación defensiva de formato (400 vía `ValidationError`). No conoce Express
  ni Prisma directamente.
- `src/controllers/tenant.controller.ts` — mapeo HTTP puro, responde con el envelope
  `ApiResponse<Tenant>` de `@core-reservas/types`. Los handlers son `async` sin
  try/catch manual: Express 5 (paquete `router@2`) reenvía automáticamente cualquier
  promesa rechazada a `next(error)`, verificado en el código fuente instalado
  (`node_modules/router/lib/layer.js`).
- `src/routes/tenant.routes.ts` — registra `POST /api/tenants`, `GET /api/tenants`,
  `GET /api/tenants/:id`, `PATCH /api/tenants/:id`, `DELETE /api/tenants/:id` (soft
  delete). Sin middleware de autenticación/autorización — fuera de alcance de Hito 2
  por instrucción explícita del founder (ver CLAUDE.md, sección 4).

Ver también `apps/api/CLAUDE.md` para el detalle del módulo.

### Hito 3 — CRUD de `Resource` y `Service` (`/api/resources`, `/api/services`)

Mismo patrón que Hito 2, replicado archivo por archivo para ambas entidades
(sin cambios de esquema: `Resource`/`Service` ya existían desde Hito 1):

- `src/repositories/resource.repository.ts` / `service.repository.ts` —
  `create`, `findById`, `findMany` (excluye `isActive: false` por defecto,
  con filtro opcional por `tenantId`), `update`, `softDelete`. Usan
  `Prisma.<Entity>UncheckedCreateInput`/`UncheckedUpdateInput` (en vez de la
  variante "checked") porque `tenantId` se recibe como escalar directo en el
  body, no como relación anidada `tenant: { connect: { id } }`.
- `src/validation/resource.rules.ts` (`isNonBlankName`) y
  `src/validation/service.rules.ts` (`isNonBlankName`,
  `isPositiveIntegerDuration`, `isNonNegativePrice`) — mismo rol que
  `tenant.rules.ts`: reglas puras reutilizadas por el esquema Zod y por el
  servicio.
- `src/schemas/resource.schema.ts` / `service.schema.ts` — `tenantId`
  validado como UUID (`z.string().uuid()`); `Service` además valida
  `durationMin` entero > 0 y `price` >= 0.
- `src/services/resource.service.ts` / `service.service.ts` — antes de crear
  (o de re-asignar `tenantId` en un `PATCH`), verifican que el `Tenant`
  referenciado exista vía `tenantRepository.findById` (404 `NotFoundError`
  si no), igual que Hito 2 verifica unicidad de `slug` antes de crear un
  `Tenant`. Ambas entidades son siempre scoped por `tenantId`.
- `src/controllers/resource.controller.ts` / `service.controller.ts` — el
  listado acepta `?tenantId=` opcional como query param para filtrar por
  tenant.
- `src/routes/resource.routes.ts` / `service.routes.ts` — registran las 5
  rutas de cada entidad, registradas en `app.ts` junto a `tenantRouter`.
  Sin autenticación — mismo alcance que Hito 2.

Ver `docs/hitos/03_resource_service_crud.md` para la evidencia de pruebas
completa contra Postgres real.

### Hito 4 — CRUD de `User` (sin `DELETE`) y `Booking` (sin `DELETE` físico)

- `src/repositories/user.repository.ts` — `create`, `findById`,
  `findByTenantAndPhone` (pre-check del índice único compuesto
  `(tenantId, phoneNumber)`, mismo patrón que `findBySlug` de `Tenant`),
  `findMany`, `update` (solo `name`). Sin `softDelete`: no hay `DELETE`
  para `User` en este hito (decisión firme del founder).
- `src/services/user.service.ts` — verifica el `Tenant` referenciado antes
  de crear, y el pre-check de `(tenantId, phoneNumber)` antes de insertar
  (`409 CONFLICT` si ya existe). Ningún error incluye `phoneNumber` en
  texto plano.
- `src/repositories/booking.repository.ts` — `create`, `findById`,
  `findMany` (filtros `tenantId` + opcionales `resourceId`/`userId`/
  `status`), `updateStatus`, `findOverlapping` (anti-solapes) y
  `transaction()` (envuelve `prisma.$transaction`, único punto donde
  `booking.service.ts` toca algo parecido a una transacción Prisma sin
  importar `@prisma/client` directamente).
- `src/services/booking.service.ts` — valida rango de fechas, existencia +
  pertenencia al mismo `tenantId` de `User`/`Resource`/`Service` (404
  uniforme para "no existe" y "existe en otro tenant"), `isActive` de
  `Resource`/`Service` (409 si no), anti-solapes a nivel de aplicación
  dentro de una transacción (409 si hay solape — con una condición de
  carrera conocida y aceptada por el founder para este MVP, ver
  `docs/hitos/04_user_booking_crud.md` sección 5.2), y una máquina de
  estados estricta para `PATCH { status, expectedStatus }` (`src/validation/booking.rules.ts`;
  `expectedStatus` obligatorio desde Hito 9, ver `docs/hitos/09e_expected_status.md`).
- `src/utils/pii.ts` — primer módulo de enmascarado de PII del proyecto
  (`maskPhoneNumber`), para cumplir CLAUDE.md sección 4 en cualquier futuro
  log/display de teléfonos (p.ej. el bot de WhatsApp).
- `src/routes/user.routes.ts` / `booking.routes.ts` — registradas en
  `app.ts` junto a los routers existentes. Sin autenticación — mismo
  alcance que Hitos 2 y 3.

Ver `docs/hitos/04_user_booking_crud.md` para la evidencia de pruebas
completa (incluida la máquina de estados y el anti-solapes) contra Postgres
real, y el detalle de la migración del índice único de `User`.

### Hito 5 — Autenticación (`Operator`, JWT), RBAC y protección de plataforma

- `src/utils/jwt.ts` / `password.ts` / `cookies.ts` / `request-auth.ts` —
  firma/verificación de JWT (`jsonwebtoken`, 8h, sin refresh tokens),
  hashing de contraseñas (`bcrypt`), lectura/escritura manual de la cookie
  de sesión `httpOnly` (sin `cookie-parser`, decisión documentada en
  `docs/hitos/05_auth_rbac.md`), y el helper `getAuth(req)` compartido por
  todos los controllers protegidos.
- `src/middleware/authenticate.ts` (verifica el JWT de la cookie, puebla
  `req.auth`), `authorize(...roles)` (403 si el rol no coincide),
  `platform-auth.ts` (`X-Platform-Key` vs `PLATFORM_API_KEY`, mecanismo
  totalmente aparte del `Operator`/JWT, solo para gestión de `Tenant`).
- `src/errors/domain-error.ts` — añadidos `UnauthorizedError` (401) y
  `ForbiddenError` (403).
- `Operator` (nueva entidad, migración `add_operator_and_role`): CRUD sin
  `DELETE`, todas las rutas `authenticate` + `authorize('TENANT_ADMIN')`
  (`src/repositories/services/schemas/controllers/routes/operator.*`).
  `SafeOperator` (`operator.service.ts`) garantiza que `passwordHash` nunca
  sale de la capa de servicio.
- `/api/auth/login|logout|me` (`src/*/auth.*`) — login desambigua por
  `tenantSlug` (email único solo por tenant), siempre responde el mismo
  `401` genérico ante cualquier fallo de credenciales.
- `Resource`/`Service`/`User`/`Booking`: `tenantId` deja de ser un input
  del cliente (body/query) — se toma siempre de `req.auth.tenantId`;
  lookups por id ahora devuelven `404` uniforme si la entidad pertenece a
  otro tenant (extensión del patrón que `Booking` ya usaba en Hito 4).
  Matriz RBAC completa en `docs/hitos/05_auth_rbac.md` sección 5.
- `Tenant`: gestión (`POST`/`PATCH`/`DELETE`/listado global) protegida por
  `platformAuth`, no por `Operator`/JWT — es un mecanismo de plataforma,
  no un rol de tenant. `GET /:id` sí usa `authenticate` y solo permite leer
  el propio tenant del operator autenticado.
- `packages/types` — `OperatorRole`, `AuthenticatedOperator` (forma exacta
  de `req.auth` y de `/api/auth/me`).
- Arranque en frío del primer `Operator`: `apps/api/scripts/seed-operator.ts`
  (`npm run seed:operator --workspace=apps/api`), ver
  `docs/hitos/05_auth_rbac.md` sección 7.

Ver `docs/hitos/05_auth_rbac.md` para la evidencia de pruebas completa
(incluida la matriz RBAC, la protección de plataforma y el aislamiento
cross-tenant) contra Postgres real, y el detalle de la migración.

### Hito 6 — Esqueleto del dashboard (`apps/web`)

Primer hito que toca `apps/web` desde el scaffold de Hito 1: login +
shell privado del dashboard, sin ninguna pantalla de negocio.

- `apps/web/proxy.ts` (convención Next.js 16, reemplaza `middleware.ts`) —
  comprueba solo la presencia de la cookie de sesión
  (`SESSION_COOKIE_NAME`), nunca su firma.
- `apps/web/next.config.ts#rewrites()` — `/api/:path*` → `apps/api`, para
  que la cookie `httpOnly` fluya same-origin desde el navegador.
- `apps/web/lib/api-server.ts` — `getCurrentOperator()` /
  `getTenantBranding()`, server-only, reenvían la cookie a mano en cada
  `fetch` servidor-a-servidor.
- `apps/web/lib/contrast.ts` — corrección WCAG del `primaryColor` del
  tenant (pura, testeable), ver `docs/hitos/06_dashboard_skeleton.md`.
- `apps/web/app/(auth)/login/page.tsx` (`/login`) y
  `apps/web/app/(dashboard)/{layout,page}.tsx` (`/`, guardia real vía
  `redirect()` en Server Component — cubre JWT inválido/expirado que
  `proxy.ts` no detecta).
- `apps/web/components/ui/button.tsx` (shadcn/ui, Radix base) +
  `apps/web/components/dashboard/sidebar.tsx` (shell colapsable,
  accesible).
- **Único cambio en `apps/api`:** `SESSION_COOKIE_NAME` se movió de
  `apps/api/src/utils/cookies.ts` a `packages/types`, re-exportada desde
  el mismo archivo — ninguna otra lógica de auth se tocó.

Ver `docs/hitos/06_dashboard_skeleton.md` para la evidencia de pruebas
completa (login real, cookie cross-port, JWT manipulado, corrección de
contraste) y la lista exacta de dependencias.

### Hito 8 — Portal público de reservas (`/api/public/tenants/:slug/*`)

Primera superficie del sistema sin `authenticate`/`authorize`/`platformAuth`, orientada
al cliente final en vez de a un `Operator`. El tenant se resuelve siempre por `:slug`
(`middleware/resolve-public-tenant.ts`), nunca por `id` interno.

- **Fase 1 (lectura):** `GET /api/public/tenants/:slug`, `.../resources`, `.../services`
  — DTOs deliberadamente acotados, reutilizan los repositorios existentes sin cambios.
  Ver `docs/hitos/08a_public_portal_fase1_read.md`.
- **Fase 2 (escritura):** `POST /api/public/tenants/:slug/bookings` — primer endpoint
  público que ESCRIBE (`User`/`Booking`). Protegido por un rate-limiter en memoria por IP
  (`middleware/public-booking-rate-limit.ts`, 5 req/10min + 20 req/24h, sin dependencia
  externa) y por dos topes de abuso por `(tenantId, phoneNumber)` (3 `PENDING`
  simultáneos → `409 PENDING_LIMIT_REACHED`; 5 creaciones/24h → `429
  DAILY_LIMIT_REACHED`, ambos en `errors/domain-error.ts`). Incluye un honeypot
  (`website`, `z.unknown().optional()` + `validation/public-booking.rules.ts#isHoneypotFilled`)
  que produce un éxito falso indistinguible sin tocar la base de datos. La clave del
  limitador es `req.ip`, que depende de `app.set("trust proxy", ...)` en `app.ts`. **Corregido en Hito 12
  M1/M2:** el rewrite `/api/*` de `apps/web/next.config.ts` sí es un proxy y el navegador pasa siempre
  por él, pero (medido en Next 16.3.5) NO añade `X-Forwarded-For`; por eso `trust proxy` es ahora
  configurable (`TRUST_PROXY`, default `false`, `1` solo con proxy de borde y API no expuesta). Ver la
  sección «Hito 12, M2» de este documento, `apps/api/CLAUDE.md` y `11a` S-1). Reutiliza
  `bookingService.createBooking` (Hito 4) sin modificarlo. Ver
  `apps/api/CLAUDE.md` (detalle operativo) y `docs/hitos/08b_public_portal_fase2_write.md`
  (evidencia de pruebas completa contra Postgres real).

### Hito 9 — Triaje rápido de reservas `PENDING` (Fase A backend, Fase B `apps/web`)

- **Fase A (backend, `docs/hitos/09c_fase_a_backend.md`):** `User.email` opcional, compare-and-swap
  en `booking.repository.ts#updateStatus` (`409` si otro operador ya actuó) y email al cliente
  final en `PENDING -> CONFIRMED`/`PENDING -> CANCELLED` (best-effort, `notification.service.ts`).
- **Fase B (`apps/web`, `docs/hitos/09d_fase_b_frontend.md`):** cero endpoints/dependencias/tokens
  nuevos. Flujo de datos del frontend:
  - `lib/pending-bookings-context.tsx#PendingBookingsProvider` (montado en
    `app/(dashboard)/layout.tsx`, por encima de sidebar y página) es la ÚNICA fuente de la lista
    `PENDING` del tenant (`GET /api/bookings?status=PENDING`, sondeo cada 30 s solo con la pestaña
    visible). El badge del sidebar lee de ahí; la página `/` lo actualiza vía
    `markResolved`/`refresh` cuando el Operator confirma/rechaza.
  - `app/(dashboard)/page.tsx#handleTransition` es el único manejador de transiciones de estado
    (optimista → `PATCH /api/bookings/:id` → reversión honesta, con re-lectura del estado real ante
    `409`), compartido por la Agenda y el Calendario.
  - El badge enlaza a `/?booking=<id de la PENDING más antigua por createdAt>`; la página salta a
    ese día, pasa a Agenda, resalta la tarjeta y limpia el parámetro.
  - Paso 3 del portal público: campo `email` opcional; la clave se OMITE del body si está vacío.
- **`expectedStatus` (`docs/hitos/09e_expected_status.md`):** `PATCH /api/bookings/:id` exige
  `{ status, expectedStatus }`. El compare-and-swap ya no se basa en el estado que lee el servidor
  sino en el que vio la UI: `expectedStatus != estado real` -> `409` (nombra el estado real, sin
  escritura ni email); el `UPDATE ... WHERE id AND status = expectedStatus` sigue siendo atómico
  (cubre la carrera lectura/escritura). Cero migración/dependencias/endpoints nuevos; único
  llamador del `PATCH`: `handleTransition` (`apps/web`).
- **`Booking.contactName` (`docs/hitos/09g_fix_booking_name.md`):** `User` es único por
  `(tenantId, phoneNumber)`, así que varias reservas con el mismo teléfono compartían el nombre de la
  primera. Cada `Booking` guarda ahora el nombre de SU formulario en `contactName String?` (migración
  aditiva `add_booking_contact_name`, un único `ADD COLUMN`, sin backfill). `User.name` no se sobrescribe
  desde input público. Regla de lectura única: `contactName ?? user.name`
  (`apps/api/src/validation/booking-contact-name.rules.ts` para emails;
  `apps/web/lib/booking-lookups.ts#getBookingClientName` para las UIs). Cero endpoints/dependencias nuevos.
- **Horario de apertura (`docs/hitos/09h_fix_business_hours.md`):** el portal público YA NO admite
  solicitudes fuera de `Tenant.businessHours` evaluado en `Tenant.timezone`; el dashboard interno no
  bloquea, solo avisa. Servidor: `apps/api/src/validation/business-hours.rules.ts#checkWithinBusinessHours`
  (pura, `Intl`, sin dependencias) invocada por `public-booking.service.ts` ANTES de
  `findOrCreatePublicUser` y de los topes; rechazo `400 OUTSIDE_BUSINESS_HOURS`
  (`OutsideBusinessHoursError`). `POST /api/bookings` (autenticado) NO valida horario. Cliente:
  `apps/web/lib/zoned-time.ts` + `lib/business-hours.ts` (la rejilla del portal ya usa la zona del
  tenant, no la del dispositivo) y `lib/business-hours-check.ts` (aviso "Volver / Crear de todas
  formas" en `booking-form-dialog.tsx`). Sin migración, dependencias, endpoints ni cambios de auth.

## Endurecimiento previo al piloto (Hito 12, M2)

Aprobado por el founder (gate 4.3 solo para la lista cerrada; el resto sin gate). Detalle, decisiones,
riesgos residuales y verificación: `docs/hitos/12b_m2_prepilot_hardening.md` y `apps/api/CLAUDE.md`.

- **Configuración de seguridad** — `apps/api/src/config/security-config.ts`: parsers puros (`TRUST_PROXY`,
  límites de login, `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`) y guardia de `JWT_SECRET` en producción. Valor puesto pero
  inválido = el proceso no arranca.
- **Limitadores en memoria** — `utils/sliding-window-limiter.ts` (núcleo compartido, reloj inyectable, tope LRU),
  `utils/client-key.ts` (IPv4 / IPv4-mapeada / IPv6 `/64`), `middleware/public-booking-rate-limit.ts` (clave corregida)
  y `middleware/login-rate-limit.ts` (nuevo, por IP e identidad). Limitación heredada: estado por proceso.
- **Topología de `req.ip`:** navegador -> [proxy de borde que AÑADE la IP real] -> Next (rewrite, transparente para
  `X-Forwarded-For`) -> API con `TRUST_PROXY=1`. Sin proxy de borde, `TRUST_PROXY` sin definir (cupo compartido).
  El puerto de la API no debe ser público.
- **Reservas públicas:** tope de antelación en días naturales del tenant (`validation/booking-advance.rules.ts`,
  error `BOOKING_TOO_FAR_AHEAD`) y bloqueo por `Resource` en la transacción de creación
  (`bookingRepository.lockResourceForBooking`, `pg_advisory_xact_lock`, sin migración).

## Base de datos — Prisma

- `prisma/schema.prisma` contiene el modelo aprobado: `Tenant`, `User`, `Resource`,
  `Service`, `Booking`, `BookingStatus`. Terminología estrictamente agnóstica de
  nicho, según CLAUDE.md sección 2. Desde Hito 2, `Tenant` incluye
  `configJson Json? @default("{}")` — configuración/copys personalizables por
  tenant sin tocar el esquema (ver Hito 1 closeout, punto 4, donde se postergó
  explícitamente a Hito 2).
- **Hito 17** (gate 4.1 aprobado, `docs/hitos/17a_tenant_schema_migration.md`):
  migración aditiva `add_tenant_cover_and_currency` — `Tenant.coverImageUrl
  String?` (mismo patrón que `logoUrl`, sin validar host) y
  `Tenant.currencyCode String @default("EUR")` (ISO 4217, formato validado con
  `isValidCurrencyCode`, no una lista real de monedas). Desbloquea, como
  trabajo futuro NO implementado en este hito, el selector de Mood/Dashboard y
  el panel de Finanzas (`16d_finanzas_analytics_spec.md`).
- **Decisión de versión:** Prisma está fijado en `6.19.3` (CLI y `@prisma/client`),
  no en la última disponible (`7.x`/`8.x`). Prisma 7 elimina el campo
  `datasource.url` del schema y exige mover la conexión a `prisma.config.ts` con
  un `adapter` explícito — un cambio de arquitectura de conexión que excede el
  alcance de Hito 1 (solo fundamentos) y que habría alterado la sintaxis aprobada
  del schema más allá de un ajuste trivial del bloque `datasource`. `6.19.3` es la
  última versión estable de la línea 6.x y valida/genera sin cambios sobre el
  schema exactamente como fue aprobado.
- **Hito 2:** se ejecutó la primera migración real, `prisma migrate dev --name
  add_tenant_configjson` (aprobada explícitamente por el founder), contra un
  Postgres local — ver `docker-compose.yml` en la raíz (servicio `db`,
  `postgres:16`, credenciales de desarrollo local únicamente, nunca reales). El
  archivo generado vive en `prisma/migrations/20260916155548_add_tenant_configjson/`.
  Como es la primera migración del proyecto, su SQL crea el esquema completo
  (todas las tablas de Hito 1 más `configJson`), no solo el campo nuevo.
- **Hito 5:** tercera migración real, `add_operator_and_role` (aprobada
  explícitamente por el founder), añade el modelo `Operator` y el enum
  `OperatorRole`. Tabla nueva, sin filas preexistentes que pudieran violar
  `@@unique([tenantId, email])`. Mismo flujo no interactivo que Hito 4
  (`migrate diff --script` + carpeta manual + `migrate deploy`), por la
  misma limitación de TTY — ver `docs/hitos/05_auth_rbac.md` sección 2. El
  archivo generado vive en
  `prisma/migrations/20260916212751_add_operator_and_role/`.
- **Hito 4:** segunda migración real, `add_user_phone_unique_per_tenant`
  (aprobada explícitamente por el founder), añade
  `@@unique([tenantId, phoneNumber])` a `User`. Verificado antes de migrar
  que la tabla `User` no tenía filas duplicadas de `(tenantId,
  phoneNumber)` (estaba vacía). Ejecutada mediante el flujo no interactivo
  equivalente a `migrate dev` (`migrate diff --script` + creación manual de
  la carpeta de migración + `migrate deploy`), por no disponer esta shell
  de TTY interactivo — ver `docs/hitos/04_user_booking_crud.md` sección 2
  para el detalle completo. El archivo generado vive en
  `prisma/migrations/20260916185247_add_user_phone_unique_per_tenant/`.
- Variables de entorno: `DATABASE_URL` y `DIRECT_URL` (ver `.env.example`). El `.env` local apunta
  ambas al contenedor `docker-compose.yml` (`postgresql://core_reservas_dev:***@localhost:5432/core_reservas_dev`).
- Base de datos de producción (2026-10-01, gate 4.1 aprobado por el founder): Postgres gestionado en
  Supabase, proyecto `core-reservas`, región `eu-west-3` (París, UE), plan gratuito, Postgres 17
  (local sigue en 16 con Docker). La app accede solo vía Prisma desde `apps/api`:
  - `DATABASE_URL` → Supavisor en modo transacción (6543, `pgbouncer=true&sslmode=require`), runtime.
  - `DIRECT_URL` → Supavisor en modo sesión (5432, `sslmode=require`), solo CLI de Prisma (migraciones).
  - Data API de Supabase (PostgREST) cerrada sobre `public`: RLS activado sin políticas en todas las
    tablas y `REVOKE ALL` + `ALTER DEFAULT PRIVILEGES` para `anon`/`authenticated`. El rol `postgres`
    (el de Prisma) tiene `BYPASSRLS`, así que la app no se ve afectada. Las tablas que creen
    migraciones futuras heredan el `REVOKE` pero NO el RLS: el advisor `rls_disabled_in_public` lo
    señalará; activarlo en la propia migración (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
  - Carga inicial: las 7 migraciones hasta `20261001225800_add_booking_price_at_booking` se aplicaron
    con el MCP de Supabase (sin contraseña en esta sesión) junto con la tabla `_prisma_migrations`
    rellenada con los checksums SHA-256 de cada `migration.sql`, de modo que `prisma migrate deploy`
    las trata como aplicadas y solo ejecuta las nuevas. No editar esos `migration.sql`: cambiar uno
    rompe su checksum.
  - Backups: el plan gratuito NO tiene backups automáticos (solo Pro o superior, 7 días) y pausa el
    proyecto tras una semana sin actividad. Antes de datos de clientes reales: plan Pro o un `pg_dump`
    periódico fuera de Supabase.

## Tipado y estilo

- TypeScript estricto (`"strict": true`) en `apps/web`, `apps/api` y
  `packages/types`.
- `apps/api` fija TypeScript en `^5.9.3` (no la nueva línea `7.x`, el compilador
  nativo de TypeScript) porque el ecosistema de ESLint (`typescript-eslint@8.70.0`)
  todavía no soporta TypeScript 7 como peer dependency. Next.js 16 también genera
  su scaffold con TypeScript `^5`, así que las tres partes del monorepo quedan
  alineadas en la misma línea mayor.
- Prohibido `any` en `apps/api` (`@typescript-eslint/no-explicit-any: error` en
  `apps/api/eslint.config.mjs`).

## Pruebas, typecheck y CI (Hito 12, M1)

Comandos desde la raíz (`docs/hitos/12a_m1_ci_test_scripts.md`):

| Comando | Qué hace |
|---|---|
| `npm test` | `tsx --tsconfig apps/web/tsconfig.json --test "apps/**/*.test.ts" "packages/**/*.test.ts"`: todos los `*.test.ts` con `node:test`, descubiertos por glob (Node excluye `node_modules`; `.next`/`dist` no contienen `*.test.ts`). 129 tests hoy (62 de M1 + 67 de M2); sin Postgres. |
| `npm run typecheck` | `tsc --noEmit` en `apps/api` y, tras `next typegen`, en `apps/web`. |
| `npm run verify` | `typecheck` + `lint:server` + `lint:client` + `test` + `build:server` + `build:client`, encadenados con `&&` (falla en el primero). Nota: `build:client` reescribe `apps/web/.next`. |

`.github/workflows/ci.yml` ejecuta `npm ci`, `npm run prisma:generate` y
`npm run verify` en Node 24 sin Postgres. **NO PROBADO**: el repo no tiene
remoto de git y el workflow nunca se ha ejecutado en GitHub Actions.

## Pendiente (fuera de alcance de Hitos 1-5)

- `DELETE` para `User`/`Operator`; `DELETE` físico para `Booking` (cancelar
  es `PATCH { status: 'CANCELLED' }`).
- Reprogramación de bookings (cambiar horario/recurso de una reserva
  existente) — el MVP es cancelar + crear una nueva.
- Exclusion constraints de Postgres para cerrar por completo la condición
  de carrera conocida del anti-solapes de `Booking` (Hito 4).
- Refresh tokens, blacklist/revocación de JWT, rate-limiting de login
  (Hito 5 — decisión firme del founder, ver `docs/hitos/05_auth_rbac.md`
  sección 9).
- `apps/web` — ninguna pantalla de negocio (reservas, recursos, servicios,
  usuarios, operadores); sin selector de tenant en la UI (Hito 6 usa
  siempre el tenant del Operator autenticado).
- Bot de WhatsApp (rate limiting, fallback a humano, rechazo de multimedia).
- CI: workflow preparado pero NO PROBADO (Hito 12 M1, ver sección "Pruebas, typecheck y CI"); pruebas de integración/aislamiento entre tenants (M2).

## Emails con marca blanca y visibilidad del Operator (Hito 12 M3)

Detalle y evidencia en `docs/hitos/12c_m3_emails_operator.md`.

- **Identidad del remitente** (`apps/api/src/infrastructure/email/email-identity.ts`, puro y testeado): los emails que recibe el
  cliente final (`booking-confirmed`, `booking-cancelled`) salen como `"<Tenant.name saneado>" <dirección de RESEND_FROM_EMAIL>`,
  con cabecera y pie del negocio, sin marca de plataforma, sin identificador IANA y sin claims de tiempo sin respaldo. El
  nombre del negocio es texto libre que acaba en una cabecera: se sanea contra inyección (CR/LF, comillas, `<>`, `@`, bidi).
  El email al Operator conserva la marca de plataforma (`PLATFORM_NAME`, por defecto "Core Reservas"). `Reply-To`: soportado y
  validado, pero `Tenant` no tiene campo de contacto, así que hoy no se envía. Alcance de los avisos sin cambios (solo desde
  `PENDING`); `CONFIRMED -> CANCELLED` por el negocio sigue sin avisar al cliente (deja un "Confirmado" falso), pendiente de
  decisión del founder.
- **Panel** (`apps/web`): teléfono/email del cliente (`tel:`/`mailto:`) en la tarjeta de Agenda y en el HoverCard del Calendario,
  y el enlace público del portal con "Copiar" en la barra lateral; todo con datos ya cargados. Copy del panel/login sin jerga
  ("Reservas de hoy", "Panel", sin "Tenant"/"Operator"); el `429` del login tiene su mensaje.

## Portal público v2, Dirección 1 "Recibo" (Hito 12 M5)

Detalle, evidencia y desviaciones en `docs/hitos/12d_m5_portal_v2.md`; reglas de trabajo en `apps/web/CLAUDE.md`. Solo `apps/web`:
sin endpoints, dependencias, fuentes ni migraciones, y con el mismo contrato de datos del portal (4 endpoints públicos).

- **Piel y composición.** Fondo `--muted`; barra superior (logo 48 px, nombre 2 líneas, "Paso n de 3"), barra de progreso de 4 px de
  marca, recibo persistente "Tu solicitud" (columna sticky a la derecha desde 1024 px) y CTA del paso 3 pegado al borde inferior en
  móvil. El color del negocio llega SOLO por `--brand-primary`/`--brand-on-primary` (`lib/public-theme.ts` sobre el mismo
  `getAccessibleBrandColors`) y se usa como relleno, nunca como texto. Único token nuevo: `--border-strong`.
- **Accesibilidad.** Foco con `outline` (no `box-shadow`), bordes de control ≥ 3:1, `<html lang="es">`, título del banner de error
  en `--ink`. `components/ui/button.tsx` (compartido con el panel) solo cambió su clase de foco.
- **Callejones.** Tres estados vacíos por causa (cerrado hoy / ya pasó la última hora / no cabe el servicio), error de carga de
  servicios/recursos con reintento (nunca "sin servicios"), "Cambiar" por línea del recibo sin perder datos, y variante del paso 4
  con email. La lógica es pura y testeada (`lib/business-hours.ts`, `lib/public-funnel.ts`); todo el copy vive en
  `lib/public-copy.ts`.
- **Límites.** Sigue siendo solo "hoy" (M6 añade fechas). El botón "atrás" del navegador no se intercepta. Sin verificar en
  Safari/Firefox, móvil real ni lector de pantalla.

## Selector de día del portal público (Hito 13 M6)

Detalle, evidencia y desviaciones en `docs/hitos/13c_m6_future_dates.md`; reglas de trabajo en `apps/web/CLAUDE.md`. Extiende
M5 para aceptar un día objetivo, no solo "hoy". **Cero cambios en `apps/api`, cero endpoints nuevos** — decisión de arquitectura
de CEO+CTO tras `docs/hitos/13a_appsec_review_consolidada.md` (hallazgo M6-1): sondear disponibilidad contra el `POST` público
real crearía `Booking`s `PENDING` reales (autobloqueo del cliente contra su propio tope de 3 pendientes); un endpoint de lectura
nuevo dispararía el gate 4.4 sin aprobar. Los huecos siguen calculándose 100% en el cliente (`Tenant.businessHours` + duración);
el único chequeo real sigue siendo el `POST` en sí (`409`/`400 OUTSIDE_BUSINESS_HOURS`/`400 BOOKING_TOO_FAR_AHEAD`).

- **Cálculo del día objetivo** (`apps/web/lib/business-hours.ts`): `generateTimeSlots`/`getTodayStatus`/`diagnoseSlots`/
  `slotToIsoStartTime` ganan un `daysAhead` opcional (default 0 = hoy). Aritmética de días naturales en la zona del TENANT,
  réplica de la técnica de `apps/api/src/validation/booking-advance.rules.ts#localDayNumber` — MANTENER EN SINCRONÍA
  (`apps/web`/`apps/api` no comparten código en tiempo de ejecución, mismo patrón que `lib/zoned-time.ts`).
- **Tope de antelación en el cliente, con limitación declarada** (`apps/web/lib/public-advance.ts`, nuevo): el API nunca envía
  su `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` a ningún cliente (confirmado en `13a`), y este hito no podía exponerlo (tocar `apps/api`
  estaba fuera de alcance). El cliente usa su PROPIA variable, `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (default 14, igual que el
  servidor — un despliegue sin configurar ninguna coincide por construcción; si divergen, el riesgo es de producto/UX, no de
  seguridad, porque el servidor vuelve a validar cada request de forma independiente). Verificado con un caso límite real: el
  servidor acepta `daysAhead <= maxDays` (hoy+14 se acepta, hoy+15 se rechaza), así que `max` del selector = hoy + `maxDays`
  INCLUSIVE — no "hoy + (maxDays − 1)".
- **UI:** `<input type="date">` nativo en el paso 2 (`min`/`max` del rango calculado), estados vacíos conscientes del día
  (variante de fecha explícita para "cerrado"/"no cabe"; "ya pasó la última hora" solo puede darse hoy), recibo y paso 4 con
  la variante de fecha firmada cuando el día no es hoy, y un aviso de zona horaria (H5) que aparece SOLO cuando el día
  seleccionado es "hoy" pero el dispositivo del cliente, cerca de medianoche en otra zona, podría leerlo distinto.
- **Cambio de comportamiento deliberado:** el aviso previo de M5 ("hoy no queda nada") dejó de BLOQUEAR el paso 1 — con
  selector de día ya no es un callejón sin salida — y pasó a ser un aviso no bloqueante encima de la lista de servicios.
- **Copy:** las 9 claves `SIN FIRMA` de M5 quedan firmadas (`docs/hitos/13b_copy_signoff.md`); dos correcciones léxicas
  pendientes desde M5 ("siga libre" → "no ha llegado a enviarse"; "ha reservado" → "ha solicitado") también firmadas.
- **Verificado en navegador real** contra API+Postgres reales (Chromium/Playwright fuera del repo): día futuro dentro del
  tope, último día permitido, día siguiente al tope deshabilitado en la UI, `400 BOOKING_TOO_FAR_AHEAD` real (cliente
  deliberadamente desincronizado) y `400 OUTSIDE_BUSINESS_HOURS` real (domingo cerrado, vía intercepción de la petición ya
  que la UI nunca ofrece ese día) con el copy firmado renderizado en ambos casos.

## Panel "Finanzas" (Hito 17b, `docs/hitos/16d_finanzas_analytics_spec.md`, `docs/hitos/17c_finanzas_panel.md`)

Analítica del negocio del propio `Tenant` (no de Core Reservas como empresa), dentro del Dashboard
del `Operator`. Detalle completo de fórmulas y verificación en `apps/api/CLAUDE.md`/
`apps/web/CLAUDE.md` (secciones dedicadas) y `docs/hitos/17c_finanzas_panel.md`; resumen
arquitectónico aquí.

- **Un endpoint nuevo, autenticado, no público:** `GET /api/analytics/finance`
  (`apps/api/src/routes/finance-analytics.routes.ts`), detrás del mismo `authenticate`+`authorize`
  que el resto de `/api/*` con sesión de `Operator` — no dispara el gate de endpoints públicos de la
  constitución raíz. Sirve las 4 métricas de `16d` en un solo payload (proyección de ingresos,
  matriz de ingreso generado por servicio, recurrencia de clientes, alertas de churn de cliente y de
  negocio) en vez de 4 rutas separadas, porque comparten fuente de datos y auth.
- **Capas nuevas, mismo split de Clean Architecture que el resto de `apps/api`:**
  `repositories/finance-analytics.repository.ts` → `validation/finance-analytics.rules.ts` (capa
  PURA, testeada con `node:test`, sin Prisma/HTTP — mismo patrón "regla pura + test" que
  `booking.rules.ts`) → `services/finance-analytics.service.ts` → `controllers/finance-analytics.controller.ts`.
  El cálculo de las 4 fórmulas ocurre enteramente en el backend; el cliente nunca recibe `Booking`s
  crudos para agregarlos él mismo.
- **Nueva ruta de frontend `apps/web/app/(dashboard)/finanzas/`** (`page.tsx` + `finanzas-cards.tsx`),
  solo lectura, patrón Bento (`docs/hitos/16a_design_blueprint.md` §3: tamaño de celda = jerarquía,
  sin glassmorphism permanente). Usa `Tenant.currencyCode` (Hito 17a) para formatear cualquier cifra
  monetaria vía `Intl.NumberFormat` — antes de esta pieza, la única cifra monetaria del dashboard se
  mostraba sin símbolo de moneda (el número en sí, `Service.price`, ya existía desde mucho antes).
- **Riesgo heredado, documentado explícitamente y sin mitigación en este esquema:** las 4 métricas
  dependen de `Booking.status`, que el propio `Tenant` controla sin verificación externa (mismo
  riesgo que `docs/hitos/15b_precios_monetizacion.md` ya documentó para el modelo de comisión) — un
  negocio que deja de marcar reservas `COMPLETED` sesga su propia analítica sin que el sistema pueda
  detectarlo.
- Sin migración nueva, sin dependencia nueva, sin cambio al modelo de datos más allá del ya aprobado
  en Hito 17a (`Tenant.coverImageUrl`/`currencyCode`).

- **Hito 20c (fase 1 de `docs/hitos/20b_finanzas_mercado_propuesta.md`):** el mismo endpoint gana `insights`
  (ocupación, mapa de demanda, series mensual/semanal, previsión del mes con objetivo), calculados en
  `validation/finance-insights.rules.ts` por el calendario LOCAL del tenant. Dos rutas autenticadas nuevas:
  `PUT /api/analytics/finance/goal` (`TENANT_ADMIN`, objetivo en `Tenant.configJson`) y
  `GET /api/analytics/finance/export` (CSV para la gestoría, sin datos de clientes). Sin
  dependencias; gráficos en HTML/CSS. F8: migración aditiva `Booking.priceAtBooking` (gate §4.1 aprobado),
  rellenada al crear la reserva; Finanzas usa `priceAtBooking ?? precio actual`.

## Motor de Moods + Bento Box del Dashboard (Hito 17a, `docs/hitos/16a_design_blueprint.md` §4,
`docs/hitos/16c_dev_technical_feasibility.md`, `docs/hitos/17b_moods_engine_dashboard.md`)

Capa de personalización visual del Dashboard, ortogonal al color de marca por `Tenant`
(`getAccessibleBrandColors()`, sin cambios): un `Tenant` elige uno de 3 "Moods"
(`contemporaneo`/`editorial`/`artesanal`) que cambia carácter tipográfico, radios, espaciado y
movimiento — **nunca el color, nunca fuentes nuevas** (restricción explícita de esta fase; Fase 2
futura del founder es autohospedar tipografías reales). Detalle completo en `apps/web/CLAUDE.md`.

- **Arquitectura:** atributo `data-mood` en el `<div>` shell de `app/(dashboard)/layout.tsx`
  (deliberadamente NO en `<html>`, para no tocar el Portal público) + custom properties CSS bajo
  `[data-mood="..."]` en `app/globals.css` — mismo modelo `@theme inline` de Tailwind v4 que ya
  gobierna `--radius`, así que redefinir `--radius`/tipografía/espaciado/movimiento por Mood no toca
  ninguna clase Tailwind existente. `mood` vive en `Tenant.configJson.mood` (sin migración, extensión
  de `PATCH /api/tenants/:id/branding` con Zod), leído server-side con `apps/web/lib/mood.ts#parseMood`
  (nunca confía en el `Json` de Prisma sin validar).
- **Bento Box:** el patrón "el tamaño de la celda es la jerarquía" (`16a` §3) se aplicó pantalla por
  pantalla, no de forma uniforme — panel principal (KPIs con una celda hero), `/resources` (tarjetas
  con avatar de iniciales, sustituyendo `DataTable`), `/services` (se MANTUVO `DataTable`: sus 2
  columnas numéricas se benefician de la alineación tabular, decisión documentada en `17b`).
- **Hallazgo técnico real** (no solo teórico): los tokens DERIVADOS de `@theme inline`
  (`--radius-lg`, etc.) se congelan en `:root` y no vuelven a resolverse por Mood en un descendiente —
  solo el token BASE (`--radius`) cascada con normalidad. Cualquier CSS/estilo nuevo que dependa del
  Mood debe usar el token base, nunca el derivado — ver `apps/web/CLAUDE.md` para el detalle completo
  y la corrección aplicada.
- Sin dependencias nuevas, sin migración, sin endpoint nuevo (extensión de uno existente).

## Tipografías reales por Mood, autohospedadas (Hito 18b, `docs/hitos/18a_fonts_selection.md`, `docs/hitos/18b_fonts_selfhost.md`)

Cierra la "Fase 2" que la sección anterior (Hito 17a) dejaba explícitamente pendiente: el placeholder
de Geist en Editorial/Artesanal se sustituye por 2 familias reales (**Fraunces** para titulares de
Editorial, **Space Mono** Bold para titulares y datos de Artesanal), autohospedadas vía
`next/font/local` — nunca `next/font/google` (`16c` §1.3: no admite carga dinámica por tenant).
Contemporáneo no cambia (Geist ya era su carácter real, no una aproximación, según `16a`/`18a`).
Ambas SIL OFL 1.1, con su `OFL.txt` real junto a cada `.woff2` en `apps/web/app/fonts/`. Detalle
completo en `apps/web/CLAUDE.md`.

- **Dónde se declaran (decisión de arquitectura, no un detalle menor):** `app/(dashboard)/layout.tsx`,
  nunca `app/layout.tsx` (raíz). `next/font/local` solo descarga un archivo cuando se usa para pintar
  texto en la página cargada; como `--font-mood-heading` solo existe bajo `[data-mood]`, que a su vez
  solo existe en el shell del Dashboard (nunca en `<html>`, misma regla de aislamiento que ya protege
  al Portal público del Hito 17a), declarar las 2 fuentes nuevas en el layout raíz las habría
  convertido en peso muerto en `/login` y el portal público — verificado y corregido con medición de
  red real (Playwright, `next dev` y `next start`): antes de mover la declaración, esas 2 superficies
  descargaban los mismos ~138 KB de fuentes que nunca usan; después, vuelven a su peso de antes de
  este hito.
- **Peso medido por Mood** (red real, no estimado): Contemporáneo 51.2 KB (sin cambio), Editorial
  169.3 KB (+118.1 KB Fraunces), Artesanal 67.5 KB (+16.3 KB Space Mono). Nunca se descargan las 2
  fuentes nuevas a la vez — solo la del Mood activo del tenant.
- **Corrección de bug de diseño detectado antes de cablear (`18a` §4.1):** `--font-mood-heading-weight`
  de Artesanal estaba fijado a `600`, un peso que Space Mono no tiene (solo 400/700) — corregido a
  `700` en el mismo cambio, evitando negrita sintética.
- Sin dependencias nuevas (`next/font/local` viene con Next.js), sin migración, sin endpoint nuevo. El
  eje de color de marca (`getAccessibleBrandColors()`) se verificó sin regresión con 2 colores
  extremos en los 3 Moods.

## Portal público — split-screen de escritorio ancho (Hito 18c, `docs/hitos/16a_design_blueprint.md`
§2, `docs/hitos/16b_marketing_cro_review.md`, `docs/hitos/18c_portal_splitscreen.md`)

Evoluciona la Dirección 1 "Recibo" (Hito 12 M5, intacta) exclusivamente en escritorio MUY ancho
(`min-[1440px]:`, no el "≥1280px" de ejemplo que citaba `16a` §2.1 — ver el razonamiento numérico
completo en `apps/web/CLAUDE.md`). Nueva pieza de UI en `components/public/portal-cover-panel.tsx`,
consumida por `app/(public)/[slug]/page.tsx`; ningún componente de la Dirección 1 existente cambia de
estructura, copy ni lógica (el flujo de 4 pasos, el honeypot y el recibo son literalmente los mismos).

- **Regla de diseño no negociable, verificada con medición real:** la columna del formulario nunca
  cae por debajo de los 960px que `10a` §3.3 ya usa como contenedor de escritorio — no por una
  proporción con un mínimo suave, sino porque está FIJADA a exactamente 960px de ancho
  (`min-[1440px]:w-[960px] min-[1440px]:shrink-0`); el panel de imagen ocupa el resto del viewport.
- **Degradación en 3 niveles** (nunca un degradado genérico ni un monograma inventado, misma
  disciplina que el logo de `10a` §3.2): foto real de `Tenant.coverImageUrl` con velo de marca →
  logo sobre composición tipográfica del nombre (logo nunca escalado por encima de su resolución
  nativa) → solo composición tipográfica. Todo el panel es `aria-hidden` — el nombre del tenant sigue
  siendo accesible únicamente como texto real, sin cambios, en la cabecera y el H1.
- **Bloqueo de datos (cerrado en `hito18-expose-cover-image`):** `Tenant.coverImageUrl` existe en el
  esquema desde Hito 17a y ya era editable desde `/settings`, pero el endpoint público que alimenta
  el portal (`GET /api/public/tenants/:slug`) no lo exponía en su DTO — quedaba fuera de la propiedad
  de archivos de esta tarea (solo `apps/web/components/public/**`/`apps/web/app/(public)/**`). Se
  cerró como extensión de campo en el endpoint EXISTENTE (mismo patrón que `logoUrl`, sin gate: no es
  endpoint nuevo, no es migración, no toca auth) — detalle en `docs/hitos/18c_portal_splitscreen.md`
  y el registro de la tarea. El portal en producción ya puede mostrar la foto real del negocio; el
  fallback de logo/tipografía sigue activo solo cuando el tenant no tiene `coverImageUrl`.
- Sin dependencias nuevas, sin migración, sin endpoint nuevo, sin cambio de terminología de negocio.

## Moods de composición en portal y panel (Hito 20, `docs/hitos/20a_moods_composicion_propuesta.md`, `docs/hitos/20d_moods_composicion_implementacion.md`)

Un Mood (`Tenant.configJson.mood`) decide la composición, no solo tokens, y es el mismo para panel y
portal. Cada Mood implementa unas piezas con contrato tipado (`apps/web/types/mood-components.ts`) y un
registro elige el set: `components/public/moods/registry.ts` (portal, Editorial/Artesanal en
`next/dynamic`) y `components/dashboard/moods/registry.ts` (panel). Toda la lógica sigue compartida
(`hooks/use-booking-funnel.ts`, `handleTransition` del panel); una pieza solo decide cómo se dispone.
El DTO público `GET /api/public/tenants/:slug` gana `mood` (sin exponer `configJson`). Fraunces y Space
Mono (`app/fonts/mood-fonts.ts`) van sin `preload`: cada Mood descarga solo su familia. El color de marca
sigue fuera del Mood (`getAccessibleBrandColors`).
## Landing page por negocio (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md`)

Cada `Tenant` puede publicar una página propia conectada al flujo de reserva. Sin migración ni dependencias nuevas;
gate 4.4 aprobado por Juan (2026-10-01) para ampliar el DTO público existente.

- **Datos:** `Tenant.configJson.landing` (`LandingConfig` en `@core-reservas/types`), validado con
  `apps/api/src/schemas/landing.schema.ts#landingConfigSchema` (`.strict()`, límites de longitud, URLs solo `https://`,
  texto plano). Lo guardado se re-valida en cada lectura (`readLandingConfig`): un valor inválido equivale a "no publicada".
- **API:** `GET`/`PATCH /api/tenants/:id/landing` (autenticado, `TENANT_ADMIN`, mismo tenant o `404`; el `PATCH` reemplaza
  la landing entera). El DTO público `GET /api/public/tenants/:slug` gana `mood` y `landing` (`null` si no está publicada).
  Ningún endpoint público nuevo.
- **Rutas web:** `/{slug}` = landing si está publicada, si no el flujo como antes. `/{slug}/reservar` = el flujo
  (`components/public/booking-funnel.tsx`, `noindex`), con `?servicio={id}` para entrar en el paso 2 con ese servicio.
  Los emails de recuperación apuntan a `/{slug}/reservar`.
- **Moods:** la landing compone por Mood (`components/public/landing/mood-layout.ts`) sobre el `data-mood` y las fuentes
  que pone el layout del portal (Hito 20a); el flujo usa el registro `getPortalMood` y `useBookingFunnel`.
- **Editor:** `/settings/landing` (solo admin), vista previa en vivo con el componente real de la landing.

## Landing por negocio, rediseño (Hito 21d, `docs/hitos/21d_landing_rediseno.md`)

`LandingConfig` gana `highlights`, `serviceDescriptions`, `teamProfiles` y `testimonials` (sin migración; las landings
anteriores se actualizan al leerlas con `upgradeStoredLanding` y siguen publicadas). La página añade navegación,
estado en vivo, franja de datos y bloque final, con composición propia por Mood y solo tokens de Hito 21a.

## CRM integrado, Fase 1: ficha, KPIs, segmentos, listado, notas, etiquetas y CSV (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`)

Sin dependencias ni endpoints públicos. Una migración aditiva (`20261001230000_crm_notes_tags`, gate 4.1 aprobada
por Juan el 2026-10-01): tablas `UserNote`, `Tag`, `UserTag` e índice `Booking(tenantId, userId)`.

- **Notas** (`UserNote`): ambos roles escriben; borra el autor o un `TENANT_ADMIN`. Nunca visibles al cliente final.
- **Etiquetas** (`Tag` + `UserTag`): catálogo por tenant (máx. 50, nombre único sin distinguir mayúsculas, color =
  clave de paleta de `CRM_TAG_COLOR_KEYS` en `@core-reservas/types`). Gestionar catálogo: `TENANT_ADMIN`; asignar:
  ambos roles. Borrar una etiqueta la quita de todos los clientes (`onDelete: Cascade`).
- **CSV** (`GET /api/crm/users/export.csv`, solo `TENANT_ADMIN`): mismos filtros que el listado, BOM UTF-8, CRLF,
  celdas de texto neutralizadas contra inyección de fórmulas, `Cache-Control: no-store`.

- **API** (`authenticate` + `authorize(TENANT_ADMIN, TENANT_STAFF)`): `GET /api/crm/users` (búsqueda, segmento,
  orden, paginación; devuelve `segmentCounts` de toda la base y `currencyCode`) y `GET /api/crm/users/:id` (ficha:
  contacto, KPIs, segmento, historial). `GET /api/users` no cambia de contrato.
- **Capas:** `crm.routes.ts` → `crm.controller.ts` → `crm.service.ts` → `crm.repository.ts`; cálculo puro en
  `validation/crm.rules.ts` (tests en `crm.rules.test.ts`). Igual que Finanzas, carga todas las filas del tenant y
  calcula en JS (límite de escala declarado).
- **Una sola definición con Finanzas:** la ventana de recurrencia (90 días) y los multiplicadores de churn (2x/3x)
  se importan de `finance-analytics.rules.ts`. En ambos paneles, un cliente con una reserva futura
  `PENDING`/`CONFIRMED` nunca cuenta como "En riesgo"/"Perdido".
- **Web:** `/clients` (listado con chips de segmento, búsqueda con debounce en `hooks/use-crm-users.ts`, orden y
  paginación) y `/clients/[id]` (ficha con "Editar" y "Nueva reserva" con el cliente preseleccionado vía
  `BookingFormDialog#defaultUserId`).

## CRM integrado, Fase 2A: no presentado, comunicaciones, consentimiento y supresión (Hito 20f, `docs/hitos/20e_crm_fase2_propuesta.md`)

Sin dependencias. Una migración aditiva (`20261002010000_crm_fase2a`, gate 4.1 aprobada por Juan el 2026-10-02) que
además activa RLS en `UserNote`, `Tag` y `UserTag` (la de la Fase 1 no lo hacía).

- **No presentado** (`BookingStatus.NO_SHOW`): única entrada `CONFIRMED -> NO_SHOW`, terminal, y solo si `startTime`
  ya pasó (`booking.rules.ts#canMarkNoShow`, `400` si no). No envía email. El CRM cuenta ausencias y marca "Poco
  fiable" con 2 o más en 12 meses (`UNRELIABLE_NO_SHOW_THRESHOLD`); Finanzas lo muestra como ingreso no realizado
  (`revenueProjection.noShowLast30Days`) y lo cuenta como hueco ocupado en la ocupación.
- **Registro de comunicaciones** (`UserCommunication`): `notification.service.ts` escribe una fila por cada email al
  cliente final (confirmada, rechazada, cancelada tras confirmar) con `SENT`/`FAILED`/`SKIPPED_NO_EMAIL` y el id de
  Resend. Sin cuerpo ni dirección. Si la escritura falla, se loguea con ids y el envío no se ve afectado.
- **Consentimiento de marketing** (`User.marketingConsent`, `marketingConsentAt`, `marketingConsentSource`): solo lo
  da el cliente, con una casilla opcional y desmarcada en el paso 3 del portal (visible solo si escribe email). Se
  guarda tras crear la reserva; una casilla sin marcar nunca retira un consentimiento existente. El panel solo
  puede retirarlo (`DELETE /api/crm/users/:id/marketing-consent`, ambos roles).
- **Supresión RGPD** (`POST /api/crm/users/:id/anonymize`, `TENANT_ADMIN`, cuerpo `{ confirmation: "ELIMINAR" }`):
  en una transacción, nombre "Cliente eliminado", teléfono `anon-<uuid>` (el índice único lo exige; nunca se muestra
  ni se busca), email y consentimiento a `null`, `Booking.contactName` a `null`, notas y etiquetas borradas,
  `anonymizedAt` fijado. Reservas y comunicaciones se conservan. Después: `409` en notas, etiquetas, segunda
  supresión y `PATCH /api/users/:id`; el panel no lo ofrece en "Nueva reserva".
- **Web:** estado y color `--status-no-show` (token fijo), botón "No presentado" solo en reservas confirmadas ya
  empezadas, aviso "Poco fiable" en listado y ficha, secciones "Comunicaciones" y "Privacidad" en la ficha, columnas
  nuevas en el CSV (ausencias, consentimiento y su fecha).

## Shell, paletas y tipografías por Mood (Hito 21a, `docs/hitos/21a_rediseno_shell_propuesta.md`, `docs/hitos/21a_rediseno_shell_implementacion.md`)

- El Mood define ahora la paleta NEUTRA (fondo, tarjetas, tinta, bordes, barra) además de composición y
  tipografía; el color de MARCA sigue fuera (inyectado en línea por `getAccessibleBrandColors`) y solo tiñe
  acentos. `:root` es el grafito de Contemporáneo; Editorial y Artesanal redefinen los tokens base en su bloque
  `[data-mood]` (y redeclaran `--surface`/`--ink*`, porque un alias se resuelve donde se declara).
- Fuentes: Instrument Sans global, Newsreader (Editorial) y Bricolage Grotesque (Artesanal) vía `next/font/google`
  (descarga en el build, servidas desde el propio dominio, `preload: false` en las de Mood).
- El logo del Tenant vive en la portada del Panel (`components/dashboard/panel-cover.tsx`), no en la barra lateral.
- Imágenes del portal: `Tenant.coverImageUrl` + galería publicada de la landing (`lib/portal-images.ts`), sin
  almacenamiento propio. Subir ficheros (Supabase Storage) queda pendiente de las puertas 4.2 y 4.4.

## Ficha de cliente con análisis (Hito 20g, `docs/hitos/20g_ficha_cliente_analitica_propuesta.md`)

Aprobado por Juan el 2026-10-02. Sin migración, dependencias ni endpoints nuevos: `GET /api/crm/users/:id` gana
`insights`.

- **Reglas puras** en `apps/api/src/validation/crm-insights.rules.ts` (tests en `crm-insights.rules.test.ts`):
  gasto 12 meses; valor estimado a 12 meses (ticket medio × 365 / frecuencia media, solo con 3+ visitas, se muestra
  como estimación); próxima visita esperada (última visita + su frecuencia: `booked`, `on_time`, `late`, `unknown`);
  comparativa con el resto de clientes con visitas (percentil de gasto, solo con 5+ clientes, y ticket frente a la
  media del negocio); serie mensual y rejilla día × hora calculadas con `computeRevenueTrend` y
  `computeDemandHeatmap` de Finanzas (mismo calendario local; la rejilla usa 365 días); día y franja preferidos (3+
  reservas); antelación media al reservar (`startTime - createdAt`); reparto de servicios y recursos; aviso medio
  al cancelar, aproximado con `updatedAt` (no hay `cancelledAt`).
- `CrmBookingRecord` gana `createdAt`/`updatedAt`; el historial del DTO no los expone.
- **Web:** la ficha `/clients/[id]` se divide en 4 pestañas por `?tab=` (`resumen`, `analisis`, `historial`,
  `notas`). Piezas compartidas del rediseño (Hito 21a §6) en `apps/web/components/dashboard/primitives/`
  (`PageHeader`, `EntityHeader`, `StatTile`/`StatRow`, `Section`, `TabNav`; tipos en `types/ui-primitives.ts`) y
  gráficos compartidos con Finanzas en `components/dashboard/charts/` (`TrendBars`, `WeekHourHeatmap`; tipos en
  `types/charts.ts`). Solo tokens de tema.
- Fuera: puntualidad (no hay hora de llegada; requiere migración).

## Ficha de recursos, Fase 1 (Hito 21b, `docs/hitos/21b_ficha_recursos.md`)

`/resources/[id]` muestra, por recurso, cifras de 4 semanas frente a las 4 anteriores, agenda de 7 días con huecos,
ocupación por día, servicios prestados, clientes principales e historial. Datos de `GET /api/resources/:id/insights`
(autenticado) y, para las tarjetas de `/resources`, `GET /api/resources/insights`. Capas: `resource-insights.repository.ts`
→ `validation/resource-insights.rules.ts` (puro, reutiliza `computeOccupancy` de Finanzas) → `resource-insights.service.ts`
→ controller → `resource.routes.ts` (`/insights` antes de `/:id`). Sin migración. Las piezas de maquetación
(`components/dashboard/primitives/`) son las mismas que usa la ficha de cliente (Hito 21a §6). La Fase 2 (tipo de recurso, horario propio,
ausencias, servicios por recurso, vínculo con `Operator` y ficha de plantilla) necesita migración.

## Recursos y plantilla, Fase 2 (Hito 21c, `docs/hitos/21c_recursos_fase2.md`)

Migración aditiva `20261002120000_resource_fase2`: `Resource.kind`, `Resource.workingHours`, `ResourceService`,
`ResourceTimeOff`, `Operator.displayName`, `Operator.resourceId`. `bookingService.createBooking` rechaza (panel y
portal) un servicio que el recurso no presta (`409 SERVICE_NOT_OFFERED`) y una hora fuera de su horario propio o en
una ausencia (`409 RESOURCE_UNAVAILABLE`, la ausencia se comprueba tras el bloqueo por recurso). Reglas puras en
`validation/resource-availability.rules.ts`. La ficha calcula ocupación y huecos sobre negocio ∩ horario propio menos
ausencias (`ResourceSchedule` en `resource-insights.rules.ts`). El DTO público de recursos gana `serviceIds` y
`workingHours`; las ausencias nunca se publican. Web: bloque «Disponibilidad» en `/resources/[id]`, filtro por tipo en
`/resources`, plantilla unificada en `/team` y ficha `/team/[id]` que reutiliza `ResourceMetrics`.

## Sellado del MVP: aviso de privacidad y enlace de la reserva (Hito 22a, `docs/hitos/22a_sellado_mvp_propuesta.md`)

- Aviso de privacidad: datos legales del negocio en `Tenant.configJson.legal` (sin migración), editables en Ajustes
  (`GET`/`PATCH /api/tenants/:id/legal`, admin). El portal muestra la primera capa en el paso 3 y la página completa en
  `/{slug}/privacidad`. El texto es una plantilla pendiente de revisión legal.
- Enlace de la reserva (gates 4.3 + 4.4 aprobados por el founder el 2026-10-02): token HMAC-SHA256 sin estado
  (`apps/api/src/utils/booking-link-token.ts`, firmado con `BOOKING_LINK_SECRET`, caduca 7 días después del inicio).
  `POST /api/public/tenants/:slug/bookings` devuelve `{status, manageToken}` (el honeypot devuelve un token válido de
  una reserva inexistente). `GET /api/public/bookings/:token` y `POST /api/public/bookings/:token/cancel`, con limitador
  propio (30/10 min, 200/24 h por IP). El cliente cancela `PENDING`/`CONFIRMED` hasta 24 h antes
  (`validation/customer-cancel.rules.ts`); después ve el teléfono de la landing. Al cancelar se avisa por email a los
  admins del negocio y el cliente recibe un justificante (`CommunicationKind.BOOKING_CANCELLED_BY_CUSTOMER`, migración
  aditiva `20261002160000_customer_cancel_email` aprobada el 2026-10-02), registrado en el CRM.
  Web: enlace en el paso 4, en el email de confirmación y página `/{slug}/reserva/{token}` (`noindex`, `no-referrer`).
- Disponibilidad real (B6): `GET /api/public/tenants/:slug/availability?resourceId=&date=YYYY-MM-DD` devuelve los
  intervalos ocupados de un recurso alrededor de ese día local (reservas `PENDING`/`CONFIRMED` y ausencias, fusionados:
  no se ve ni el motivo ni cuántas reservas hay). Solo días de hoy a hoy + `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`; limitador
  120/10 min y 1000/24 h por IP. El paso 2 del portal quita las horas que se solapan (`lib/slot-availability.ts`); si la
  consulta falla, vuelve a la rejilla por horario y el servidor sigue rechazando con 409 una hora ocupada.

## Página de reservas en Contemporáneo y Artesanal (Hito 21e, `docs/hitos/21e_reservas_moods_propuesta.md`, `docs/hitos/21e_reservas_moods_implementacion.md`)

- `PortalMoodComponents.layout` decide la composición del embudo: `classic` (Editorial, la de Hito 18c/21a), `column`
  (Contemporáneo: desde 1440 px fotos a toda altura y cabecera en la columna del formulario) y `rail` (Artesanal: desde
  1440 px una columna de tinta con nombre, fotos y pasos que hace de resumen). `booking-funnel.tsx` es el único sitio que
  compone; el estado sigue en `use-booking-funnel.ts`.
- Pasos con nombre (`components/public/funnel-steps.ts`), semana de 7 días paginada (`lib/portal-day-pages.ts`) y logo
  compartido (`components/public/tenant-logo.tsx`). El recibo monoespaciado de Hito 12 (`ticket-summary.tsx`) se retiró.
- Sin tokens, fuentes, dependencias ni endpoints nuevos.

## Dos Moods y colores de fondo (Hito 21f, `docs/hitos/21f_fondos_y_moods.md`)

- Sustituye lo dicho arriba sobre Artesanal: quedan Contemporáneo y Editorial. Un `configJson.mood = "artesanal"` guardado
  se lee como Contemporáneo (sin migración). Ya no existen la composición `rail` ni la barra `block`.
- Fondos: `configJson.theme.{dashboardBackground,siteBackground}` vía `PATCH /api/tenants/:id/branding`; el DTO público
  expone solo `siteBackground`. `lib/surface-palette.ts` deriva la paleta neutra entera desde un color con contraste
  comprobado en tests; `lib/tenant-theme.ts#buildThemedRootStyle` la aplica en el contenedor `[data-mood]` y re-evalúa el
  color de marca contra ese fondo. **Regla:** un token neutro nuevo que deba seguir al fondo se añade también a
  `buildSurfacePalette`.

## Ficha de servicio y productos (Hito 23a)

- `/services/[id]`: cifras de 4 semanas frente a las 4 anteriores, tendencia de ingresos, quién lo presta, mejores
  clientes, próximas reservas (14 días) e historial. Los servicios ganan descripción y foto por enlace https.
- `/products` y `/products/[id]`: catálogo con foto por enlace, "Registrar venta" (ambos roles; cliente y reserva
  opcionales), historial con "Anular" (admin). Modelo `Product` + `ProductSale` (precio unitario congelado, anulación sin
  borrado).
- Finanzas: celda "Productos" (ingresos, unidades, ticket, peso sobre el total, más vendidos), selector
  Reservas/Productos/Todo en la evolución de ingresos y ventas en el CSV. La previsión del mes solo cuenta reservas.
- Piezas compartidas: `components/dashboard/charts/revenue-trend-section.tsx`, `EntityHeader.imageUrl` y las secciones
  de agenda/historial de la ficha de recurso, ahora genéricas.

## Cambiar la hora de una reserva (Hito 26d, gate 4.4 aprobado por Juan el 2026-10-04)

- Antes cambiar la hora era cancelar y crear otra reserva; el enlace del cliente solo permitía cancelar.
- Panel: «Cambiar hora» en cada tarjeta activa de la Agenda abre `app/(dashboard)/booking-reschedule-dialog.tsx`, que
  envía `PATCH /api/bookings/:id/time` (autenticado, ambos roles) con `{ startTime, expectedStartTime }`. Mantiene
  recurso, servicio, duración y estado. Avisa (sin bloquear) fuera de horario o en un cierre, como «Nueva reserva». Si
  la reserva estaba confirmada, el cliente recibe «Tu reserva ha cambiado de hora» con el enlace nuevo.
- Cliente: «Cambiar la hora» en `/{slug}/reserva/{token}` reutiliza el paso 2 del embudo (`Step2Schedule`, con su propio
  hueco sin marcar como ocupado) y llama `POST /api/public/bookings/:token/reschedule` (`{ startTime }`, mismo limitador
  que el enlace). Hasta 24 h antes, como cancelar. Aplica horario del negocio, cierres y antelación máxima del portal.
  La reserva vuelve a `PENDING` y los administradores reciben un email. La respuesta trae el token nuevo (su caducidad
  depende de la fecha) y la página cambia la URL.
- Común (`booking.service.ts#moveBooking`): recurso y servicio activos, el recurso ofrece el servicio, horario propio del
  recurso, y dentro de la transacción con el bloqueo por recurso: sin solapes (excluida la propia reserva) ni ausencias.
  Escritura compare-and-swap sobre estado y hora de inicio (`bookingRepository.reschedule`), que además pone
  `reminderSentAt` a `null` para que la nueva hora tenga su recordatorio. Sin migración ni dependencias.

## WhatsApp fase 1: avisos salientes (cerrada en código; PR 1 = base y consentimiento, gate 4.1; PR 2 = envío real, gate 4.3; baja desde el enlace, gate 4.4; todo aprobado por Juan el 2026-10-04)

Objetivo de la fase: mandar por WhatsApp (Cloud API de Meta, plantillas de Utilidad) los mismos avisos que ya salen por email,
con el email como respaldo. No hay bot que responda (fase 2).

- **Consentimiento propio**, separado del de marketing: casilla sin marcar en el paso 3, visible solo si el negocio tiene
  WhatsApp listo (`whatsappNotices` en el DTO público). Se guarda en `User.whatsappOptInAt/Source`; la baja en
  `whatsappOptOutAt`.
- **Configuración por negocio** en `Tenant.configJson.whatsapp` (`enabled`, `phoneNumberId`, `countryCode`): cada negocio envía
  desde su propio número dentro de la cuenta de WhatsApp Business de la plataforma (marca blanca). El token de Meta es de la
  plataforma y vive en `WHATSAPP_ACCESS_TOKEN`.
- **Plantillas** en `apps/api/src/infrastructure/whatsapp/whatsapp-templates.ts`, comunes a todos los negocios (el nombre del
  negocio es una variable). Se registran en Meta con `npm run whatsapp:templates --workspace=apps/api`.
- **Envío (PR 2):** `notification.service` dispara la versión WhatsApp de los 6 avisos al cliente junto al email, sin esperarla
  (`services/whatsapp-notice.service.ts`). Sale solo con token, negocio listo, consentimiento vigente, cliente no anonimizado y
  número internacional. Cola en memoria por número (`infrastructure/whatsapp/send-queue.ts`): de uno en uno, pausa aleatoria de
  1-3 s, máximo 20 por minuto y 500 en espera. Cada intento queda en el CRM con `channel = WHATSAPP` (salvo el cambio de hora,
  que tampoco se registra por email). En producción la API no arranca con un token corto o de ejemplo, ni sin token si algún
  negocio tiene WhatsApp encendido.
- **Ajustes y baja (PR 3):** el administrador enciende los avisos y fija el prefijo en Ajustes; el número lo conecta solo la
  plataforma (`PATCH /api/tenants/:id/whatsapp-number`, clave de plataforma). El portal pide el consentimiento solo si hay
  token y el negocio está listo. La ficha del cliente permite darle de baja.
- **Baja desde el enlace de la reserva:** `POST /api/public/bookings/:token/whatsapp-opt-out` (mismo token firmado y límite
  que cancelar). Solo retira el consentimiento, nunca lo da; es idempotente. El DTO de la reserva gana `whatsappNotices` y la
  página muestra «Dejar de recibir avisos por WhatsApp» solo cuando el cliente los recibe.
- Falta: la prueba de envío real (token y número de prueba de Meta) y el webhook de estados (gate 4.4), en una fase 1b.
