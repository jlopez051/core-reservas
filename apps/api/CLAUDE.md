# apps/api — notas locales

Ver también `/CLAUDE.md` (raíz, constitución del sistema) y `/docs/architecture.md`
(layout completo del monorepo y decisiones de arquitectura).

## Estado actual (Hito 5, + Hito 12 M2: ver sección «Endurecimiento previo al piloto»)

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
  `DELETE` físico** (cancelar es `PATCH { status: 'CANCELLED', expectedStatus: <estado que la UI mostraba> }`): `POST`,
  `GET` (list, scoped por `req.auth.tenantId` — cualquier `?tenantId=` en
  la query se ignora — + `resourceId`/`userId`/`status` opcionales), `GET
  /:id`, `PATCH /:id` (solo `{ status, expectedStatus }`, AMBOS obligatorios
  — sin `expectedStatus` es `400 VALIDATION_ERROR` —, máquina de estados
  estricta — ver doc de cierre y el bullet «`expectedStatus`» más abajo). Valida que `User`/`Resource`/`Service` existan y
  pertenezcan al mismo `tenantId` (404 uniforme para "no existe" y "existe
  en otro tenant"), que `Resource`/`Service` estén activos (409 si no), y
  anti-solapes a nivel de aplicación dentro de un `prisma.$transaction`
  (409 si hay solape; la condición de carrera de Hito 4 quedó cerrada en Hito 12 M2 con un
  bloqueo por `Resource`, ver «Endurecimiento previo al piloto»). Todos los verbos requieren `authenticate`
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

- `POST /api/public/tenants/:slug/bookings` (Hito 8, Fase 2) — primer
  endpoint público de **escritura** del sistema (crea `User`/`Booking` sin
  `authenticate`/`authorize`/`platformAuth`). Orden de middlewares:
  `publicBookingRateLimit` → `resolvePublicTenant` (Fase 1, reutilizado) →
  `validateBody(createPublicBookingSchema)` → controller. Reutiliza
  `bookingService.createBooking` (Hito 4) sin modificarlo.
  - **`trust proxy` configurable por `TRUST_PROXY`** (Hito 12 M2; en Hito 8 estaba fijo a `false` con
    la premisa «ningún proxy», que era falsa vía `apps/web`). **Leer la sección «Endurecimiento previo al
    piloto» más abajo**: default seguro `false`, `1` solo con proxy de borde y API no expuesta.
  - **Errores nuevos** (`src/errors/domain-error.ts`, del Hito 8; en M2 se añadió `BookingTooFarAheadError`): `PendingLimitError`
    (`409`, código `PENDING_LIMIT_REACHED`) y `DailyLimitError` (`429`,
    código `DAILY_LIMIT_REACHED`) — ambas subclases de `DomainError`,
    mismo patrón que las 5 preexistentes, cero líneas de las clases
    existentes tocadas.
  - **Los 4 números de control** (`CTO memo`, "Números exactos"):
    - Rate-limit por cliente (`middleware/public-booking-rate-limit.ts`, clave =
      `clientKeyFromIp(req.ip)`, ver «Endurecimiento»): 5 requests / 10 min (ráfaga)
      + 20 requests / 24h (sostenido), mismo código/mensaje `429 RATE_LIMITED` para
      ambas ventanas (para que un caller no pueda distinguir cuál saltó).
    - Tope de `PENDING` simultáneos: 3 por `(tenantId, phoneNumber)` — el
      4º intento devuelve `409 PENDING_LIMIT_REACHED`.
    - Tope de creación: 5 `Booking` creados en una ventana móvil de 24h
      por `(tenantId, phoneNumber)` — el 6º intento devuelve `429
      DAILY_LIMIT_REACHED`.
  - Honeypot (`website`, hallazgo F1): `z.unknown().optional()` en el
    schema (nunca un tipo estricto) + `validation/public-booking.rules.ts#isHoneypotFilled`
    fuera del schema. Cualquier contenido no vacío — incluidos tipos
    no-string, array u objeto vacío — dispara un éxito falso
    (`{"success":true,"data":{"status":"PENDING"}}`) sin tocar `User` ni
    `Booking`; solo `undefined`/`null` (campo omitido) se tratan como "no
    relleno".
  - Ver `docs/hitos/08b_public_portal_fase2_write.md` para el detalle
    completo (evidencia de pruebas contra Postgres real, desviaciones de
    diseño declaradas, y el fast-follow de gobernanza/honeypot que cerró
    la segunda pasada de `appsec-review`).

- **Notificación por email de nueva reserva pendiente** (Hito 8, Fase 4) —
  `services/notification.service.ts#sendNewBookingPendingNotification`,
  disparada de forma **no bloqueante** (`void`, sin `await`) desde
  `public-booking.service.ts#createPublicBooking` justo tras crear el
  `Booking` público. Destinatario: todos los `Operator` activos con `role:
  TENANT_ADMIN` del tenant del booking (`operatorRepository.findMany({
  tenantId, role: 'TENANT_ADMIN', isActive: true })` — sin campo
  `Tenant.contactEmail`, decisión del founder para evitar migración). Sin
  destinatarios, no es un error: se loguea y se sigue. Proveedor: Resend
  (`resend`, ver `docs/hitos/cto-memo-hito8-fase4-email-provider.md` para
  la selección) vía `infrastructure/email/resend-client.ts` — único módulo
  autorizado a importar `resend`, mismo patrón que `prisma-client.ts` para
  `@prisma/client`. Plantilla HTML en
  `infrastructure/email/templates/new-booking-pending.template.ts`,
  genérica/sin theming por `Tenant` (decisión explícita de alcance, no un
  descuido), con `serviceName`/`customerName`/`tenantName` escapados
  (`escapeHtml`) porque llegan de input público no autenticado. Nunca
  relanza: cualquier fallo (key inválida, red, rechazo de Resend) se
  captura y se loguea sin PII ni la propia `RESEND_API_KEY` — el `201` de
  la reserva no depende del resultado del envío. `RESEND_API_KEY`/
  `RESEND_FROM_EMAIL` nuevas en `.env`/`.env.example`. Ver
  `docs/hitos/08f_fase4_email_notification.md` para el detalle completo,
  incluida la plantilla renderizada con datos de ejemplo y el estado
  pendiente de una prueba de entrega real (bloqueado en dominio/dirección
  de prueba a confirmar por el founder).

- **`PATCH /api/bookings/:id` exige `expectedStatus`** (Hito 9, `docs/hitos/09e_expected_status.md`,
  cambio de contrato aprobado explícitamente por el founder). `updateBookingSchema` (`.strict()`)
  requiere `{ status, expectedStatus }`; `expectedStatus` es el estado que la UI del Operator MOSTRABA
  al decidir. `booking.service.ts#updateBookingStatus` comprueba, todo antes de escribir: (1) la
  reserva existe en el tenant (`404`); (2) `expectedStatus === estado real` — si no, `409 CONFLICT`
  con mensaje que nombra el estado real, sin escribir y sin email; (3) `expectedStatus -> status`
  válido según `booking.rules.ts` (tabla sin cambios; si no, `409 "Invalid status transition"`);
  (4) escritura como compare-and-swap atómico (`bookingRepository.updateStatus(id, expectedStatus,
  status)` = `updateMany WHERE id AND status = expectedStatus`) — `null` (perdió la carrera
  lectura/escritura) también da `409`. Así un Operator nunca sobrescribe a ciegas la decisión de
  otro (p.ej. "Rechazar" sobre una tarjeta obsoleta de una cita que otro ya confirmó). El email al
  cliente final sigue disparándose solo tras `PENDING -> CONFIRMED`/`PENDING -> CANCELLED` exitosas
  (se evalúa contra `expectedStatus`, que el CAS acaba de probar que era el estado real). Cualquier
  cliente nuevo del `PATCH` (p.ej. un futuro flujo admin del bot) DEBE enviar `expectedStatus`.

- **`Booking.contactName`** (Hito 9, fix `docs/hitos/09g_fix_booking_name.md`; migración aditiva
  `add_booking_contact_name`, `contactName String?`, aprobada por el founder solo para esta columna). Motivo:
  `findOrCreatePublicUser` reutiliza el `User` por `(tenantId, phoneNumber)` sin tocar su nombre (regla
  intacta, decisión del founder), así que cada `Booking` guarda el nombre de SU formulario.
  - `POST /api/public/tenants/:slug/bookings` guarda `input.name` en `Booking.contactName`; el `User`
    existente conserva su nombre.
  - `POST /api/bookings`: `contactName` opcional en `createBookingSchema` (no en blanco si se envía); si
    falta, `booking.service.ts#createBooking` guarda el nombre del `User` elegido
    (`resolveContactNameForCreate`).
  - Todas las respuestas de `Booking` son la fila Prisma cruda, así que exponen `contactName` (`null` en las
    reservas anteriores a la migración, sin backfill). Ningún endpoint embebe `Booking`.
  - Regla de lectura: `contactName ?? user.name` (`validation/booking-contact-name.rules.ts`, funciones
    puras con tests: `npx tsx --test apps/api/src/validation/booking-contact-name.rules.test.ts`).
  - Emails: el email al Operator (`sendNewBookingPendingNotification`, ahora recibe `customerName` ya
    resuelto, no `customer: User`) y los del cliente final (`sendBookingStatusUpdateNotification`, recibe
    `contactName` del booking) saludan/listan con el nombre de la RESERVA; mismo `escapeHtml` de siempre.

- **Horario de apertura en el portal público** (Hito 9, fix `docs/hitos/09h_fix_business_hours.md`;
  regla aprobada por el founder). `POST /api/public/tenants/:slug/bookings` RECHAZA con
  `400 OUTSIDE_BUSINESS_HOURS` (`OutsideBusinessHoursError`, `errors/domain-error.ts`) toda solicitud cuyo
  `[startTime, endTime)` (`endTime = startTime + Service.durationMin`) no quede DENTRO del horario de
  apertura del tenant. `POST /api/bookings` (Operator autenticado) NO valida horario: la UI solo avisa.
  - **Regla pura:** `validation/business-hours.rules.ts#checkWithinBusinessHours(businessHours, timezone,
    start, end)` (`Intl`, sin dependencias; tests: `TZ=UTC npx tsx --test
    apps/api/src/validation/business-hours.rules.test.ts`, también con `TZ=Europe/Madrid`). Cada instante se
    lee en el reloj de `Tenant.timezone` (correcta con DST; independiente de la zona del proceso).
  - **Semántica (réplica EXACTA de `apps/web/lib/business-hours.ts`, la rejilla del portal):** día ausente,
    `null`, malformado o con ventana `close <= open` (p.ej. nocturna) = CERRADO; el día se elige por el
    weekday LOCAL de `start`; dentro = `start >= open` Y `end <= close` (cierre INCLUSIVO para el fin) en la
    MISMA fecha local; cruzar medianoche local = rechazo. **Sin `businessHours` utilizable en ningún día
    (`{}`, todos `null`, no-objeto) = SIEMPRE rechazado**: un tenant sin horario configurado no puede recibir
    reservas públicas (coherente: el portal ya no le ofrece huecos). `Tenant.timezone` inválida (es texto
    libre en BD) también falla cerrado (`INVALID_TIMEZONE`).
  - **Orden en `createPublicBooking`:** tolerancia de reloj -> honeypot (éxito falso, antes de cualquier
    lectura: un bot no puede sondear el horario) -> **tope de antelación (M2, puro, sin BD)** -> `Service` existe (necesario para `endTime`) -> **horario**
    -> `findOrCreatePublicUser` -> topes `PENDING`/24h -> `createBooking`. Un rechazo por horario no crea `User`
    ni cuenta contra los topes (verificado en Postgres). Nota: el rate limit POR IP
    (`public-booking-rate-limit.ts`, sin tocar) sí cuenta toda petición, también las rechazadas.
  - **Status `400`:** convención de `domain-error.ts` para "el input viola una regla de negocio del servicio";
    reintentar el mismo valor nunca funcionará (a diferencia de `409`, donde ES el estado ajeno lo que
    bloquea). Código propio (no `VALIDATION_ERROR`) para que el portal distinga el copy. Mensaje genérico sin
    PII; el log lleva solo `tenantId` y el motivo (`CLOSED_DAY`, `BEFORE_OPENING`...).

## Endurecimiento previo al piloto (Hito 12 M2, `docs/hitos/12b_m2_prepilot_hardening.md`)

Cambios en autenticación/middlewares de seguridad aprobados por el founder (gate 4.3) SOLO para esta lista:
S-1 (clave del rate limit + `trust proxy`), límite de login, guardia de secretos JWT; más, sin gate, el tope
de antelación y el bloqueo por `Resource`. Cero dependencias, migraciones, endpoints o cambios de contrato
(salvo el código de error nuevo `BOOKING_TOO_FAR_AHEAD` y `429 RATE_LIMITED` en el login).

Variables de entorno nuevas, todas opcionales (parser puro y testeado: `src/config/security-config.ts`; un
valor puesto pero inválido HACE FALLAR el arranque en vez de ignorarse):

| Variable | Default | Efecto |
|---|---|---|
| `TRUST_PROXY` | sin definir = `false` | saltos de proxy de confianza (enteros `1..5`; `true`/listas se rechazan) |
| `LOGIN_RATE_WINDOW_MINUTES` | `15` | ventana móvil del límite de login |
| `LOGIN_MAX_ATTEMPTS_PER_IDENTITY` | `8` | fallos por `(tenantSlug, email)` por ventana |
| `LOGIN_MAX_ATTEMPTS_PER_IP` | `30` | fallos por IP cliente por ventana |
| `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` | `14` | antelación máxima del POST público, en días naturales del tenant (`0` = mismo día) |
| `NODE_ENV=production` | — | activa la guardia de `JWT_SECRET` |

- **`req.ip` y `TRUST_PROXY` (S-1).** El limitador cuenta `clientKeyFromIp(req.ip)` (`utils/client-key.ts`: IPv4
  tal cual, IPv4-mapeada -> IPv4, IPv6 -> prefijo `/64`); `app.ts` fija `trust proxy` desde `TRUST_PROXY`.
  **Medido (Next 16.3.5, `next dev` y `next start`):** el rewrite de `apps/web` NO añade `X-Forwarded-For` y deja
  pasar sin tocar el que traiga el cliente (solo añade `X-Forwarded-Host`). Consecuencias:
  - `TRUST_PROXY` sin definir: `req.ip` = socket = el servidor Next; todos los clientes del portal comparten
    cupo (síntoma S-1; correcto y aceptable solo en desarrollo). Ninguna cabecera falsificada sirve para evadir.
  - `TRUST_PROXY=1`: `req.ip` = ÚLTIMA entrada de `X-Forwarded-For` (la que añade el proxy pegado a `apps/api`).
    Correcto SOLO con topología `proxy de borde -> Next -> API` donde el borde AÑADE la IP real. **Requisito duro:
    el puerto de `apps/api` no debe ser alcanzable salvo por esa cadena** (red privada/firewall); si lo es, quien
    llegue directo rota `X-Forwarded-For` y obtiene un cupo nuevo por petición (demostrado, escenario 3 del doc de
    cierre). Un valor basura en la cabecera cae en un cupo compartido `unknown` (falla cerrado).
  - Next expuesto directamente a Internet SIN proxy de borde: no hay forma de conocer la IP real sin servidor
    custom; dejar `TRUST_PROXY` sin definir (cupo compartido; ver riesgo de DoS abajo).
  - `apps/web`: `API_ORIGIN` se evalúa en `next build` (el destino del rewrite queda en el build), no al arrancar.
  - En producción el arranque avisa (`console.warn`) si `TRUST_PROXY` no está definido.
- **Límite de login (S-2)** (`middleware/login-rate-limit.ts`, tras `validateBody`, antes del controller/BD/bcrypt).
  Dos contadores en memoria (ventana móvil): por IP cliente y por identidad (`sha256(tenantSlug + "\n" + email en
  minúsculas)`; hash para acotar memoria: el body no limita `email`). Cada intento toma un hueco ANTES de comprobar
  la contraseña y lo DEVUELVE si la respuesta no es `401` (login correcto o 5xx): solo cuentan los fallos reales. Un
  login correcto no borra otros huecos (evita resetear el contador de IP entrando a una cuenta propia). Lleno ->
  `429 RATE_LIMITED` con cuerpo FIJO (mismo para IP, identidad, cuenta existente o inexistente) y `Retry-After` =
  la espera más larga; con el límite lleno ni siquiera se evalúa una contraseña correcta. Sin logs.
  **Compromiso de DoS (aceptado):** quien conozca slug+email de un Operator puede mantenerlo fuera enviando
  `maxPerIdentity` fallos por ventana. Es una ventana móvil (nunca bloqueo permanente), las denegaciones no la
  extienden, otras identidades no se ven afectadas, y el atacante está acotado por el contador de IP. Emparejar
  identidad+IP evitaría ese DoS pero dejaría adivinar sin límite a un atacante distribuido: descartado. Recuperación:
  esperar la ventana o reiniciar el proceso (estado en memoria). **Con `TRUST_PROXY` sin definir detrás del rewrite,
  el contador de IP es GLOBAL: 30 fallos/15 min de cualquiera bloquean el login de todos** -> en cualquier despliegue
  real definir `TRUST_PROXY` bien (o subir `LOGIN_MAX_ATTEMPTS_PER_IP`).
- **Guardia de `JWT_SECRET` (S-5)** (`config/security-config.ts#assertProductionJwtSecret`, llamada en `server.ts` antes
  de `listen` y, como defensa en profundidad, en `utils/jwt.ts`): con `NODE_ENV=production` el proceso sale con código
  1 si el secreto falta, tiene <32 caracteres, <10 caracteres distintos o coincide (sin mayúsculas ni espacios) con
  valores de ejemplo conocidos o contiene `placeholder`/`change-me`/`example`/`dev-local`. Un test lee `.env.example` y
  exige que su valor sea rechazado. El mensaje nombra la regla, nunca el valor. Desarrollo: sin cambios.
  **`PLATFORM_API_KEY` NO está cubierta** (fuera de la lista aprobada): sigue aceptando el valor de ejemplo.
- **Tope de antelación (F-1)** (`validation/booking-advance.rules.ts`, `services/public-booking.service.ts`):
  `400 BOOKING_TOO_FAR_AHEAD` si el día natural local (`Tenant.timezone`) de `startTime` supera hoy+N. Días naturales,
  no horas móviles (la última fecha ofrecida se acepta hasta las 23:59); aritmética de días sobre Y/M/D locales, sin
  deriva por DST; zona inválida -> se evalúa en UTC (el chequeo de horario, siguiente, la rechaza). Va tras el honeypot
  y ANTES de `Service`, `findOrCreatePublicUser` y los topes: un rechazo no crea `User` ni cuenta contra ningún tope.
  `POST /api/bookings` (Operator) no tiene tope.
- **Bloqueo por `Resource` (F-3)** (`bookingRepository.lockResourceForBooking`, primera llamada dentro de
  `bookingService.createBooking`'s transacción): `pg_advisory_xact_lock(int, int)` con clave derivada del `resourceId`
  (`utils/advisory-lock-key.ts`, SHA-256 en JS, sin `hashtext`). Serializa las creaciones de un mismo recurso; la segunda
  lee el solape tras el COMMIT de la primera (READ COMMITTED, snapshot por sentencia) y recibe `409`. Sin migración.
  **Alcance:** solo protege a quien toma el bloqueo (todas las rutas de CREACIÓN de esta app pasan por
  `createBooking`; `PATCH` no puede crear reservas activas nuevas). Un escritor futuro que inserte por otra vía (SQL
  directo, un bot que se salte el servicio) NO queda cubierto: solo una exclusion constraint lo haría. Sin timeout
  propio: aplica el de la transacción interactiva de Prisma (5 s por defecto) y una contención extrema saldría como
  `500`, no como doble reserva. Falsos positivos de hash (dos recursos, misma clave de 32 bits) solo generan espera.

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
`PATCH` solo acepta `{ status, expectedStatus }` y pasa por una máquina de estados
estricta (`validation/booking.rules.ts#isValidStatusTransition`) — ver
`docs/hitos/04_user_booking_crud.md` para el diagrama completo y la
condición de carrera del anti-solapes (cerrada en Hito 12 M2 con un bloqueo por `Resource`).

Errores: los servicios lanzan `NotFoundError` / `ConflictError` / `ValidationError` (y, en el portal
público, `PendingLimitError` / `DailyLimitError` / `OutsideBusinessHoursError` /
`BookingTooFarAheadError`)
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
npm run typecheck --workspace=apps/api   # tsc --noEmit -p apps/api/tsconfig.json
npm test                  # (raíz) TODOS los *.test.ts del monorepo, ver abajo
npm run verify            # (raíz) typecheck + lint + test + build, falla al primer error
npx prisma migrate dev    # requiere aprobación explícita (ver CLAUDE.md raíz, sección 4)
                           # nota (Hito 4/5): en shells sin TTY, `migrate dev` fallback
                           # documentado en docs/hitos/04_user_booking_crud.md y
                           # docs/hitos/05_auth_rbac.md
                           # (migrate diff --script + migrate deploy).
SEED_TENANT_SLUG=<slug> SEED_OPERATOR_EMAIL=<email> SEED_OPERATOR_PASSWORD=<pwd> \
  npm run seed:operator --workspace=apps/api
                           # arranque en frío: crea/actualiza el primer Operator
                           # de un tenant (ver docs/hitos/05_auth_rbac.md sección 7).
npm run seed:demo --workspace=apps/api
                           # negocio de demostración "Estudio Olivo" con seis meses
                           # de historia, solo en la base local (ver docs/demo.md).
```

### Pruebas (Hito 12, M1)

Runner: `node:test` (integrado en Node) ejecutado con `tsx` (ya instalado). No
hay Jest/Vitest. El script `test` de la **raíz** descubre por glob
(`apps/**/*.test.ts`, `packages/**/*.test.ts`; Node excluye `node_modules`) y
ejecuta a la vez api y web, así que **una prueba nueva entra con solo crear
`algo.test.ts`, sin editar ningún script**. Los tests de api son funciones puras (`src/validation/*.rules.test.ts`, `src/config/`,
`src/utils/`) y, desde M2, pruebas de los limitadores con un servidor Express real en proceso
(`src/middleware/*-rate-limit.test.ts`: `app.listen(0)` + `fetch`, reloj inyectable); ninguno necesita Postgres.
Se ejecutan con `--tsconfig apps/web/tsconfig.json` (los tests de web
necesitan el alias `@/*`; para los de api es inocuo: usan imports relativos).
Una prueba de api que necesitara aliases propios o Postgres es decisión de M2.
Un solo archivo: `npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/validation/business-hours.rules.test.ts`.
Zona horaria: los 129 (62 de M1 + 67 de M2) pasan con `TZ=UTC`, `Europe/Madrid` y `America/Los_Angeles`.

## Pendiente / fuera de alcance de Hito 5

- `DELETE` en `User`/`Operator`; `DELETE` físico en `Booking` (cancelar =
  `PATCH { status: 'CANCELLED' }`).
- Cambiar el RECURSO de una reserva existente (cambiar la hora llegó en Hito 26d, ver al final).
- Exclusion constraints de Postgres para el anti-solapes de `Booking`
  (Hito 12 M2 cerró la carrera con un bloqueo por `Resource` para las rutas de creación de esta app; la
  constraint sigue siendo la única defensa frente a un escritor que no pase por `createBooking`).
- Refresh tokens, blacklist/revocación de JWT — decisión firme del founder para este hito, ver
  `docs/hitos/05_auth_rbac.md` sección 9. (La revocación llegó en Hito 26a, ver «Blindaje de sesión» al final.) (El rate-limiting de `/api/auth/login` que se dejó fuera
  aquí se añadió en Hito 12 M2 por decisión posterior del founder.)
- Páginas de login / cualquier UI de auth en `apps/web` (Hito 6).
- Tests automatizados (Hitos 2-5 se validaron con pruebas manuales vía curl
  contra Postgres local — ver `docs/hitos/02_tenant_crud.md`,
  `docs/hitos/03_resource_service_crud.md`,
  `docs/hitos/04_user_booking_crud.md` y `docs/hitos/05_auth_rbac.md`).

## Emails: marca blanca e identidad del remitente (Hito 12 M3, `docs/hitos/12c_m3_emails_operator.md`)

Sin migración, dependencia ni endpoint nuevos; el alcance de los avisos NO cambia (solo `PENDING -> CONFIRMED` /
`PENDING -> CANCELLED` al cliente final, decisión del founder).

- **Emails al cliente final** (`booking-confirmed`, `booking-cancelled`): cabecera y pie llevan `tenant.name`, nunca la
  marca de plataforma. La etiqueta con el nombre del negocio sobre el H1 se quitó (la cabecera ya lo dice). La fecha se
  formatea `"{fecha} a las {hora}"` en la zona del tenant SIN el identificador IANA (`format-email.ts#formatBookingStartTime`,
  compartido con el email al Operator). El rechazo ya no dice "menos de un minuto" (10b R4). El `<title>` y el asunto
  también se sanean (`escapeHtml` / `toSingleLineText`): el nombre del negocio es texto libre.
- **Email al Operator** (`new-booking-pending`): mantiene la marca de plataforma, ahora desde `email-identity.ts`
  (`resolvePlatformName()`, override `PLATFORM_NAME`, por defecto "Core Reservas") en vez de un literal repetido.
- **`infrastructure/email/email-identity.ts`** (puro, con tests `email-identity.test.ts`): `composeCustomerEnvelope({ tenantName,
  replyTo? })` -> `{ from, replyTo? }` con nombre visible = `Tenant.name` SANEADO y dirección = la de `RESEND_FROM_EMAIL`
  (acepta `Nombre <dir>` o dirección desnuda; sin definir = `onboarding@resend.dev`). Saneado (`sanitizeDisplayName`): fuera
  controles/CR/LF/NUL/U+2028-9/bidi/ancho cero, fuera `" < > \ @`, espacios colapsados, máx. 64 puntos de código; si queda
  vacío, cae al nombre de plataforma; entrecomillado solo si contiene comas/puntos/etc. Un `RESEND_FROM_EMAIL` mal formado
  LANZA `EmailIdentityError` (sin el valor en el mensaje): `notification.service.ts` lo captura y no envía (falla cerrado).
- **`Reply-To`**: `composeCustomerEnvelope` lo acepta y valida (solo una dirección desnuda válida; listas, `Nombre <a@b>`, CR/LF
  o basura se DESCARTAN, no se reparan). **Hoy `Tenant` no tiene ningún campo de email de contacto** (`configJson` no tiene
  convención ni se expone), así que el servicio no pasa `replyTo` y los emails salen sin él. Si se añade el campo (migración,
  gate 4.1), basta pasarlo en `notification.service.ts`; revisar entonces el pie "No respondas a este email".
- Variables: `RESEND_FROM_EMAIL` (comentada en `.env.example`) y `PLATFORM_NAME` (nueva, opcional).
- Tests: `npx tsx --tsconfig apps/web/tsconfig.json --test "apps/api/src/infrastructure/email/**/*.test.ts"`.

## Aviso de no-show: `CONFIRMED -> CANCELLED` también notifica al cliente final (Hito 13, `docs/hitos/13d_noshow_notification.md`)

Ampliación de alcance aprobada explícitamente por el founder (2026-09-28): antes de este hito, si el negocio
cancelaba una reserva que YA estaba `CONFIRMED`, el cliente final no recibía ningún aviso y se quedaba con un
"Confirmado" falso — riesgo real de no-show. Ahora `PATCH /api/bookings/:id` dispara un email también en esa
transición. Sin migración, sin dependencia nueva, sin endpoint nuevo, sin tocar `booking.rules.ts` (la tabla de
transiciones no cambia: `CONFIRMED -> CANCELLED` ya era válida desde Hito 4) ni el mecanismo de
compare-and-swap/`expectedStatus` (Hito 9, M2, intacto).

- **Regla de disparo, extraída y testeada** (`validation/booking-notification.rules.ts`, patrón
  "regla pura + test" de `booking.rules.ts#isValidStatusTransition`): dos predicados sin efectos secundarios,
  ambos comparados contra `input.expectedStatus` (el estado REAL que el compare-and-swap acaba de probar, nunca
  el valor crudo del cliente):
  - `isPendingResolutionNotification(expectedStatus, status)` — el alcance original de Hito 9 (`PENDING ->
    CONFIRMED` / `PENDING -> CANCELLED`), sin cambios de comportamiento.
  - `isConfirmedCancellationNotification(expectedStatus, status)` — nuevo, SOLO `CONFIRMED -> CANCELLED`.
  - Mutuamente excluyentes por construcción (test dedicado "never both fire"); ninguno de los dos dispara para
    `CONFIRMED -> COMPLETED` ni para ningún estado terminal.
  - Tests: `npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/validation/booking-notification.rules.test.ts`.
- **`booking.service.ts#updateBookingStatus`**: tras el compare-and-swap exitoso, un segundo `if` (además del ya
  existente) llama `void notificationService.sendBookingCancelledAfterConfirmedNotification({...})` — mismo
  patrón fire-and-forget que el branch de Hito 9 (`void`, nunca `await`, ids planos, nunca entidades
  pre-cargadas, mismo razonamiento de "no añadir awaits al camino síncrono del `PATCH`").
- **`notification.service.ts#sendBookingCancelledAfterConfirmedNotification`** (nueva función, no una
  variante de la existente): mismo contrato best-effort/single-attempt/never-throws que
  `sendBookingStatusUpdateNotification`. Carga `Tenant`/`Service`/`User` en paralelo, usa
  `contactName ?? user.name` (`resolveBookingContactName`), omite el envío sin error si `User.email` es `null`
  (logueado solo con `tenantId`/`bookingId`, nunca PII), reutiliza `composeCustomerEnvelope` (remitente saneado
  por tenant, M3) y `resendClient.emails.send`. El enlace CTA "buscar otro horario" usa una `utm_campaign`
  DISTINTA (`booking_confirmed_cancelled_recovery`) de la del rechazo de `PENDING` (`booking_rejected_recovery`)
  para que ambos flujos de recuperación queden medibles por separado si algún día se instrumenta.
- **Plantilla nueva** `infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts` —
  `renderBookingCancelledAfterConfirmedEmail({tenantName, serviceName, customerName, startTime, timezone,
  portalUrl})`. Mismo patrón visual que el resto (header oscuro, tabla Servicio/Hora, footer, `escapeHtml`,
  `formatBookingStartTime`, botón CTA nunca rojo). Copy DISTINTO del de `booking-cancelled.template.ts`
  (que sigue sin tocar — lo edita Marketing en paralelo en otra tarea de este mismo hito): nunca dice "no hemos
  podido confirmar tu solicitud" (esa frase es solo para el rechazo de una reserva `PENDING`, ya cubierto), no
  culpa al cliente ni inventa un motivo de la cancelación. **COPY SIN FIRMA DE MARKETING** — pendiente de
  revisión, a diferencia del resto de plantillas de este archivo, cuyo copy es el texto aprobado de
  `docs/hitos/09b_blueprint_marketing.md`.
- Tests de la plantilla en `email-templates.test.ts` (mismo archivo que las demás), incluida una aserción
  explícita de que el HTML/asunto NUNCA contiene la frase de rechazo de `PENDING`.
- Ver `docs/hitos/13d_noshow_notification.md` para la verificación completa contra Postgres real y el
  `git diff --stat`.

## `PLATFORM_API_KEY` cubierta por guardia de arranque + artefactos de despliegue locales (Hito 15, `docs/hitos/15d_security_deploy_artifacts.md`)

Dos partes independientes, ambas bajo el gate 4.3 aprobado por el founder ("apruebo Hito 15" — alcance
explícitamente limitado a esto, cero cambios en `middleware/platform-auth.ts` ni en ningún otro middleware de
seguridad/autenticación existente):

**1. Guardia de arranque de `PLATFORM_API_KEY`** — cierra el hueco que `apps/api/CLAUDE.md` (sección
"Endurecimiento previo al piloto") documentaba explícitamente desde Hito 12 M2: `PLATFORM_API_KEY` NO estaba
cubierta por ninguna guardia y seguía aceptando el valor de ejemplo de `.env.example` incluso en producción.

- `config/security-config.ts#assertProductionPlatformApiKey` / `assessPlatformApiKey` — mismo patrón exacto
  que `assertProductionJwtSecret` / `assessJwtSecret` (mismo umbral `MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH =
  MIN_PRODUCTION_JWT_SECRET_LENGTH = 32`, reutiliza `KNOWN_WEAK_SECRETS`, `PLACEHOLDER_MARKERS` y
  `MIN_DISTINCT_CHARS` en vez de duplicar la lista: ambos son secretos comparados byte-a-byte contra un valor
  fijo, así que la misma política de placeholder/entropía aplica sin cambios). Nunca imprime el valor, solo el
  motivo del rechazo (`MISSING` / `TOO_SHORT` / `KNOWN_EXAMPLE` / `LOW_ENTROPY`).
- `server.ts` la llama en un bucle junto a `assertProductionJwtSecret`, antes de `createApp()`/`listen` — un
  rechazo hace `process.exit(1)` con el motivo, nunca el valor.
- **Lo que NO cambia:** `middleware/platform-auth.ts` sigue comparando `X-Platform-Key` contra
  `PLATFORM_API_KEY` exactamente igual que antes. Esta guardia solo decide si el PROCESO arranca, no cómo se
  valida la cabecera en cada request.
- Tests en `security-config.test.ts` (28 casos en total contando los preexistentes de JWT/trust-proxy/etc.),
  mismo patrón que los de `assertProductionJwtSecret`: acepta valores fuertes, rechaza ausente/corto/ejemplo/
  baja entropía, nunca filtra el secreto en el mensaje de error, y un test lee `.env.example` para confirmar
  que su placeholder real sigue siendo rechazado.
- Verificado en caliente (fuera de Docker, `tsx` directo, `NODE_ENV=production`): valor ausente, `"short"` y
  el placeholder de `.env.example` fallan cerrado con `SecurityConfigError` sin imprimir el valor; un valor
  fuerte generado con el comando documentado arranca sin ese error concreto y responde `200` en `/health`. Ver
  `docs/hitos/15d_security_deploy_artifacts.md` para la salida exacta y la confirmación de que no quedó
  ningún proceso huérfano.

**2. Artefactos de despliegue locales de referencia** — NUNCA desplegados a un proveedor real, NUNCA a un
registro real, solo construidos y probados en el equipo del desarrollador contra el `core-reservas-db` local:

- `apps/api/Dockerfile` — build multi-stage (`node:24-slim`), usuario no-root, build context = raíz del repo
  (monorepo con workspaces). **Bug real encontrado y corregido al probarlo de verdad** (no solo leído): la
  etapa `runtime` no copiaba `packages/` — `node_modules/@core-reservas/types` es un symlink de npm workspace
  a `../../packages/types`, así que sin ese directorio el proceso moría en el primer `require` con
  `Cannot find module '@core-reservas/types'`. Corregido con un único `COPY --from=build /repo/packages
  ./packages` adicional.
- `apps/web/Dockerfile` (nuevo) — mismo patrón multi-stage/monorepo/usuario no-root que el de `apps/api`.
  `API_ORIGIN` (el destino del rewrite `/api/:path*` de `next.config.ts`) se pasa como `--build-arg` porque,
  según el propio hallazgo documentado en la sección "Endurecimiento previo al piloto" de este archivo, el
  rewrite queda fijado en `next build`, no se relee en `next start`. **Segundo bug real encontrado y
  corregido al probarlo**: el `CMD` inicial (`npm start -w apps/web`) fallaba porque `npm -w` necesita el
  `package.json` raíz del workspace, que esta imagen deliberadamente no copia — corregido invocando el
  binario `next` directamente (`node_modules/.bin/next start apps/web`), que no depende de la resolución de
  workspaces de npm.
- `deploy/Caddyfile` (nuevo) — artefacto de referencia de la topología Opción A ya aceptada conceptualmente
  por el founder (`docs/hitos/14a_deployment_topology_cto.md`): un único `reverse_proxy` hacia `apps/web`
  (127.0.0.1:3000); `apps/api` NO se expone directamente por Caddy a propósito — se alcanza solo vía el
  rewrite interno de `apps/web`. Comentario extenso explicando por qué `TRUST_PROXY=1` es correcto SOLO bajo
  esa topología y qué asume (el puerto 4000 de `apps/api` nunca alcanzable salvo por esa cadena).
- `apps/api/scripts/migrate-deploy.sh` (nuevo) — el único camino sancionado para aplicar migraciones en
  producción: siempre `prisma migrate deploy` (nunca `migrate dev`), exige `DATABASE_URL` explícito (sin
  default; con pooler, p. ej. Supabase, también `DIRECT_URL`, que si falta toma el valor de `DATABASE_URL`), enmascara las credenciales en su propio log, y no intenta resolver una migración fallida por sí
  solo (eso queda para una decisión humana bajo el gate 4.1 de la constitución raíz). El script en sí NO
  pide aprobación — la aprobación es un paso de proceso humano, no algo que un script pueda hacer cumplir.
- Ver `docs/hitos/15d_security_deploy_artifacts.md` para la evidencia completa: comandos `docker build`/
  `docker run` exactos, salida de los smoke tests (API respondiendo con datos reales de `core-reservas-db`,
  frontend sirviendo `/login`, el rewrite de `apps/web` alcanzando `apps/api`), y la sección explícita de
  pendientes (nunca probado contra un proveedor cloud real ni un proxy de borde real).

## `Tenant.coverImageUrl` / `Tenant.currencyCode` (Hito 17, gate 4.1 aprobado, `docs/hitos/17a_tenant_schema_migration.md`)

Migración aditiva `add_tenant_cover_and_currency` — SOLO 2 `ADD COLUMN`, sin borrar ni alterar nada
existente, sin backfill destructivo (el `DEFAULT` de Postgres rellena las filas actuales al vuelo).
Cero dependencias nuevas, cero endpoints nuevos.

- `Tenant.coverImageUrl String?` — mismo patrón EXACTO que `logoUrl` ya existente: URL externa
  opcional, sin validar el host, `nullable()` en Zod. Filas existentes: `NULL`.
- `Tenant.currencyCode String @default("EUR")` — `NOT NULL` con default, así que las filas
  existentes quedan con un valor real (`'EUR'`), nunca `NULL`. Formato validado (ISO 4217, 3 letras
  mayúsculas) por `validation/tenant.rules.ts#isValidCurrencyCode` — mismo patrón ligero que
  `isValidHexColor` (chequeo de forma, no una lista real de monedas). **Decisión de default: `EUR`**,
  razonada en `docs/hitos/17a_tenant_schema_migration.md` (mercado objetivo España/LatAm según
  `docs/hitos/15a_analisis_competitivo.md`, founder radicado en España).
- **`PATCH /api/tenants/:id/branding` extendido** (mismo endpoint del Hito 7, Tanda 3, Fase 6 —
  NINGÚN endpoint nuevo): `updateTenantBrandingSchema` (`.strict()`, `.partial()`) gana
  `coverImageUrl`/`currencyCode`, ambos opcionales. `tenant.service.ts#updateTenantBranding`
  re-valida `currencyCode` (defensa en profundidad, mismo patrón que `primaryColor`/`secondaryColor`).
  `createTenantSchema`/`updateTenantSchema` (rutas de plataforma, `platformAuth`) NO se tocaron —
  fuera del alcance aprobado; un `POST /api/tenants` nuevo simplemente recibe el `DEFAULT` de Postgres.
- **`GET /api/tenants/:id`** (y cualquier otro `GET` que devuelva un `Tenant`) expone los 2 campos
  nuevos SIN ningún cambio de código: el controller devuelve la fila Prisma cruda (mismo patrón que
  `contactName` en `Booking`, Hito 9 fix `09g`), así que el cliente Prisma regenerado ya los incluye.
  Verificado con un `GET` real tras el `PATCH` de prueba (ver doc de cierre).

## `GET /api/analytics/finance` — panel "Finanzas" (Hito 17b, `docs/hitos/16d_finanzas_analytics_spec.md`, `docs/hitos/17c_finanzas_panel.md`)

Endpoint nuevo, **AUTENTICADO** (mismo `authenticate` + `authorize('TENANT_ADMIN', 'TENANT_STAFF')`
que el resto de `/api/*` detrás de sesión de `Operator` — NO dispara el gate de "exponer nuevos
endpoints públicos" de la constitución raíz, porque no es público). Sirve las 4 métricas agregadas
de `16d` del `Tenant` del `Operator` autenticado, EN UN SOLO endpoint (no 4): comparten la misma
fuente de datos (todo `Booking` del tenant) y el mismo auth/RBAC; separarlas habría significado 4
round trips desde `/finanzas` en cada carga, o 4 rutas duplicando el mismo fetch de repositorio.
Cero dependencias nuevas, cero migración (usa `Tenant.currencyCode` del Hito 17a), cero cambio a
`tenant.routes.ts`/`booking.routes.ts` ni a sus controllers/services existentes (solo LEE, vía
`tenantRepository`/reutilización read-only, nunca los modifica).

- **Capas nuevas, mismo Clean Architecture del resto del repo:**
  `repositories/finance-analytics.repository.ts` (el único módulo autorizado a tocar
  `@prisma/client` para esto: `findBookingRecords`/`findCustomerRecords`/`findActiveServices`,
  TODO el `Booking`/`User`/`Service` activo del tenant en 3 queries, sin filtro de fecha —
  mismo precedente de "sin paginación en ningún sitio del monorepo" que `booking.repository.ts#findMany`)
  → `validation/finance-analytics.rules.ts` (capa PURA, cero Prisma/HTTP, mismo patrón "regla pura +
  test" que `booking.rules.ts`/`business-hours.rules.ts`: recibe los arrays ya cargados + un `now:
  Date` inyectado, y calcula las 4 métricas con matemática JS plana) → `services/finance-analytics.service.ts`
  (orquesta repo+reglas, valida `?recurrenceWindowDays=`, añade `currencyCode` del `Tenant`) →
  `controllers/finance-analytics.controller.ts` (`tenantId` SIEMPRE de `req.auth`, nunca de query/body)
  → `routes/finance-analytics.routes.ts` (montada en `app.ts`).
- **Las 4 métricas de `16d`, fórmulas EXACTAS:**
  1. Proyección de ingresos: `Booking CONFIRMED` con `startTime` en `[hoy, hoy+7d)` y `[hoy,
     hoy+30d)` (`REVENUE_PROJECTION_NEAR_DAYS`/`MID_DAYS`, constantes nombradas, 7/30), más el
     "ingreso realizado" complementario (`COMPLETED`, `[hoy-30d, hoy)`, `REALIZED_REVENUE_TRAILING_DAYS`).
  2. Matriz de servicio: por cada `Service` ACTIVO, `completedCount`/`incomeGenerated` (`COMPLETED`
     en una ventana de `SERVICE_MATRIX_WINDOW_DAYS` = 90 por defecto) y un tier `alto`/`bajo` contra
     la MEDIANA de los propios servicios activos del tenant (nunca un umbral absoluto ni datos de
     otro tenant) — con menos de 2 servicios activos, todo tier es `sin_datos` (nada que comparar).
     El campo se llama `incomeGenerated`, JAMÁS "rentabilidad"/"margin": el esquema no tiene ningún
     campo de coste.
  3. Recurrencia: `User` con `COMPLETED` en >= 2 fechas de calendario DISTINTAS dentro de la ventana
     (`DEFAULT_RECURRENCE_WINDOW_DAYS = 90`, override real vía `?recurrenceWindowDays=1..365`,
     validado en el servicio) es "recurrente"; "cliente nuevo" = su PRIMER `COMPLETED` de TODA su
     historia cae dentro de la ventana. `status: "insufficient_data"` (nunca un `0%`) si nadie tiene
     ningún `COMPLETED` en la ventana.
  4. Churn: (a) por cliente (desde Hito 20c se omite a quien tiene una reserva futura `PENDING`/`CONFIRMED`, igual que el CRM), días desde su último `COMPLETED` (o desde `User.createdAt` si nunca
     tuvo uno), umbrales `2x`/`3x` la ventana de recurrencia (`CHURN_YELLOW_WINDOW_MULTIPLIER`/`RED_`,
     nunca un número independiente) — lista capada a `CUSTOMER_CHURN_ALERTS_MAX_RESULTS = 50`, con
     `yellowCount`/`redCount` siempre exactos aunque la lista se recorte; (b) por negocio, variación
     de `Booking COMPLETED` semana-vs-semana (umbral `-25%`) y mes-vs-mes (umbral `-40%`, más estricto
     — el ruido semanal es mayor en un negocio pequeño), `status: "insufficient_data"` (nunca un `%`)
     si el periodo ANTERIOR tiene menos de `TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED = 5` `COMPLETED`
     (cierra la trampa "0->1 se lee +∞%" que `16d` exige evitar explícitamente).
- **Fecha:** todas las ventanas usan aritmética UTC simple (`Date` + `MS_PER_DAY`), NO el reloj local
  del tenant como `business-hours.rules.ts`/`zoned-time.ts` — declarado como aproximación aceptada
  (una analítica de "ventana de N días" no tiene el mismo riesgo que "¿está dentro del horario de
  apertura HOY?", donde un error de zona horaria rechazaría una reserva válida), NO una desviación
  silenciosa. Ver `docs/hitos/17c_finanzas_panel.md` para la lista completa de límites declarados.
- **`price`** se convierte de `Decimal` a `number` UNA VEZ, en el repositorio (mismo patrón que
  `apps/web/lib/booking-lookups.ts#Number(service.price)`) — es un agregado de visualización, no un
  libro contable; el precio usado es el ACTUAL del `Service`, no un snapshot histórico del momento
  de la reserva (mismo tipo de aproximación que `16d` §1 ya declara para la ausencia de moneda).
- **Tests:** `validation/finance-analytics.rules.test.ts` (24 casos `node:test`, sin Postgres — un
  `Tenant` nuevo sin reservas, reservas fuera de la ventana de recurrencia, un `Service` sin ningún
  `COMPLETED`, umbrales de churn exactos, el caso "insuficientes reservas en el periodo anterior").
  Verificación real contra Postgres con 2 tenants de prueba (uno EUR, uno USD) y comparación manual
  campo a campo con consultas Prisma directas — ver `docs/hitos/17c_finanzas_panel.md` para la salida
  exacta.

## `GET /api/public/tenants/:slug` gana `coverImageUrl` (Hito 18, `hito18-expose-cover-image`, cierra el BLOQUEO declarado en `docs/hitos/18c_portal_splitscreen.md` §5)

Extensión de una línea de tipo + una línea de mapeo en `controllers/public-tenant.controller.ts#PublicTenantDto`/
`getPublicTenant` — mismo endpoint público ya existente desde Hito 8 Fase 1, **sin endpoint nuevo, sin
migración, sin dependencia, sin tocar auth/RBAC/honeypot**. `Tenant.coverImageUrl` existe desde Hito 17a
(`add_tenant_cover_and_currency`) y ya era editable por el `Operator` autenticado vía
`PATCH /api/tenants/:id/branding`, pero el DTO anónimo de este endpoint nunca lo exponía — así que
ningún negocio real podía mostrar su foto de portada en el portal público, aunque
`apps/web/components/public/portal-cover-panel.tsx` (Hito 18c, split-screen de escritorio ancho) ya
estaba construido para consumirla.

- **Mismo patrón EXACTO que `logoUrl`, ya público**: `coverImageUrl: string | null` mapeado
  directamente desde `tenant.coverImageUrl`, sin validar el host (la migración original de Hito 17a
  tampoco lo hizo — validar un host de imagen externo es una decisión de un hito futuro, no algo que
  este cambio deba implicar solo por exponer la columna en el wire).
- **`apps/web/types/public.ts#PublicTenantDto.coverImageUrl`** pasó de opcional (`?:`, marcado como
  "tipo, no dato todavía") a obligatorio (`string | null`, nunca `undefined`) — coincide byte a byte con
  lo que el backend devuelve ahora: el campo SIEMPRE está presente, `null` explícito cuando el tenant no
  tiene foto, nunca omitido.
- **Verificado contra Postgres real** (tenant de prueba `h18-cover-verify`): `GET
  /api/public/tenants/h18-cover-verify` devuelve `coverImageUrl` como cadena real tras fijarlo con
  `PATCH /api/tenants/:id/branding`, y como `null` explícito antes de fijarlo — nunca ausente del JSON
  en ningún caso. `tsc`/`eslint`/`build:server` limpios; los 335 `node:test` del monorepo (api + web)
  siguen en verde.
- **Verificado en navegador real** (Chromium/Playwright, ≥1440px, portal público real contra esta misma
  base de datos): con `coverImageUrl` fijado a una foto real cargable, `PortalCoverPanel` renderiza la
  foto a pantalla completa con el velo de marca — el camino que Hito 18c solo había podido verificar por
  inyección SSR (el DTO real aún no lo enviaba) ahora es alcanzable end-to-end en producción. Con
  `coverImageUrl` en `null`, el fallback tipográfico se sigue renderizando exactamente igual que antes de
  este cambio — sin regresión.
- **No tocado**: `public-tenant.controller.ts`'s middleware chain (`resolve-public-tenant.ts`), rate
  limiting, ningún otro DTO público (`Resource`/`Service`/`Booking`), ni ningún archivo de
  `apps/web/components/public/**`/`apps/web/app/(public)/**` — `PortalCoverPanel` ya estaba listo desde
  Hito 18c y no necesitó ningún cambio.

## Finanzas, fase 1 (Hito 20c, `docs/hitos/20b_finanzas_mercado_propuesta.md`, `docs/hitos/20c_finanzas_fase1.md`)

Sin migración ni dependencias. `validation/finance-insights.rules.ts` (puro, con tests) calcula ocupación,
mapa de demanda, series de ingresos, previsión del mes con pickup, ritmo frente al objetivo y el CSV, todo por
el **calendario local** del tenant (reutiliza `getLocalParts`/`readWindow`, ahora exportados de
`business-hours.rules.ts`). `GET /api/analytics/finance` gana `insights`.

- `PUT /api/analytics/finance/goal` (`TENANT_ADMIN`, `setMonthlyRevenueGoalSchema` `.strict()`): guarda o borra
  (`null`) `configJson.monthlyRevenueGoal` con spread del `configJson` actual (mismo patrón que `mood`).
- `GET /api/analytics/finance/export?from=YYYY-MM-DD&to=YYYY-MM-DD` (ambos roles): CSV `;`, coma decimal, BOM,
  `Cache-Control: no-store`, máx. 366 días, **sin datos de clientes**, celdas `= + - @` neutralizadas.
- `FinanceBookingRecord` gana `resourceId`/`endTime`/`createdAt`.
- **`Booking.priceAtBooking Decimal?`** (F8, migración aditiva `add_booking_price_at_booking`, gate 4.1 aprobado por
  el founder el 2026-10-01): `createBooking` guarda `service.price` al crear; nunca se actualiza. Lectura:
  `finance-analytics.rules.ts#resolveBookingPrice` (`priceAtBooking ?? precio actual`; `NULL` en reservas anteriores).
## Landing por negocio (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md`, gate 4.4 aprobado)

- `configJson.landing` validado por `schemas/landing.schema.ts` (reglas puras en `validation/landing.rules.ts`, límites en
  `LANDING_LIMITS`, mantener en sincronía a mano con `apps/web/lib/landing-draft.ts#LANDING_DRAFT_LIMITS`).
- `tenant.service.ts#getLanding/updateLanding`; `mergeIntoConfigJson(configJson, key, value)` sustituye al antiguo
  `mergeMoodIntoConfigJson` y conserva el resto de claves. Carrera conocida (igual que con `mood`): dos escrituras
  simultáneas a claves distintas de `configJson` pueden pisarse; aceptable con un solo admin editando.
- Rutas: `GET`/`PATCH /api/tenants/:id/landing` (`authenticate` + `authorize("TENANT_ADMIN")`, `:id` = tenant propio).
- DTO público: `mood` (validado, por defecto `contemporaneo`) y `landing` (`null` salvo publicada y válida). Nunca
  `configJson` entero ni `whatsappNumber`.
- Tests: `validation/landing.rules.test.ts`, `schemas/landing.schema.test.ts`.

## `/api/crm/*` — CRM, Fase 1 (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`)

Autenticado, sin dependencias. No dispara la gate 4.4 (no es público). Migración aditiva
`20261001230000_crm_notes_tags` (gate 4.1 aprobada). Los `DELETE` responden `200 { id }` (no `204`), porque el
cliente web siempre parsea JSON.

- Escritura: `POST /api/crm/users/:id/notes` (ambos), `DELETE /api/crm/notes/:noteId` (autor o admin, `403` si no),
  `GET /api/crm/tags` (ambos), `POST/PATCH/DELETE /api/crm/tags[/:tagId]` (admin), `PUT/DELETE
  /api/crm/users/:id/tags/:tagId` (ambos, idempotentes), `GET /api/crm/users/export.csv` (admin; declarada antes de
  `:id`). Cuerpos `.strict()` en `schemas/crm.schema.ts`; reglas en `validation/crm-records.rules.ts` (nota 1-2000,
  etiqueta 1-40, máx. 50 por tenant, CSV con neutralización de fórmulas). `?tagId=` filtra listado y CSV.

- `GET /api/crm/users?search&segment&sort&order&page&pageSize` → `{ currencyCode, items, total, page, pageSize,
  segmentCounts }`. `sort` ∈ `name|lastVisitAt|visitCount|totalSpent|createdAt` (por defecto `name asc`; el resto
  `desc`), `pageSize` 1-100 (25), `search` ≤100 caracteres: nombre/email sin mayúsculas ni tildes, teléfono por
  dígitos. Valores fuera de rango → `400 VALIDATION_ERROR`.
- `GET /api/crm/users/:id` → `{ currencyCode, user, segment, stats, bookings }` (historial, más reciente primero).
  `404` uniforme si el `User` no existe o es de otro tenant.
- Reglas puras en `validation/crm.rules.ts` (`computeCustomerStats`, `computeVipUserIds`, `classifyCustomer`,
  `queryCrmRows`). Segmentos: `lost` (≥270 días sin visita), `at_risk` (≥180), `vip` (top 10 % de gasto en 12
  meses entre quienes tienen ≥2 visitas; vacío con menos de 10 elegibles), `recurring` (≥2 fechas en 90 días),
  `new` (primera visita en 90 días), `occasional`, `no_visits`. Una reserva futura anula `lost`/`at_risk`.
  Umbrales importados de `finance-analytics.rules.ts`, nunca duplicados.
- Tests: `npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/validation/crm.rules.test.ts`.

## CRM, Fase 2A (Hito 20f, `docs/hitos/20e_crm_fase2_propuesta.md`)

Migración aditiva `20261002010000_crm_fase2a` (gate 4.1 aprobada por Juan el 2026-10-02). Sin dependencias. Detalle
funcional en `docs/architecture.md`, sección "CRM integrado, Fase 2A".

- `NO_SHOW`: `booking.rules.ts` (`CONFIRMED -> NO_SHOW`, terminal) + `canMarkNoShow`; `booking.service.ts` responde
  `400 VALIDATION_ERROR` antes de la hora de inicio. No dispara emails (`booking-notification.rules.ts` sin cambios).
- `UserCommunication`: `repositories/communication.repository.ts`, escrito por `notification.service.ts#logCommunication`
  (nunca lanza). Leído por `crm.repository.ts#findCommunications` (últimas 50).
- Consentimiento: `marketingConsent?: boolean` en `createPublicBookingSchema`; `public-booking.rules.ts#shouldRecordMarketingConsent`
  decide; se escribe después de `createBooking` y un fallo solo se loguea. `DELETE /api/crm/users/:id/marketing-consent`
  (ambos roles) lo retira con origen `DASHBOARD`.
- Supresión: `POST /api/crm/users/:id/anonymize` (`TENANT_ADMIN`, `anonymizeUserSchema` `.strict()`, valor exacto
  `ELIMINAR` comprobado en el servicio) → `crm.repository.ts#anonymizeCustomer` (transacción). Tras ella, notas,
  etiquetas, segunda supresión y `PATCH /api/users/:id` dan `409`. El CRM devuelve `phoneNumber: ""` para estos clientes.
- El precio de las reservas del CRM usa ahora `priceAtBooking ?? service.price`, igual que Finanzas.
- Tests: `booking.rules.test.ts`, `public-booking-consent.rules.test.ts` y casos nuevos en `crm.rules.test.ts`,
  `crm-records.rules.test.ts` y `finance-analytics.rules.test.ts`.

## `GET /api/resources/insights` y `GET /api/resources/:id/insights` (Hito 21b, `docs/hitos/21b_ficha_recursos.md`)

Autenticados (`authenticate` + ambos roles), no públicos (no gate 4.4). Sin migración ni dependencias. `/insights` se
registra antes de `/:id` en `resource.routes.ts`. Reglas puras en `validation/resource-insights.rules.ts` (tests en el
mismo directorio); la ocupación reutiliza `computeOccupancy` restringido a un recurso, así que coincide con Finanzas.
`previousLocalDays` se exporta ahora desde `finance-insights.rules.ts`. Un recurso de otro tenant da `404` vía
`resourceService.getResourceById`.

## Disponibilidad por recurso (Hito 21c, `docs/hitos/21c_recursos_fase2.md`)

- Reglas puras: `validation/resource-availability.rules.ts` (`resourceOffersService`, `effectiveWeeklyHours`,
  `checkWithinResourceHours`, `findOverlappingTimeOff`, `validateTimeOff`, `timeOffMinutesWithin`, `isValidWorkingHours`).
- Datos: `repositories/resource-availability.repository.ts` (`ResourceService`, `ResourceTimeOff`) y
  `bookingRepository.findOverlappingTimeOff` (dentro de la transacción de reserva).
- `createBooking`: servicio no ofrecido → `ServiceNotOfferedError` (409 `SERVICE_NOT_OFFERED`); fuera de
  `workingHours` o en ausencia → `ResourceUnavailableError` (409 `RESOURCE_UNAVAILABLE`). Aplica a panel y portal.
- Endpoints autenticados: `PATCH /api/resources/:id` (`kind`, `workingHours`, `serviceIds`),
  `GET|POST /api/resources/:id/time-off`, `DELETE /api/resources/:id/time-off/:timeOffId`,
  `PATCH /api/operators/:id` (`displayName`, `resourceId`), `GET /api/operators/:id/activity`.
- `resource-insights.rules.ts`: `computeResourceKpis`, `computeResourceFreeSlots` y `computeResourceSummaries` reciben
  el `ResourceSchedule` (horario propio + ausencias). Sin ausencias ni horario propio, las cifras son las de Finanzas.

## Datos legales del negocio (Hito 22a)

`Tenant.configJson.legal` (`schemas/legal.schema.ts`: `tenantLegalSchema`, `readLegalInfo`), sin migración. `GET`/`PATCH
/api/tenants/:id/legal` (autenticadas, `TENANT_ADMIN`, mismo patrón que `/landing`); `tenantService.getLegal/updateLegal`
fusionan con `mergeIntoConfigJson` sin tocar `mood`/`landing`. El DTO público (`GET /api/public/tenants/:slug`) gana
`legal` para el aviso de privacidad del portal. Sin endpoints públicos nuevos.

## Enlace para ver y cancelar la reserva (Hito 22a, gates 4.3 + 4.4 aprobados el 2026-10-02)

- Token: `utils/booking-link-token.ts` (`<bookingId>.<expSeg>.<HMAC-SHA256 base64url de "v1.<id>.<exp>">`,
  `timingSafeEqual`). Sin estado: no hay tabla ni migración. Caduca 7 días después del inicio de la reserva.
  `utils/booking-link-url.ts` construye el token y la URL absoluta (`PORTAL_BASE_URL`). Nunca se loguea.
- Secreto: `BOOKING_LINK_SECRET`. En producción el arranque falla si falta o es débil (misma política que
  `JWT_SECRET`, `assertProductionBookingLinkSecret` en `server.ts`). En desarrollo, valor local fijo. Cambiarlo
  invalida todos los enlaces enviados.
- Endpoints públicos: `GET /api/public/bookings/:token` y `POST /api/public/bookings/:token/cancel`
  (`routes/public-booking-link.routes.ts`), con limitador propio `middleware/public-booking-link-rate-limit.ts`
  (30/10 min, 200/24 h). Token inválido, caducado, reserva inexistente o tenant inactivo: mismo `404`.
- Servicio: `services/public-booking-manage.service.ts`. DTO compartido `ManagedBookingDto` (`@core-reservas/types`),
  sin teléfono, email ni nombre del cliente. Cancelación con compare-and-swap (`bookingRepository.updateStatus`); NO usa
  `bookingService.updateBookingStatus`, que mandaría al cliente el email de "solicitud rechazada".
- Regla: `validation/customer-cancel.rules.ts` (`PENDING`/`CONFIRMED`, hasta 24 h antes) →
  `409 CANCEL_NOT_ALLOWED` (`CustomerCancelNotAllowedError`).
- Emails: el de confirmación lleva el enlace (`manageUrl`). Al cancelar, `sendBookingCancelledByCustomerNotification`
  avisa a los admins activos (plantilla `booking-cancelled-by-customer.template.ts`, marca de plataforma) y
  `sendCustomerCancellationReceipt` manda al cliente su justificante (`customer-cancellation-receipt.template.ts`, marca
  blanca), registrado como `BOOKING_CANCELLED_BY_CUSTOMER` (migración aditiva `20261002160000_customer_cancel_email`,
  aprobada el 2026-10-02; pendiente en Supabase hasta el próximo `migrate deploy`).
- `POST /api/public/tenants/:slug/bookings` devuelve `{status, manageToken}`; el honeypot devuelve un token firmado de
  un UUID aleatorio, así la respuesta falsa sigue siendo indistinguible.

## Disponibilidad real del portal (Hito 22a, B6; gate 4.4 aprobado el 2026-10-02)

- `GET /api/public/tenants/:slug/availability?resourceId=&date=YYYY-MM-DD` (`routes/public-availability.routes.ts`):
  limitador `middleware/public-availability-rate-limit.ts` (120/10 min, 1000/24 h) → `resolvePublicTenant` → query
  estricta (`schemas/public-availability.schema.ts`).
- `services/public-availability.service.ts`: fecha real y dentro de hoy..hoy+`PUBLIC_BOOKING_MAX_ADVANCE_DAYS` en la zona
  del negocio (si no, 400); recurso activo del tenant (si no, 404). Lee reservas activas y ausencias con
  `bookingRepository.findOverlapping`/`findOverlappingTimeOff` en una ventana UTC ampliada ±15 h (cubre el día local en
  cualquier zona sin aritmética de zonas) y las fusiona (`validation/public-availability.rules.ts#mergeBusyIntervals`).
- `middleware/ip-rate-limit.ts#createIpRateLimit` es el limitador genérico por IP que usan este endpoint y el del enlace
  de la reserva.

## Moods y fondos (Hito 21f, `docs/hitos/21f_fondos_y_moods.md`)

- `MOOD_VALUES` = `contemporaneo`, `editorial` (Artesanal retirado). `resolveMoodFromConfigJson` lee un `"artesanal"`
  guardado como el Mood por defecto; `PATCH /branding` lo rechaza con `400`.
- `PATCH /api/tenants/:id/branding` acepta `dashboardBackground` y `siteBackground` (hex o `null`), guardados en
  `configJson.theme`; `tenant.service.ts#updateTenantBranding` fusiona `mood` y `theme` en la misma copia de
  `configJson`. `resolveThemeFromConfigJson` (con tests) los lee; `GET /api/public/tenants/:slug` expone solo
  `siteBackground`. Mantener en sincronía con `apps/web/lib/tenant-theme.ts#parseTenantTheme`.

## Ficha de servicio y productos (Hito 23a, `docs/hitos/23a_servicios_productos_propuesta.md`)

Migración aditiva `20261003140000_products` (gate 4.1 aprobada por Juan el 2026-10-03; pendiente en Supabase hasta el
próximo `migrate deploy`): tablas `Product` y `ProductSale` con RLS, y `Service.description`/`imageUrl` opcionales.
Sin dependencias ni endpoints públicos.

- `GET /api/services/:id/insights` (ambos roles): reglas puras en `validation/service-insights.rules.ts`.
- `/api/products`: `POST`/`PATCH`/`DELETE` (soft) solo admin; `GET`, `GET /insights`, `GET /:id`, `GET /:id/insights` ambos
  roles. `POST /api/products/:id/sales` (ambos roles, `.strict()`, el precio unitario lo pone el servidor con el precio actual
  del producto); `POST /api/product-sales/:saleId/void` (admin, compare-and-swap, una venta anulada da `409`). Las ventas
  nunca se borran.
- Venta: producto activo (si no `409`), cantidad entera 1-999, `soldAt` no futuro (5 min de tolerancia), cliente y reserva
  opcionales del mismo tenant (`404`); la reserva fija el cliente; cliente anonimizado → `409`.
- Reglas puras en `validation/product-insights.rules.ts` (las anuladas nunca cuentan). Finanzas gana `products` (KPIs 28
  días, ingresos de reservas en las mismas ventanas, ranking 90 días, tendencia) y el CSV gana columnas `Tipo` y
  `Cantidad` con las ventas de productos. La previsión del mes sigue siendo solo de reservas.

## Cierres del negocio (Hito 25a, F7 de la Fase 2 de la web)

Sin migración, dependencias ni endpoints públicos. Detalle en `docs/hitos/25a_cierres_negocio.md`.

- `Tenant.configJson.closures`: lista de `{ startsOn, endsOn, label }` (`YYYY-MM-DD` del calendario del negocio, ambos
  incluidos). `schemas/closures.schema.ts` (`tenantClosuresSchema` `.strict()`, máx. 24, motivo ≤ 60, ≤ 120 días por
  cierre, se guarda ordenada; `readClosures` devuelve `[]` si lo guardado es inválido). Reglas puras en
  `validation/closure.rules.ts` (`CLOSURE_LIMITS`, `isClosedAt`, `upcomingClosures`, `localDateIn`), con tests.
- `GET`/`PATCH /api/tenants/:id/closures` (autenticadas, `TENANT_ADMIN`, cuerpo `{ closures }` completo).
- `POST /api/public/tenants/:slug/bookings` rechaza un día cerrado con el mismo `400 OUTSIDE_BUSINESS_HOURS` del horario
  (log con `reason=CLOSURE`, sin PII), justo después del chequeo de horario. `POST /api/bookings` (panel) NO lo
  bloquea: el diálogo del panel avisa antes de crear.
- DTO público: `closures` solo con los cierres en curso o futuros.

## Subida de imágenes (Hito 25c, gate 4.3 aprobado por Juan el 2026-10-03)

`POST /api/uploads/images` (admin, autenticado, no público). Detalle en `docs/hitos/25c_subida_imagenes.md`.
- Cadena: `authenticate` → `authorize("TENANT_ADMIN")` → `middleware/upload-rate-limit.ts` (por `tenantId`, 30/10 min y
  200/24 h) → `middleware/raw-image-body.ts` (`express.raw`, 5 MB, solo los 3 tipos; errores → 413/400) →
  `controllers/upload.controller.ts` → `services/image-upload.service.ts`.
- Tipo por bytes (`validation/image-upload.rules.ts`), ruta `{tenantId}/{uuid}.{ext}`, cliente REST en
  `infrastructure/storage/supabase-storage-client.ts` (único módulo que habla con Storage; la clave solo va en cabeceras).
- `config/storage-config.ts#parseStorageConfig`: sin `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` → `503
  UPLOADS_NOT_CONFIGURED`; a medias o URL no https en producción → no arranca. Bucket `SUPABASE_STORAGE_BUCKET` (`landing`).
- Errores nuevos: `UploadsNotConfiguredError` 503, `InvalidImageError` 400, `ImageTooLargeError` 413,
  `StorageUnavailableError` 502.

## Blindaje de sesión y escrituras (Hito 26a, gates 4.1 + 4.3 aprobados por Juan el 2026-10-04)

- `authenticate` ya no se fía solo de la firma: tras verificar el JWT llama a `authService.resolveSession`, que lee
  el `Operator` por clave primaria y rechaza (401) si no existe, está inactivo, su tenant está inactivo, cambió de
  tenant o el token se emitió antes de `Operator.sessionsValidFrom`. El `role` de `req.auth` sale de la base de datos.
  Un fallo de la base de datos pasa como 500, no como 401.
- `Operator.sessionsValidFrom` (migración aditiva `20261004120000_operator_sessions_valid_from`): se fija al segundo
  actual cuando cambia la contraseña (por el propio operador o por un admin). `validation/session.rules.ts` compara
  con `iat` (segundos), así el token nuevo emitido en ese mismo segundo sigue valiendo.
- `POST /api/auth/password` (autenticado, cualquier rol): `{ currentPassword, newPassword }`, contraseña actual
  incorrecta → 400; cierra las demás sesiones y devuelve cookie nueva. Límite `middleware/password-change-rate-limit.ts`
  (5 fallos / 15 min por operador; los éxitos devuelven su hueco). En la web: Ajustes > Mi cuenta.
- `middleware/security-headers.ts`: CSP `default-src 'none'; frame-ancestors 'none'`, nosniff, `X-Frame-Options`,
  `Referrer-Policy`, CORP y HSTS solo con `NODE_ENV=production`; sin `helmet` (sin dependencia nueva). La web pone
  las suyas en `apps/web/next.config.ts#headers`.
- Todas las escrituras por id de los repositorios (`Resource`, `Service`, `User`, `Operator`, `Tag`, `UserNote`,
  `UserTag`, ausencias y `Booking.updateStatus`) llevan `tenantId` en el `WHERE`. Los servicios siguen comprobando el
  tenant antes; esto es la red de seguridad. Firma: `update(tenantId, id, data)`.

## Alta de negocio guiada (Hito 26b, sin gates: sin migración, sin dependencias, endpoint autenticado)

- `npm run tenant:create --workspace=apps/api` (`scripts/create-tenant.ts`): crea `Tenant` + primer `TENANT_ADMIN` en una
  transacción a partir de variables de entorno (`TENANT_NAME`, `TENANT_SLUG`, `TENANT_WHATSAPP`, `ADMIN_EMAIL`,
  `ADMIN_PASSWORD`, opcionales `TENANT_TIMEZONE`/`TENANT_CURRENCY`). Arranca con color neutro `#3f3f46`, L-V 09:00–18:00
  y Mood Contemporáneo. Solo imprime ids y slug. Sustituye a `POST /api/tenants` + `seed:operator` para pilotos.
- `PATCH /api/tenants/:id/profile` (`authenticate` + `authorize("TENANT_ADMIN")`, tenant propio): `{ name, businessHours }`
  (`schemas/tenant-profile.schema.ts`, cada día cierra después de abrir). Marca `configJson.onboarding.profileReviewed`.
  `whatsappNumber` (número del futuro bot) sigue sin poder editarse desde el panel.
- En la web: Ajustes > Datos del negocio (`#negocio`) y la tarjeta «Primeros pasos» en el inicio para admins
  (`apps/web/lib/getting-started.ts`, 7 pasos calculados de datos existentes; se oculta al completarlos).

## Recordatorio del día antes (Hito 26c, gate 4.1 aprobado por Juan el 2026-10-04)

- Migración aditiva `20261004140000_booking_reminder`: `Booking.reminderSentAt` y `CommunicationKind.BOOKING_REMINDER`.
- `services/booking-reminder.service.ts`: tarea dentro del proceso (`server.ts`, cada 10 min, `unref`, sin solapes;
  `BOOKING_REMINDERS_ENABLED=false` la apaga). Busca reservas `CONFIRMED` sin recordatorio que empiezan entre 24,5 h y
  30 h después (`validation/booking-reminder.rules.ts`), reservadas con 48 h o más de antelación; así el email llega
  antes de que se cierre la cancelación desde el enlace (24 h). Reclama cada reserva con `claimReminder` (CAS sobre
  `reminderSentAt IS NULL`) antes de enviar: dos procesos nunca envían el mismo. Un fallo de envío no se reintenta.
- Email: `infrastructure/email/templates/booking-reminder.template.ts` (marca blanca, enlace para cancelar con la fecha
  límite). Queda en el CRM como `BOOKING_REMINDER` (`SENT`, `FAILED` o `SKIPPED_NO_EMAIL`).

## Cambiar la hora de una reserva (Hito 26d, gate 4.4 aprobado por Juan el 2026-10-04)

Sin migración ni dependencias. Detalle funcional en `docs/architecture.md`.

- Reglas puras: `validation/booking-reschedule.rules.ts` (`checkReschedule`: solo `PENDING`/`CONFIRMED`, hora distinta y no
  pasada con 5 min de tolerancia; `rescheduledEndTime` mantiene la duración; `rescheduledStatus`: el cliente devuelve la
  reserva a `PENDING`, el panel mantiene el estado).
- `booking.service.ts#moveBooking` (exportada, la usan panel y enlace): mismas comprobaciones que `createBooking` salvo el
  usuario; `findOverlapping` acepta `excludeBookingId`; escribe con `bookingRepository.reschedule` (CAS sobre `status` y
  `startTime`, limpia `reminderSentAt`). `409` si otro cambio llegó antes.
- Panel: `PATCH /api/bookings/:id/time` (`rescheduleBookingSchema` `.strict()`: `startTime`, `expectedStartTime`). Hora de
  inicio cambiada entretanto → `409`; inactiva o misma hora → `409`; hora pasada → `400`. Sin horario del negocio ni
  cierres (igual que crear desde el panel). Una `CONFIRMED` dispara `sendBookingRescheduledNotification` (marca blanca, sin
  registro en el CRM: no hay `CommunicationKind` y añadirlo sería migración).
- Enlace: `POST /api/public/bookings/:token/reschedule` (`schemas/public-booking-link.schema.ts`, `.strict()`, solo
  `startTime`), tras `publicBookingLinkRateLimit`. Orden: token (`404`), ventana de 24 h (`409 RESCHEDULE_NOT_ALLOWED`,
  `CustomerRescheduleNotAllowedError`), hora pasada o igual (`400`), antelación (`400 BOOKING_TOO_FAR_AHEAD`), horario y
  cierres (`400 OUTSIDE_BUSINESS_HOURS`), `moveBooking`. Responde `{ booking, manageToken }` (`ManagedBookingRescheduleResult`).
  Email a los admins: `sendBookingRescheduledByCustomerNotification`.
- `ManagedBookingDto` gana `serviceId`, `resourceId` y `reschedule.allowed` (ventana de cancelar + recurso y servicio activos).
- Riesgo aceptado: un cliente con el enlace puede mover su reserva varias veces dentro del límite del enlace (30/10 min);
  cada cambio manda un email a los admins.

## WhatsApp fase 1, PR 1: base y consentimiento (gate 4.1 aprobado por Juan el 2026-10-04)

Plan completo en el doc «Plan WhatsApp fase 1: avisos salientes». Este PR no manda ningún mensaje: deja listas las piezas.
Sin dependencias (Graph API con `fetch`) ni endpoints nuevos.

- Migración aditiva `20261004160000_whatsapp_consent`: `User.whatsappOptInAt`, `whatsappOptInSource`, `whatsappOptOutAt` y
  `CommunicationChannel.WHATSAPP` (la columna `UserCommunication.channel` ya existía). Pendiente en Supabase hasta el próximo
  `migrate deploy`.
- `config/whatsapp-config.ts#parseWhatsAppConfig`: `WHATSAPP_ACCESS_TOKEN` (sin él, `null` = WhatsApp apagado) y
  `WHATSAPP_GRAPH_API_VERSION` (por defecto `v23.0`). El token nunca se loguea.
- `schemas/whatsapp.schema.ts`: `Tenant.configJson.whatsapp` = `{ enabled, phoneNumberId, countryCode }`;
  `readWhatsAppSettings` (inválido = apagado) e `isWhatsAppReady` (encendido y con número). Aún sin edición desde el panel
  (PR 3); para probar, se fija a mano en la base local.
- `validation/whatsapp.rules.ts`: `hasWhatsAppConsent` (opt-in sin baja posterior), `shouldRecordWhatsAppOptIn` y
  `toWhatsAppRecipient` (quita `+`/`00`; sin prefijo usa `countryCode` del negocio y, si no hay, `null`: nunca adivina país).
- `infrastructure/whatsapp/whatsapp-templates.ts`: las 6 plantillas de Utilidad (`reserva_confirmada`, `reserva_no_disponible`,
  `reserva_cancelada`, `cancelacion_recibida`, `reserva_cambio_hora`, `recordatorio_reserva`), idioma `es`, parámetros en orden
  fijo (nombre de pila, negocio, servicio, fecha, hora y enlace) saneados con `toTemplateParameter`.
- `infrastructure/whatsapp/whatsapp-client.ts`: único módulo que habla con Meta. `sendTemplateMessage`, `findTemplatesByName`,
  `createTemplate`; nunca lanzan, devuelven `{ ok: false, reason, httpStatus?, metaErrorCode? }` sin cuerpo de respuesta.
- `npm run whatsapp:templates --workspace=apps/api [-- --dry-run]` (`scripts/register-whatsapp-templates.ts`): da de alta en Meta
  las plantillas que falten. Lee `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_BUSINESS_ACCOUNT_ID` del entorno o de `apps/api/.env` / `.env`.
- Portal: `whatsappConsent?: boolean` en `createPublicBookingSchema`; se guarda (`PUBLIC_PORTAL`) tras crear la reserva y solo si
  el negocio tiene WhatsApp listo. El DTO público gana `whatsappNotices` (solo sí/no; nunca el id del número).

## WhatsApp fase 1, PR 2: envío real con cola (gate 4.3 aprobado por Juan el 2026-10-04)

- `services/whatsapp-notice.service.ts#createWhatsAppNoticeSender(deps)`: decide y manda un aviso. Omite (sin log en el CRM) si
  falta token, el negocio no está listo, no hay consentimiento vigente, el cliente está anonimizado o no hay número
  internacional. Si Meta rechaza o la cola está llena, `FAILED` en el CRM. Nunca lanza. Los logs llevan ids, el número
  enmascarado (`+34600***456`), `reason`, `httpStatus` y `metaErrorCode`; nunca token, número completo, nombre ni texto.
  Dependencias inyectables; tests en `whatsapp-notice.service.test.ts`.
- `infrastructure/whatsapp/send-queue.ts#SendQueue`: una cola por `phoneNumberId`; un envío a la vez, pausa aleatoria
  `minDelayMs..maxDelayMs`, tope por minuto en ventana deslizante y `maxPending` (devuelve `QUEUE_FULL`). Memoria del
  proceso: un reinicio pierde los pendientes (su email ya salió). Valores en `notification.service.ts`
  (`WHATSAPP_QUEUE_OPTIONS`: 1-3 s, 20/min, 500).
- `notification.service.ts#fireWhatsAppNotice`: se llama con `void` en los 6 avisos al cliente (confirmada, no disponible,
  cancelada, justificante de cancelación, cambio de hora, recordatorio) antes de comprobar el email, así un cliente sin email
  pero con WhatsApp también lo recibe. El email no cambia. Enlaces: el de gestionar la reserva o el portal con
  `utm_source=whatsapp`. El emisor se construye en el primer uso; una `WHATSAPP_GRAPH_API_VERSION` mal formada apaga WhatsApp
  en desarrollo.
- `communicationRepository.create` acepta `channel` (por defecto `EMAIL`). El CRM devuelve `channel` y la ficha del cliente lo
  muestra («Email» / «WhatsApp»).
- `server.ts`: arranque asíncrono. `config/whatsapp-config.ts#checkWhatsAppStartup` (solo producción) corta el arranque con
  versión mal formada, token de menos de 40 caracteres o con pinta de ejemplo, o sin token habiendo negocios con WhatsApp
  encendido (`tenantRepository.countWhatsAppEnabled`). Si ese recuento falla, avisa y sigue.
- Probar un envío real requiere el token y el número de prueba de Meta en `apps/api/.env` (no en el chat).

## WhatsApp fase 1, PR 3: ajustes del negocio y baja desde el CRM

- `GET`/`PATCH /api/tenants/:id/whatsapp` (`TENANT_ADMIN`, su negocio): `{ enabled, countryCode }`. Respuesta
  `TenantWhatsAppSettingsDto` (`@core-reservas/types`): `enabled`, `countryCode`, `numberConnected`, `platformReady`; nunca
  el id del número ni el token. Encender exige número conectado y prefijo (400 si falta).
- `PATCH /api/tenants/:id/whatsapp-number` (clave de plataforma, `X-Platform-Key`): `{ phoneNumberId }` (dígitos o `null`).
  Solo la plataforma conecta el número, así un negocio no puede enviar desde el de otro. Desconectar también apaga.
- `config/whatsapp-config.ts#isWhatsAppPlatformConfigured`: el portal solo ofrece la casilla (y solo guarda el opt-in) si
  hay token Y el negocio está listo; así nadie acepta avisos que no saldrían.
- `DELETE /api/crm/users/:id/whatsapp-consent` (ambos roles): registra `whatsappOptOutAt`. El panel solo puede retirar el
  consentimiento. La ficha del CRM devuelve `whatsappConsent` (calculado), `whatsappOptInAt` y `whatsappOptOutAt`.
- La supresión de datos (`anonymizeCustomer`) borra también los tres campos de WhatsApp.

## WhatsApp fase 1: baja desde el enlace de la reserva (gate 4.4 aprobado por Juan el 2026-10-04)

- `POST /api/public/bookings/:token/whatsapp-opt-out` (`routes/public-booking-link.routes.ts`, tras `publicBookingLinkRateLimit`):
  `publicBookingManageService.optOutOfWhatsApp` fija `whatsappOptOutAt` si el cliente tenía consentimiento vigente y devuelve el
  `ManagedBookingDto`. Idempotente; solo puede retirar, nunca dar el consentimiento. Token inválido = el mismo `404`.
- `ManagedBookingDto.whatsappNotices`: el cliente (no anonimizado) tiene consentimiento vigente. Nunca el número ni el nombre.

## Demo pública del portfolio (gates 4.1 + 4.3 aprobados por Juan el 2026-10-26)

Guía completa en `docs/deploy-demo.md` (Vercel Hobby para web y API, Neon Free para la base, sin coste).

- `DEMO_LOCKED_EMAILS` (opcional, lista separada por comas): esas cuentas no pueden cambiar su contraseña
  (`authService.changePassword` responde `403 FORBIDDEN` antes de comprobar la actual). Reglas puras en
  `validation/demo-accounts.rules.ts`, con tests. Sin definir: nadie queda bloqueado (todo igual que antes).
- `.github/workflows/demo-reset.yml`: cada noche aplica `prisma migrate deploy` y regenera Estudio Olivo
  (`DEMO_RESET=1`, `DEMO_ALLOW_REMOTE=1`) contra la base de la demo (secretos `DEMO_*`), nunca contra Supabase.
- `postinstall: prisma generate` en el `package.json` raíz, para que Vercel genere el cliente al instalar.
