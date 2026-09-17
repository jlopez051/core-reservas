# apps/api — notas locales

Ver también `/CLAUDE.md` (raíz, constitución del sistema) y `/docs/architecture.md`
(layout completo del monorepo y decisiones de arquitectura).

## Estado actual (Hito 5)

- `GET /health` (Hito 1) — liveness check trivial, público.
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  (Hito 5) — sesión de `Operator` vía JWT (8h, sin refresh tokens) en
  cookie `httpOnly`. `login` requiere `{ tenantSlug, email, password }`
  (email único solo por tenant); cualquier fallo de credenciales devuelve
  el mismo `401` genérico. Ver `docs/hitos/05_auth_rbac.md`.
- `/api/operators` (Hito 5) — CRUD de `Operator` **sin `DELETE`**, todas
  las rutas `authenticate` + `authorize('TENANT_ADMIN')`. `tenantId`
  siempre del JWT, nunca del body. Nunca devuelve `passwordHash`
  (`SafeOperator`). Arranque en frío del primer operator de un tenant:
  `npm run seed:operator --workspace=apps/api` (ver doc de cierre sección 7).
- `/api/tenants` (Hito 2, auth en Hito 5) — CRUD de `Tenant`: `POST`, `GET`
  (list), `PATCH /:id`, `DELETE /:id` (soft-delete) protegidos por
  `platformAuth` (header `X-Platform-Key` vs `PLATFORM_API_KEY` env var —
  mecanismo de plataforma, NO un rol de `Operator`). `GET /:id` usa
  `authenticate` (cualquier `Operator`) y solo permite leer el tenant
  propio (`404` si `:id` no coincide con `req.auth.tenantId`).
- `/api/resources`, `/api/services` (Hito 3, auth en Hito 5) — CRUD de
  `Resource` y `Service`, mismo patrón de 5 rutas cada uno, `tenantId`
  **siempre del JWT** (`req.auth.tenantId`, nunca del body/query —
  cualquier `tenantId` que el cliente envíe se ignora en silencio).
  `POST`/`PATCH`/`DELETE` requieren `authorize('TENANT_ADMIN')`; ambos
  `GET` aceptan `authorize('TENANT_ADMIN', 'TENANT_STAFF')`. `GET /:id`
  devuelve `404` si la entidad pertenece a otro tenant. Ver
  `docs/hitos/03_resource_service_crud.md` y `docs/hitos/05_auth_rbac.md`.
- `/api/users` (Hito 4, auth en Hito 5) — CRUD de `User` **sin `DELETE`**
  (decisión firme del founder): `POST`, `GET` (list, scoped por
  `req.auth.tenantId`), `GET /:id`, `PATCH /:id` (solo `name` — un body
  con `phoneNumber` se rechaza con `400`, `updateUserSchema` es
  `.strict()`). Único compuesto `(tenantId, phoneNumber)` en el esquema
  (migración `add_user_phone_unique_per_tenant`) — violarlo devuelve `409
  CONFLICT`. Todos los verbos requieren `authenticate` (cualquier rol).
  `GET/PATCH /:id` devuelven `404` si el `User` pertenece a otro tenant.
  Ver `docs/hitos/04_user_booking_crud.md` y `docs/hitos/05_auth_rbac.md`.
- `/api/bookings` (Hito 4, auth en Hito 5) — CRUD de `Booking` **sin
  `DELETE` físico** (cancelar es `PATCH { status: 'CANCELLED' }`): `POST`,
  `GET` (list, scoped por `req.auth.tenantId` — cualquier `?tenantId=` en
  la query se ignora — + `resourceId`/`userId`/`status` opcionales), `GET
  /:id`, `PATCH /:id` (solo `{ status }`, máquina de estados estricta —
  ver doc de cierre). Valida que `User`/`Resource`/`Service` existan y
  pertenezcan al mismo `tenantId` (404 uniforme para "no existe" y "existe
  en otro tenant"), que `Resource`/`Service` estén activos (409 si no), y
  anti-solapes a nivel de aplicación dentro de un `prisma.$transaction`
  (409 si hay solape; condición de carrera conocida y aceptada por el
  founder, ver doc de cierre). Todos los verbos requieren `authenticate`
  (cualquier rol). Ver `docs/hitos/04_user_booking_crud.md` y
  `docs/hitos/05_auth_rbac.md`.

- `/api/public/tenants/:slug`, `/api/public/tenants/:slug/resources`,
  `/api/public/tenants/:slug/services` (Hito 8, Fase 1) — primera
  superficie pública del sistema, orientada al cliente final (no a un
  `Operator`). Sin `authenticate`/`authorize`/`platformAuth`: el tenant se
  resuelve siempre por `:slug` vía `middleware/resolve-public-tenant.ts`
  (nunca por `id` interno, que nunca se expone en esta superficie), y un
  slug inexistente o un tenant con `isActive:false` devuelven el mismo
  `404` genérico (no se distingue). Puebla `req.publicTenant` — un campo
  separado de `req.auth`, que una request pública nunca tiene. DTOs
  deliberadamente acotados (`PublicTenantDto` excluye `id`/
  `whatsappNumber`/`configJson`; `Resource`/`Service` sí exponen su `id`,
  necesario para que la Fase 2 los referencie al crear una reserva).
  Reutilizan `tenantRepository.findBySlug`/`resourceRepository.findMany`/
  `serviceRepository.findMany` sin cambios. La Fase 2 (crear un `Booking`
  desde este portal) está fuera de alcance hasta pasar su propia revisión
  de seguridad (rate limiting, validación) — ver `docs/hitos/08a_public_portal_fase1_read.md`.

## Flujo de una request (Tenant / Resource / Service / User / Booking / Operator)

```
routes/<entidad>.routes.ts
  → middleware/authenticate.ts (verifica JWT de la cookie, puebla req.auth) [salvo /api/auth/login]
  → middleware/authorize.ts (verifica req.auth.role) [donde aplique, ver matriz RBAC]
  → middleware/validate.ts (valida req.body con schemas/<entidad>.schema.ts, Zod)
  → controllers/<entidad>.controller.ts (mapeo HTTP puro; lee tenantId de req.auth, nunca del body/query)
  → services/<entidad>.service.ts (reglas de negocio: 404/409/400, recibe tenantId como parámetro explícito)
  → repositories/<entidad>.repository.ts (único módulo autorizado a usar @prisma/client)
  → repositories/prisma-client.ts (instancia compartida de PrismaClient)
```

`Tenant` es la excepción: `POST`/`PATCH`/`DELETE`/listado global usan
`middleware/platform-auth.ts` (`X-Platform-Key`) en vez de
`authenticate`/`authorize` — ver `docs/hitos/05_auth_rbac.md` sección 6.

`Resource`, `Service` y `User` son entidades hijas de `Tenant`: sus
servicios importan `tenantRepository` y verifican que el `tenantId`
recibido exista (404 `NotFoundError` si no) antes de crear la fila. Sus
repositorios usan los tipos "unchecked" de Prisma
(`Prisma.ResourceUncheckedCreateInput`, etc.) para poder setear `tenantId`
como escalar directo en vez de una relación anidada `tenant: { connect }`.
`User` además tiene un índice único compuesto `(tenantId, phoneNumber)`
(Hito 4) — `user.repository.ts#findByTenantAndPhone` lo consulta antes de
crear, y `user.service.ts` lanza `ConflictError` si ya existe una fila
(mismo patrón de pre-check que `tenant.service.ts` usa para `slug`, no
captura de la excepción Prisma `P2002`).

`Booking` es hija de `Tenant`, `User`, `Resource` y `Service` a la vez:
`booking.service.ts` verifica que las tres últimas existan **y**
pertenezcan al mismo `tenantId` del booking (404 uniforme para "no existe"
y "existe en otro tenant", ver doc de Hito 4), que `Resource`/`Service`
estén `isActive`, y ejecuta el anti-solapes dentro de
`bookingRepository.transaction()` (envuelve `prisma.$transaction`,
manteniendo el import de `@prisma/client` confinado al repositorio). Su
`PATCH` solo acepta `{ status }` y pasa por una máquina de estados
estricta (`validation/booking.rules.ts#isValidStatusTransition`) — ver
`docs/hitos/04_user_booking_crud.md` para el diagrama completo y la
condición de carrera conocida/aceptada del anti-solapes.

Errores: los servicios lanzan `NotFoundError` / `ConflictError` / `ValidationError`
(`src/errors/domain-error.ts`, todas subclases de `DomainError`).
`middleware/error-handler.ts` las mapea a 404 / 409 / 400 respectivamente; cualquier
otro error no capturado cae a un 500 genérico (sin filtrar el mensaje interno).

Las reglas de formato de cada entidad viven una sola vez en su
`src/validation/<entidad>.rules.ts` (p.ej. slug URL-safe y colores hex para
`Tenant`; nombre no vacío para `Resource`; nombre no vacío, duración entera
positiva y precio no negativo para `Service`; nombre no vacío y formato de
teléfono para `User`; rango de fechas y máquina de estados para `Booking`)
y las reutilizan tanto el esquema Zod (rechazo rápido en el borde HTTP)
como el propio servicio (para que valgan también si el servicio se llama
desde otro lugar, p.ej. un futuro flujo admin del bot de WhatsApp).

PII: `src/utils/pii.ts#maskPhoneNumber` enmascara números de teléfono para
cualquier log/display futuro (p.ej. el bot de WhatsApp). Ningún mensaje de
error de dominio actual incluye un `phoneNumber` en texto plano — las
referencias son siempre por `id`/`tenantId` (root CLAUDE.md, sección 4).

## Comandos

```bash
npm run dev:server        # tsx watch, puerto 4000 por defecto (PORT en .env)
npm run build:server      # tsc -p apps/api/tsconfig.json
npm run lint:server       # eslint src
npx prisma migrate dev    # requiere aprobación explícita (ver CLAUDE.md raíz, sección 4)
                           # nota (Hito 4/5): en shells sin TTY, `migrate dev` fallback
                           # documentado en docs/hitos/04_user_booking_crud.md y
                           # docs/hitos/05_auth_rbac.md
                           # (migrate diff --script + migrate deploy).
SEED_TENANT_SLUG=<slug> SEED_OPERATOR_EMAIL=<email> SEED_OPERATOR_PASSWORD=<pwd> \
  npm run seed:operator --workspace=apps/api
                           # arranque en frío: crea/actualiza el primer Operator
                           # de un tenant (ver docs/hitos/05_auth_rbac.md sección 7).
```

## Pendiente / fuera de alcance de Hito 5

- `DELETE` en `User`/`Operator`; `DELETE` físico en `Booking` (cancelar =
  `PATCH { status: 'CANCELLED' }`).
- Reprogramación de bookings (cambiar horario/recurso de una reserva
  existente) — el MVP es cancelar + crear una nueva.
- Exclusion constraints de Postgres para el anti-solapes de `Booking`
  (cerraría la condición de carrera documentada en Hito 4).
- Refresh tokens, blacklist/revocación de JWT, rate-limiting de
  `/api/auth/login` — decisión firme del founder para este hito, ver
  `docs/hitos/05_auth_rbac.md` sección 9.
- Páginas de login / cualquier UI de auth en `apps/web` (Hito 6).
- Tests automatizados (Hitos 2-5 se validaron con pruebas manuales vía curl
  contra Postgres local — ver `docs/hitos/02_tenant_crud.md`,
  `docs/hitos/03_resource_service_crud.md`,
  `docs/hitos/04_user_booking_crud.md` y `docs/hitos/05_auth_rbac.md`).
