Documento de Cierre: Hito 5 - Autenticación y RBAC (Backend)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 5 (Operator, JWT session auth, RBAC, protección de plataforma — solo backend)
Estado: Completado y Aprobado (revisado y verificado independientemente por
  el CEO — ver commit de este hito).

**Corrección de infraestructura (2026-09-16, detectada durante Hito 6):**
la migración `add_operator_and_role` y toda la evidencia funcional de la
sección 6/7, descritas como corridas "contra Postgres real en Docker", en
realidad corrieron contra un proceso `embedded-postgres` sobrante de una
sesión anterior que interceptaba `localhost:5432` en lugar del contenedor
Docker real (que permanecía `healthy` pero vacío). Detalle completo del
hallazgo y su corrección en `docs/hitos/02_tenant_crud.md` sección 0.1.
Impacto: ninguno en la lógica de negocio (el middleware `authenticate`/
`authorize`, el aislamiento multi-tenant y `X-Platform-Key` son correctos
y se re-verificaron); la migración se re-aplicó desde cero contra el
contenedor Docker real sin error, y los `Operator`/`Tenant` de prueba de
esta sección ya no existen.

## 1. Resumen del Hito

Primera feature de seguridad real sobre el CRUD público de Hitos 2-4: se
introduce la entidad `Operator` (el usuario "staff" de un `Tenant`, con rol
`TENANT_ADMIN` o `TENANT_STAFF`), un mecanismo de sesión JWT de vida única
(8h, sin refresh tokens) en cookie `httpOnly`, un middleware de
autenticación/autorización (`authenticate` + `authorize(...roles)`), y un
mecanismo completamente aparte para proteger la gestión de `Tenant`
(`X-Platform-Key`, sin relación con `Operator`/JWT). Las 4 entidades de
negocio de Hitos 3-4 (`Resource`, `Service`, `User`, `Booking`) quedan
protegidas detrás de `authenticate` (+ `authorize` donde aplica) y su
`tenantId` deja de ser un input del cliente: siempre se toma de
`req.auth.tenantId` (el JWT verificado). `apps/web` no se tocó — sin
páginas de login, eso es Hito 6.

Dos approval gates de la constitución (CLAUDE.md sección 4) fueron
aprobados explícitamente por el founder antes de empezar: la migración de
`Operator`/`OperatorRole`, y la instalación de `jsonwebtoken`, `bcrypt`,
`cors`.

## 2. Cambios de esquema

Un único cambio, aprobado explícitamente por el founder antes de
ejecutarse:

```prisma
model Operator {
  id           String       @id @default(uuid())
  tenantId     String
  tenant       Tenant       @relation(fields: [tenantId], references: [id])
  email        String
  passwordHash String
  role         OperatorRole
  isActive     Boolean      @default(true)
  createdAt    DateTime     @default(now())

  @@unique([tenantId, email])
  @@index([tenantId])
}

enum OperatorRole {
  TENANT_ADMIN
  TENANT_STAFF
}
```

`Tenant` también gana el campo de relación inversa `operators Operator[]`
(requerido por Prisma para toda relación explícita declarada en el otro
lado, igual que `users`/`resources`/`services`/`bookings`) — no es un
campo de negocio nuevo, es la contraparte obligatoria de la relación
`Operator.tenant`.

### Detalle de la migración

- **Verificación previa:** no aplica un chequeo de duplicados como en
  Hito 4 (`User.phoneNumber`) porque `Operator` es una tabla completamente
  nueva — no hay filas preexistentes que puedan violar
  `@@unique([tenantId, email])`.
- **Método de ejecución (mismo flujo no interactivo que Hito 4):**
  `npx prisma migrate dev --name add_operator_and_role` es el comando
  "natural", pero esta shell sigue sin TTY interactivo (mismo error de
  Prisma 6.19.3 documentado en Hito 4: `"Prisma Migrate has detected that
  the environment is non-interactive..."`). Se usó el mismo flujo
  equivalente:
  1. `npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`
     — generó el SQL diff contra la base real (confirmada al día,
     `migrate status` → `Database schema is up to date!`, 2 migraciones,
     antes de este paso).
  2. Se creó manualmente la carpeta
     `prisma/migrations/20260916212751_add_operator_and_role/` con ese
     `migration.sql` exacto (`CREATE TYPE "OperatorRole"`, `CREATE TABLE
     "Operator"`, índice `Operator_tenantId_idx`, índice único
     `Operator_tenantId_email_key`, FK `Operator_tenantId_fkey`).
  3. `npx prisma migrate deploy` — aplicó la migración y la registró en
     `_prisma_migrations`.
  4. `npx prisma generate` — regeneró el Prisma Client con el nuevo
     modelo/enum.
- `npx prisma migrate status` confirmó `Database schema is up to date!`
  antes (2 migraciones: Hito 2 + Hito 4) y después (3 migraciones) de la
  migración. No se modificó ningún otro modelo/campo del esquema.
- `docker ps` confirmó `core-reservas-db` (`postgres:16`) `healthy` antes y
  durante toda la sesión de pruebas — mismo contenedor reutilizado desde
  Hito 2.

## 3. Dependencias instaladas (aprobadas)

En `apps/api/package.json` (`dependencies`): `jsonwebtoken@^9.0.3`,
`bcrypt@^6.0.0`, `cors@^2.8.6`. En `devDependencies`: `@types/jsonwebtoken`,
`@types/bcrypt`, `@types/cors` (necesarios para TypeScript estricto sin
`any`, no son dependencias de runtime nuevas más allá de las 3 aprobadas).

**`bcrypt` nativo — sin desviación:** `npm install` avisó que el script de
instalación nativo de `bcrypt@6.0.0` (`node-gyp-build`) no estaba cubierto
por `allowScripts` del `package.json` raíz. Antes de dar por buena la
instalación se verificó explícitamente si el addon nativo funcionaba
(`bcrypt.hash`/`bcrypt.compare` de extremo a extremo desde Node
directamente contra el `bcrypt` instalado): **funcionó correctamente**
(hash generado y verificado con éxito), probablemente porque el paquete
trae un binario prebuilt para esta plataforma que no requiere ejecutar el
script de compilación. **No fue necesario el fallback a `bcryptjs`** — se
usa `bcrypt` (el aprobado) tal cual.

No se añadió `cookie-parser`: se decidió parsear/escribir la única cookie
de sesión a mano (`src/utils/cookies.ts`) para no introducir una cuarta
dependencia no aprobada — ver sección 5.

`git diff --stat -- apps/web/package.json` → vacío. Las únicas
dependencias nuevas en todo el repo son las 3 aprobadas (más sus
`@types/*`).

## 4. Backend implementado (`apps/api/src`)

### Infraestructura de auth

- `src/utils/jwt.ts` — `signOperatorToken({ operatorId, tenantId, role })`
  (expira en `8h`, sin refresh tokens) y `verifyOperatorToken(token)`
  (valida forma del payload decodificado, no solo la firma). Secreto leído
  de `process.env.JWT_SECRET` en cada llamada (no cacheado a nivel de
  módulo).
- `src/utils/password.ts` — `hashPassword`/`verifyPassword` sobre
  `bcrypt`, `SALT_ROUNDS = 12`.
- `src/utils/cookies.ts` — `SESSION_COOKIE_NAME`, `readSessionCookie`
  (parseo manual del header `Cookie`), `setSessionCookie` (`httpOnly`,
  `Secure` solo si `NODE_ENV=production`, `SameSite=Lax`, `maxAge` 8h),
  `clearSessionCookie`.
- `src/utils/request-auth.ts` — `getAuth(req)`, helper compartido por
  todos los controllers protegidos: narrows `req.auth` a no-opcional,
  lanzando `401 UnauthorizedError` si por algún motivo faltara (defensa en
  profundidad — no debería ocurrir dado el wiring de rutas).
- `src/types/express.d.ts` — augmenta `Express.Request` con
  `auth?: AuthenticatedOperator` (tipo importado de
  `@core-reservas/types`), sin usar `any`.
- `src/errors/domain-error.ts` — añadidos `UnauthorizedError` (401) y
  `ForbiddenError` (403), mismo patrón que `NotFoundError`/`ConflictError`/
  `ValidationError`.
- `src/middleware/authenticate.ts` — lee la cookie, verifica el JWT, puebla
  `req.auth`; cualquier fallo (cookie ausente, JWT inválido/expirado/mal
  firmado) → `401` genérico, sin detallar la causa ni loguear el token.
- `src/middleware/authorize.ts` — `authorize(...roles: OperatorRole[])`;
  si `req.auth` falta → `401` (fail-safe); si el rol no está en la lista →
  `403`. Debe ejecutarse siempre después de `authenticate`.
- `src/middleware/platform-auth.ts` — compara `X-Platform-Key` contra
  `process.env.PLATFORM_API_KEY`; ausencia/valor no configurado/mismatch →
  `401`. Completamente independiente de `authenticate`/`authorize`.

### `Operator` — CRUD sin `DELETE`

- `src/validation/operator.rules.ts` — `isValidEmail` (regex estructural
  básica), `isValidPassword` (mínimo 8 caracteres).
- `src/repositories/operator.repository.ts` — `create`, `findById`,
  `findByTenantAndEmail` (usa el índice único compuesto, mismo patrón que
  `findBySlug`/`findByTenantAndPhone`), `findMany` (scoped por
  `tenantId`), `update`. Sin `delete`/`softDelete`.
- `src/services/operator.service.ts` — expone `SafeOperator = Omit<Operator,
  "passwordHash">` y `toSafeOperator()`; **ninguna** función del servicio
  devuelve el `Operator` de Prisma sin pasar por este mapeo. `tenantId` es
  siempre un parámetro explícito (nunca leído de un objeto `Tenant`
  buscado por id — el tenant del admin autenticado es correcto por
  construcción). `getOperatorById`/`updateOperator` devuelven `404` si el
  `id` no existe o pertenece a otro tenant.
- `src/schemas/operator.schema.ts` — `createOperatorSchema` (`email`,
  `password`, `role`), `updateOperatorSchema` (`.partial().strict()`,
  incluye además `isActive`). **Sin `tenantId`** en ningún esquema.
- `src/controllers/operator.controller.ts` / `src/routes/operator.routes.ts`
  — 4 rutas, todas `authenticate` + `authorize('TENANT_ADMIN')`: `POST`,
  `GET` (list, scoped), `GET /:id`, `PATCH /:id`. Sin `DELETE` (mismo
  criterio que `User` en Hito 4).

### `/api/auth/*`

- `src/schemas/auth.schema.ts` — `loginSchema`: `tenantSlug` + `email` +
  `password`. `tenantSlug` es obligatorio porque `Operator.email` es único
  solo por tenant (`@@unique([tenantId, email])`), no global — dos tenants
  distintos podrían tener un operator con el mismo email, así que el login
  necesita desambiguar. Se optó por `tenantSlug` (no `tenantId` UUID) por
  ser el dato que un humano operador razonablemente conoce/escribe.
- `src/services/auth.service.ts` — `login` resuelve el `Tenant` por
  `slug`, busca el `Operator` por `(tenantId, email)`, verifica
  `isActive` y la contraseña con `bcrypt.compare`. **Cualquier** fallo
  (slug inexistente, tenant inactivo, email inexistente en ese tenant,
  operator inactivo, contraseña incorrecta) devuelve el MISMO
  `401 UnauthorizedError` con el mensaje genérico `"Invalid email or
  password."` — nunca revela cuál de las verificaciones falló.
- `src/controllers/auth.controller.ts` / `src/routes/auth.routes.ts` —
  `POST /api/auth/login` (sin `authenticate`, es el punto de entrada),
  `POST /api/auth/logout` (sin `authenticate` — limpiar una cookie ya
  ausente es inofensivo), `GET /api/auth/me` (con `authenticate`, devuelve
  exactamente `{ operatorId, tenantId, role }` extraído del JWT verificado,
  nunca de una consulta a la tabla `Operator` — así es estructuralmente
  imposible que incluya `passwordHash`).

### `Resource`, `Service`, `User`, `Booking` — protegidos + `tenantId` desde el JWT

- `src/schemas/resource.schema.ts` / `service.schema.ts` / `user.schema.ts`
  / `booking.schema.ts` — el campo `tenantId` se eliminó de
  `createXSchema` (y por tanto de `updateXSchema`, que deriva de él vía
  `.partial()`). Ninguno de estos esquemas es `.strict()`, así que un
  `tenantId` que el cliente siga enviando en el body es **descartado
  silenciosamente** por el comportamiento por defecto de Zod (`strip`
  unknown keys) — no se rechaza con 400, por instrucción explícita del
  founder ("ignóralo, no falles").
- `src/services/resource.service.ts` / `service.service.ts` /
  `user.service.ts` / `booking.service.ts` — todas las funciones ahora
  reciben `tenantId` como primer parámetro explícito (siempre
  `req.auth.tenantId`, nunca del body/query). `getXById`/`updateX` (y,
  para `Booking`, también `updateBookingStatus`) verifican que la entidad
  pertenezca a ese `tenantId`, devolviendo el mismo `404 NotFoundError`
  tanto si el id no existe como si pertenece a otro tenant (mismo patrón
  que `booking.service.ts` ya usaba en Hito 4 para
  `User`/`Resource`/`Service` referenciados al crear un `Booking`) — esto
  es una extensión deliberada más allá de lo mínimo pedido, para que un
  Operator del Tenant A no pueda leer/modificar filas del Tenant B
  adivinando un UUID vía `GET/PATCH /:id`. `listResources`/`listServices`/
  `listUsers` ya no aceptan un `tenantId` opcional (antes un filtro
  querystring) — ahora siempre reciben el `tenantId` del JWT.
- `src/controllers/*.controller.ts` — cada handler llama a
  `getAuth(req)` para obtener `{ tenantId }` y lo pasa explícitamente al
  servicio. `booking.controller.ts#getListOptionsFromQuery` ya no lee
  `tenantId` de `req.query` en absoluto (antes era obligatorio ahí); ahora
  lo recibe como parámetro desde `req.auth.tenantId` — cualquier
  `?tenantId=` que un cliente envíe se ignora sin ser siquiera leído.
- `src/routes/resource.routes.ts` / `service.routes.ts` — `authenticate` +
  `authorize('TENANT_ADMIN')` en `POST`/`PATCH`/`DELETE`; `authenticate` +
  `authorize('TENANT_ADMIN', 'TENANT_STAFF')` en ambos `GET`.
- `src/routes/user.routes.ts` / `booking.routes.ts` — `authenticate` +
  `authorize('TENANT_ADMIN', 'TENANT_STAFF')` en los 4 verbos (cualquier
  rol autenticado, sin restricción adicional).

### `Tenant` — dos mecanismos de guarda distintos

- `src/routes/tenant.routes.ts` — `POST`, `PATCH`, `DELETE`, y el listado
  global `GET /api/tenants`, usan `platformAuth` (`X-Platform-Key`), no
  `authenticate`/JWT. `GET /api/tenants/:id` usa `authenticate` (cualquier
  rol de `Operator`).
- `src/controllers/tenant.controller.ts#getTenantById` — tras
  `authenticate`, compara `:id` contra `req.auth.tenantId`; si no
  coinciden, `404 NotFoundError` (nunca revela que el tenant `:id` existe
  si no es el propio) — mismo criterio "no-leak" que el resto de
  entidades.
- **Decisión documentada:** `GET /api/tenants` (listado global) se dejó
  protegido por `platformAuth`, no público ni por `authenticate` — listar
  todos los tenants es información de plataforma (cuántos clientes tiene
  Core Reservas, sus slugs/nombres), no algo que un `Operator` de un solo
  tenant deba poder ver.

### `app.ts`

- Se registra `cors({ origin: process.env.DASHBOARD_ORIGIN ??
  "http://localhost:3000", credentials: true })` antes que cualquier
  router, para headers CORS consistentes en toda la API (incluido
  `/health`). `credentials: true` es necesario para que un futuro
  `apps/web` (Hito 6) pueda enviar/recibir la cookie `httpOnly`
  cross-origin.
- Se registran `authRouter` y `operatorRouter` junto a los routers
  existentes.

### `packages/types`

- `OperatorRole = "TENANT_ADMIN" | "TENANT_STAFF"`.
- `AuthenticatedOperator { operatorId, tenantId, role }` — la forma exacta
  de `req.auth` y de la respuesta de `/api/auth/me`. Nada orientado a UI se
  añadió (eso es Hito 6).

## 5. Sección dedicada: matriz RBAC

| Entidad     | Verbo(s)                  | Roles permitidos                  |
|-------------|----------------------------|------------------------------------|
| `Operator`  | POST, GET, GET/:id, PATCH  | `TENANT_ADMIN`                     |
| `Resource`  | POST, PATCH, DELETE        | `TENANT_ADMIN`                     |
| `Resource`  | GET, GET/:id               | `TENANT_ADMIN`, `TENANT_STAFF`     |
| `Service`   | POST, PATCH, DELETE        | `TENANT_ADMIN`                     |
| `Service`   | GET, GET/:id               | `TENANT_ADMIN`, `TENANT_STAFF`     |
| `User`      | todos                      | `TENANT_ADMIN`, `TENANT_STAFF`     |
| `Booking`   | todos                      | `TENANT_ADMIN`, `TENANT_STAFF`     |
| `Tenant`    | GET/:id                    | cualquier rol (solo su propio id)  |
| `Tenant`    | POST, GET, PATCH, DELETE   | N/A — `platformAuth`, no un rol de `Operator` |

En todos los casos, `authenticate` corre primero (puebla `req.auth`) y
`authorize(...)` corre después (verifica `req.auth.role`); `authorize`
falla seguro con `401` si `req.auth` faltara por cualquier motivo.

## 6. Sección dedicada: protección de plataforma (`X-Platform-Key`)

`middleware/platform-auth.ts` compara el header `X-Platform-Key` contra
`process.env.PLATFORM_API_KEY` (valor de desarrollo generado
aleatoriamente en `.env`, nunca commiteado — ver `.gitignore`). Es
deliberadamente un mecanismo aparte del `Operator`/JWT: gestionar
`Tenant`s (crear/editar/borrar/listar globalmente) es una operación de
staff de la plataforma Core Reservas, no algo que ningún rol de `Operator`
(que siempre pertenece a un único `Tenant`) deba poder hacer. Cualquier
fallo (header ausente, env var no configurada, valor incorrecto) devuelve
`401 UnauthorizedError` sin detalle. El valor nunca se loguea ni se
imprime en consola en ningún punto del código.

## 7. Sección dedicada: arranque en frío del primer `Operator`

`POST /api/operators` requiere `authenticate` + `authorize('TENANT_ADMIN')`
— por construcción, ningún `Operator` puede crear al primer `Operator` de
un tenant recién creado, porque todavía no hay ninguno para autenticarse.
Se resolvió con `apps/api/scripts/seed-operator.ts`, un script standalone
(`npm run seed:operator --workspace=apps/api`) que:

1. Lee `SEED_TENANT_SLUG`, `SEED_OPERATOR_EMAIL`, `SEED_OPERATOR_PASSWORD`
   y opcionalmente `SEED_OPERATOR_ROLE` (default `TENANT_ADMIN`) de
   variables de entorno (nunca como argumentos de línea de comandos
   visibles en `ps`/shell history de forma más expuesta de lo necesario).
2. Resuelve el `Tenant` por `slug` directamente con Prisma.
3. Hashea la contraseña con `hashPassword` (el mismo helper que usa
   `operator.service.ts`, para que el hash sea indistinguible de uno creado
   vía API).
4. Hace `prisma.operator.upsert` sobre `(tenantId, email)` — idempotente,
   así que puede reusarse también para resetear la contraseña de un
   operator en desarrollo.
5. Nunca imprime el email ni la contraseña en su salida — solo
   `id`/`role`/`tenant.slug` del operator creado/actualizado.

Usado en la sección 8 para crear el primer `TENANT_ADMIN` de cada uno de
los dos tenants de prueba.

## 8. Evidencia de pruebas (contra Postgres real en Docker, `apps/api` en `localhost:4000`)

Fixtures creados para este hito:

- Tenant A: `369f3323-d655-45e6-9d19-97d80d71c2a4` (`hito5-tenant-a`).
- Tenant B: `08d6a8bf-0574-461d-b5ab-12f6b03424e5` (`hito5-tenant-b`).
- Operator TENANT_ADMIN de Tenant A: `f585c766-e9a9-4d0b-bb6f-17d7b42b8587`
  (`admin@hito5-a.example`, sembrado vía `seed-operator.ts`).
- Operator TENANT_STAFF de Tenant A: `f04ca63e-9bd3-435e-bd34-4ef56d5fa6ab`
  (`staff@hito5-a.example`, creado vía `POST /api/operators` autenticado
  como el admin anterior).
- Operator TENANT_ADMIN de Tenant B: `8464af25-989f-49ed-b6aa-7245f36a7f0c`
  (`admin@hito5-b.example`, sembrado vía `seed-operator.ts`).

### Protección de plataforma (`/api/tenants`)

1. `POST /api/tenants` sin header `X-Platform-Key` → `401 UNAUTHORIZED`
   (`"Invalid or missing platform API key."`).
2. `POST /api/tenants` con `X-Platform-Key` incorrecta → `401
   UNAUTHORIZED` (mismo mensaje).
3. `POST /api/tenants` con la key correcta → `201`, dos tenants creados
   (A y B).

### Login / sesión (`/api/auth/*`)

4. `POST /api/auth/login` con contraseña incorrecta → `401 UNAUTHORIZED`
   (`"Invalid email or password."`).
5. `POST /api/auth/login` con email inexistente en ese tenant → **mismo**
   `401` y **mismo** mensaje que el caso 4 (no distingue cuál falló).
6. `POST /api/auth/login` con credenciales válidas → `200`, header
   `Set-Cookie: core_reservas_session=<jwt>; Max-Age=28800; Path=/;
   HttpOnly; SameSite=Lax` (28800s = 8h exactas; sin `Secure` porque
   `NODE_ENV` no es `production` en este entorno de pruebas, tal como
   especifica el diseño); body `{ operatorId, tenantId, role }`, sin
   `passwordHash` en ningún punto.
7. `GET /api/auth/me` sin cookie → `401 UNAUTHORIZED`
   (`"Authentication required."`).
8. `GET /api/auth/me` con la cookie de la sesión válida → `200`,
   `{ operatorId, tenantId, role }` idéntico al devuelto por el login.
9. `POST /api/auth/logout` → `200`, cookie limpiada (`Set-Cookie` con
   expiración pasada); una request posterior con esa misma cookie a
   `/api/auth/me` → `401` de nuevo.

### `Operator` CRUD + arranque en frío

10. `seed-operator.ts` creó el primer `TENANT_ADMIN` de Tenant A y de
    Tenant B (ver sección 7) sin pasar por la API HTTP.
11. Autenticado como el admin de Tenant A, `POST /api/operators` (rol
    `TENANT_STAFF`) → `201`, respuesta sin `passwordHash`.
12. `GET /api/operators` (mismo admin) → `200`, lista con 2 operators
    (admin + staff), ninguno con `passwordHash`.
13. Login como el `TENANT_STAFF` recién creado → `200` (funciona igual que
    cualquier operator).
14. `GET /api/operators` autenticado como ese `TENANT_STAFF` → `403
    FORBIDDEN` (`"You do not have permission to perform this action."`) —
    solo `TENANT_ADMIN` gestiona operators.
15. Autenticado como el admin de Tenant B, `GET
    /api/operators/<id del admin de Tenant A>` → `404 NOT_FOUND` — no se
    filtra existencia entre tenants.

### RBAC sobre `Resource`/`Service`/`User`/`Booking`

16. `TENANT_STAFF` de Tenant A, `POST /api/resources` → `403 FORBIDDEN`.
17. `TENANT_ADMIN` de Tenant A, `POST /api/resources` → `201`.
18. `TENANT_STAFF` de Tenant A, `GET /api/resources` → `200` (lectura
    permitida a ambos roles).
19. `POST /api/resources` con `{ "name": "...", "tenantId": "<Tenant B>" }`
    (intento de forzar el tenant desde el body) → `201`, pero el recurso
    creado queda con `tenantId` = Tenant A (el del JWT) — el `tenantId`
    del body se ignoró silenciosamente, sin error.
20. Rutas sin cookie: `GET /api/resources`, `GET /api/tenants/:id` → ambas
    `401 UNAUTHORIZED` (`"Authentication required."`).

### Aislamiento cross-tenant (`Booking`, caso central del founder)

21. Con fixtures de `Service`/`User`/`Resource` creados en Tenant A, se
    creó un `Booking` en Tenant A (autenticado como su admin).
22. `GET /api/bookings` (sin query) autenticado como Tenant A → `200`, 1
    resultado (el de Tenant A).
23. `GET /api/bookings?tenantId=<Tenant B>` — **mismo** operator de Tenant
    A — → `200`, **el mismo resultado que el caso 22** (el booking de
    Tenant A), confirmando que el `tenantId` de la query string se ignora
    por completo y el del JWT es la única fuente de verdad. Nunca se
    devolvieron datos de Tenant B.

### `Tenant` GET/:id scoping

24. `GET /api/tenants/<id propio>` autenticado → `200`.
25. `GET /api/tenants/<id de otro tenant>` autenticado → `404 NOT_FOUND`
    (no revela que el otro tenant existe).

### Verificación de ausencia de secretos/PII en logs

Se inspeccionó el log completo del servidor (`stdout`/`stderr` durante
toda la sesión de pruebas, `npm run dev --workspace=apps/api`) con `grep`
para:
- El valor de `JWT_SECRET` (leído de `.env`) → **0 coincidencias**.
- El valor de `PLATFORM_API_KEY` → **0 coincidencias**.
- La cadena `passwordHash` → **0 coincidencias**.
- Las contraseñas de prueba en texto plano (`AdminPass123`,
  `StaffPass123`, `WrongPassword1`) → **0 coincidencias**.
- El prefijo de teléfono ficticio `+346` (convención de Hitos 2-4) → **0
  coincidencias**.

Todas las líneas de log del servidor durante las pruebas fueron mensajes
`[api] Unhandled error: <mensaje genérico del DomainError>` (p.ej.
`"Invalid or missing platform API key."`, `"Invalid email or password."`,
`"Authentication required."`) — ninguna incluye un JWT, una contraseña, un
hash, ni un teléfono.

### Comandos de calidad

- `npm run build --workspace=apps/api` (`tsc -p tsconfig.json`) → sin
  errores.
- `npm run lint --workspace=apps/api` (`eslint src`) → sin errores.
- `npx prisma migrate status` → `Database schema is up to date!` (3
  migraciones) tanto antes como después de las pruebas.

## 9. Gobernanza y alcance (cumplimiento de CLAUDE.md)

- **Approval gates (sección 4):** migración de `Operator`/`OperatorRole` y
  las 3 dependencias (`jsonwebtoken`, `bcrypt`, `cors`) fueron aprobadas
  explícitamente por el founder antes de ejecutarse/instalarse (ver tarea
  recibida). Ningún otro cambio de esquema ni dependencia adicional.
- **Gestión de secretos:** `JWT_SECRET` y `PLATFORM_API_KEY` viven solo en
  `.env` (gitignored, nunca commiteado — verificado con
  `git status --porcelain -- .env` y el `.gitignore` existente) y en
  `.env.example` con placeholders, nunca con el valor real. Ninguno de los
  dos se imprime jamás en logs/consola (verificado en la sección 8).
- **PII:** ningún `phoneNumber` ni `passwordHash` aparece en logs del
  servidor durante la sesión de pruebas (verificado en la sección 8).
  `Operator.email` no es la PII de "usuario final" que la constitución
  enmascara (esa regla aplica a `User.phoneNumber`), pero igualmente
  `seed-operator.ts` evita imprimirlo por higiene.
- **`apps/web` no tocado:** `git status --porcelain -- apps/web` vacío;
  `git diff --stat -- apps/web/package.json` vacío.
- **Sin nuevas dependencias fuera de las aprobadas:** verificado con
  `git diff -- apps/api/package.json package.json apps/web/package.json`
  — solo aparecen `jsonwebtoken`/`bcrypt`/`cors` (+ sus `@types/*`, no
  dependencias de runtime) y el nuevo script `seed:operator`.
- **Rate limiting / refresh tokens / blacklist de tokens:** explícitamente
  fuera de alcance por decisión del founder para este hito. Queda anotado
  aquí como brecha de hardening conocida y aceptada para una revisión de
  seguridad futura (junto con la condición de carrera del anti-solapes de
  `Booking`, documentada en Hito 4) — en particular, sin rate-limiting en
  `/api/auth/login`, un atacante con red access podría intentar fuerza
  bruta contra un `(tenantSlug, email)` conocido sin fricción.
- **Fuera de alcance respetado:** sin `DELETE` en `Operator`; sin páginas
  de login ni componente de UI; sin cambios de esquema más allá de
  `Operator`/`OperatorRole`; ninguna dependencia fuera de las 3 aprobadas
  (`cookie-parser` se evaluó y se decidió NO añadirla — ver sección 3).
