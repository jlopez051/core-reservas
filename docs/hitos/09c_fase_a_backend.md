Documento de Cierre: Hito 9, Fase A — Backend: `User.email`, compare-and-swap de `updateStatus`,
notificación al cliente final

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 9, Fase A (backend) — implementa la arquitectura aprobada en
`docs/hitos/cto-memo-hito9-blueprint-architecture.md` con el copy exacto de
`docs/hitos/09b_blueprint_marketing.md`.
Estado: Implementado y verificado contra Postgres real (Docker, `core-reservas-db`) y contra la API
real de Resend (con la key real que ya estaba presente en `.env`, mismo estado heredado de
`docs/hitos/08f_fase4_email_notification.md`). **No se hizo commit** (fuera de alcance del
departamento `developers`, exclusivo del CEO/tracker — instrucción explícita recibida para esta
tarea).

## 1. Resumen

Cuando un `Operator` aplica `PATCH /api/bookings/:id` y la transición real es `PENDING -> CONFIRMED`
o `PENDING -> CANCELLED`, el `User` (cliente final) de esa reserva recibe ahora un email con el
resultado, si tiene un `email` guardado. `User.email` es un tercer dato **opcional** — el Portal
Público sigue prometiendo "solo 2 datos" (nombre + teléfono). Se cerró también una condición de
carrera real y ya documentada (no de esta fase, pero que esta fase convierte en visible para el
cliente): `booking.repository.ts#updateStatus` pasa de un `UPDATE` incondicional a un
compare-and-swap.

Cero endpoints públicos nuevos. Cero cambio en `booking.rules.ts` (la tabla de transiciones sigue
igual). Cero cambio en `apps/web`. Cero dependencia npm nueva (`resend` ya instalado desde Fase 4).

## 2. Migración de esquema

`prisma/schema.prisma`, modelo `User`: `email String?` (nullable, sin `@unique`). Aplicada contra
Postgres real con `npx prisma migrate dev --name add_user_email` (aprobación explícita ya concedida
por el founder, 2026-09-18, punto 1 del CTO memo — no se reabrió la aprobación).

```sql
-- prisma/migrations/20260918091000_add_user_email/migration.sql
ALTER TABLE "User" ADD COLUMN     "email" TEXT;
```

`npx prisma migrate status` confirma: `4 migrations found in prisma/migrations` / `Database schema
is up to date!` (salida completa en sección 6.1).

**Decisión sobre `@unique`:** NO se declaró único. Un mismo email podría, en teoría, repetirse entre
distintos `User` del mismo o de distintos tenants (p. ej. dos números de teléfono distintos de la
misma familia dando el mismo email) sin que eso rompa ninguna invariante del sistema — a diferencia
de `phoneNumber`, que sí es la clave de identidad real del cliente en este dominio
(`@@unique([tenantId, phoneNumber])`, sin tocar). No until surge una razón técnica real para
necesitarlo.

## 3. Fix de concurrencia — `booking.repository.ts#updateStatus`

Antes: `prisma.booking.update({ where: { id }, data: { status } })` — incondicional, sin comparar el
`status` leído.

Ahora: compare-and-swap vía `prisma.booking.updateMany({ where: { id, status: currentStatus }, data:
{ status: newStatus } })`. Si `count === 0`, el repositorio devuelve `null` (no lanza — los errores de
dominio siguen viviendo en la capa de servicio, mismo patrón que el resto del código). En
`booking.service.ts#updateBookingStatus`, un `null` se traduce en `ConflictError` (`409`), con un
mensaje distinto del "Invalid status transition" ya existente, para que un Operator pueda distinguir
ambos casos:

```
"Booking '<id>' is no longer in status '<currentStatus>' — another operator likely already acted on it."
```

`booking.rules.ts` no se tocó — cero líneas.

## 4. Notificación al cliente final

### 4.1 Plantillas nuevas

- `apps/api/src/infrastructure/email/templates/booking-confirmed.template.ts` —
  `renderBookingConfirmedEmail({tenantName, serviceName, customerName, startTime, timezone,
  resourceName?})`.
- `apps/api/src/infrastructure/email/templates/booking-cancelled.template.ts` —
  `renderBookingCancelledEmail({tenantName, serviceName, customerName, startTime, timezone,
  portalUrl})`.

Mismo patrón visual que `new-booking-pending.template.ts` (header oscuro, etiqueta de tenant,
tabla de datos, footer), `escapeHtml` en todo valor interpolado, mismo `formatBookingStartTime`.
Copy EXACTO de `docs/hitos/09b_blueprint_marketing.md` secciones 2 y 4 (asunto, preheader y cuerpo),
sin parafrasear.

### 4.2 Extracción compartida

`formatBookingStartTime`/`escapeHtml` se movieron a
`apps/api/src/infrastructure/email/format-email.ts` — sugerencia explícita del CTO memo (Finding,
punto 2: "candidato a extraerse... pequeña oportunidad de no-duplicación"). `new-booking-pending.template.ts`
se editó para importar de ahí en vez de definir sus propias copias — comportamiento
byte-idéntico, extracción pura, verificado con `tsc`/`eslint`/render real (sección 6).

### 4.3 `notification.service.ts` — nueva función

`sendBookingStatusUpdateNotification(input)`, mismo contrato que `sendNewBookingPendingNotification`
(best-effort, un único intento, nunca relanza, log sin PII). Recibe **ids planos** (`tenantId`,
`bookingId`, `userId`, `serviceId`, `resourceId`, `startTime`, `newStatus`), no entidades
pre-cargadas — ver la desviación declarada en la sección 5.1. Internamente:

1. Carga `Tenant`/`Service`/`Resource`/`User` en paralelo (`Promise.all`). Si falta alguno, loguea
   (solo ids) y omite el envío.
2. Si `customer.email` es `null`, loguea (sin PII) "no email on file" y omite el envío — mismo patrón
   que "sin `TENANT_ADMIN` activo" de Fase 4.
3. Calcula si mostrar la fila "Con" (`resourceRepository.findMany({tenantId})` — activos por
   defecto — `.length > 1`), por 09b sección 2.
4. Renderiza la plantilla que corresponda según `newStatus` y llama `resendClient.emails.send`.
5. Captura tanto `{error}` como cualquier excepción — nunca relanza.

### 4.4 Disparo — `booking.service.ts#updateBookingStatus`

Tras el compare-and-swap exitoso, si `current.status === PENDING` y el nuevo `status` es `CONFIRMED`
o `CANCELLED` (comparado contra el estado leído ANTES de la escritura, nunca contra el destino solo),
dispara `void notificationService.sendBookingStatusUpdateNotification({...})` — sin `await`,
deliberado. **Nunca** para `CONFIRMED -> CANCELLED` ni `CONFIRMED -> COMPLETED` (verificado en
sección 6.5).

## 5. Decisiones y desviaciones declaradas

1. **`sendBookingStatusUpdateNotification` recibe ids, no entidades pre-cargadas** — a diferencia de
   `sendNewBookingPendingNotification` (Fase 4), que recibía `Tenant`/`Service`/`User` ya en mano
   porque `public-booking.service.ts` los necesitaba de todos modos para su propia lógica de negocio.
   `booking.service.ts#updateBookingStatus` NO tiene ninguna de esas entidades cargadas hoy (solo el
   `Booking` con sus foreign keys) — cargarlas ahí habría añadido 3-4 queries `await` al camino
   síncrono de la respuesta `PATCH`, justo lo que el patrón "no bloqueante" de Fase 4 existe para
   evitar. Se optó por mover esas lecturas DENTRO del propio disparo fire-and-forget, protegidas por
   el mismo `try/catch` que ya garantiza que esta función nunca lanza ni retrasa nada. El CTO memo no
   fijaba la firma exacta de este dato ("{...}"), así que esto es una elección de implementación
   dentro del margen que el memo dejaba abierto.
2. **`resourceName` añadido a la firma de `renderBookingConfirmedEmail`**, más allá de los 5 campos
   que el CTO memo enumeraba literalmente (`tenantName, serviceName, customerName, startTime,
   timezone`). El copy EXACTO de `09b` (sección 2) incluye la fila `Con {{resource.name}}` en el
   cuerpo del email de confirmación — omitirla habría contradicho la instrucción explícita de "usa el
   copy exacto, no lo parafrasees". Se implementó tal como `09b` sección 2 lo especifica: fila
   condicional, visible solo si el tenant tiene más de un `Resource` activo. El email de rechazo NO
   lleva esta fila (el copy exacto de `09b` sección 4 solo tiene Servicio/Hora, 2 filas) — no fue
   necesario añadir el campo ahí.
3. **`PORTAL_BASE_URL`, variable de entorno nueva** — necesaria para construir el enlace del botón CTA
   del email de rechazo (`09b` sección 4: `core-reservas.com/{{tenant.slug}}` + UTM). No existía
   ningún env var ya definido para la URL del portal (`apps/web` corre en `localhost:3000` en dev, sin
   dominio de producción configurado en ningún sitio del repo). Añadida a `.env`/`.env.example` con
   default en código `http://localhost:3000` si no está seteada — mismo patrón que
   `RESEND_FROM_EMAIL`. No es una dependencia nueva ni una migración ni un endpoint — no disparó
   ningún gate de aprobación de `CLAUDE.md` raíz sección 4.
4. **`updateUserSchema` SÍ gana `email` opcional** (`PATCH /api/users/:id`). Razón: un `User` creado
   antes de este hito, o que se saltó el campo opcional del portal, no tendría NINGUNA otra vía para
   obtener nunca un `email` — sin esto, ese cliente jamás podría recibir los emails de este hito
   aunque quisiera. El propio CTO memo (Arquitectura a construir, punto 3) deja esto explícitamente
   como "decisión de developers". `name` se mantiene obligatorio en el body (comportamiento previo sin
   cambios); `email` es el único campo nuevo opcional.
5. **`createUserSchema` (`POST /api/users`, alta manual desde el dashboard) NO gana `email`** —
   deliberadamente fuera de alcance: ni el CTO memo ni el encargo lo piden, y añadirlo habría sido
   ampliar la superficie más allá de lo pedido. Un Operator que da de alta un `User` a mano puede
   añadirle el email después vía `PATCH`.
6. **`findOrCreatePublicUser` nunca sobrescribe el `email` de un `User` ya existente** — si un cliente
   que repite reserva manda un email distinto (o cualquier email) la segunda vez, se ignora; el
   `email` solo se escribe en el momento de la creación. Sobrescribir un dato de contacto desde input
   público no autenticado en cada reserva repetida es un cambio de comportamiento mayor que "añadir un
   campo opcional" y no fue pedido — un Operator puede corregirlo vía `PATCH /api/users/:id` si hace
   falta.
7. **La línea "Recuerda: se paga en el negocio, no aquí." se muestra SIEMPRE** en el email de
   confirmación. `09b` sección 2 sugiere omitirla si el `Service` "no tiene precio visible en el
   catálogo" — pero `Service.price` es un campo `Decimal` obligatorio en el schema actual (no hay
   ningún flag de "precio oculto" en el backend), así que no existe ninguna condición real bajo la que
   omitirla hoy. Documentado en vez de inventar un flag que nadie pidió.
8. **Ningún theming por `Tenant` (colores/logo) en los 2 emails nuevos** — `09b` sección 5 lo lista
   como sugerencia opcional de Diseño ("no un requisito de copy"), no como parte del encargo de esta
   fase (backend). Se mantiene la misma línea "un solo diseño limpio, sin theming" que Fase 4 ya
   estableció y documentó explícitamente para el email al `Operator`. El botón CTA del email de
   rechazo usa el mismo tono oscuro neutro del header (`#111827`) — nunca rojo, cumpliendo la única
   restricción de color que sí es firme en `09b`.
9. **Preheader añadido** (`div` oculto con el texto de vista previa de `09b`) — no existía en el
   patrón de Fase 4 (esa plantilla no lo especificaba), pero `09b` secciones 2 y 4 sí dan un preheader
   explícito para ambos emails nuevos; se implementó con la técnica estándar (`display:none;
   max-height:0; overflow:hidden`) para no romper el patrón "copy exacto".

## 6. Verificación (Postgres real + API real de Resend)

Servidor `apps/api` corriendo contra `core-reservas-db` (Postgres 16 en Docker, `healthy` durante
toda la verificación). Tenant nuevo creado para esta prueba (`hito9-verify`,
`id=adc2546e-a729-4f44-b9dd-4feca8904827`), un `Operator` `TENANT_ADMIN`, un `Resource` ("Sala 1") y
un `Service` ("Corte estándar", 30 min, 20€).

### 6.1 Build, tipos y lint

```bash
npx tsc --noEmit -p apps/api/tsconfig.json   # sin salida — limpio
npm run build:server                          # tsc -p apps/api/tsconfig.json — sin salida — limpio
npm run lint:server                           # eslint src (apps/api) — sin salida — limpio
npx prisma migrate status --schema=prisma/schema.prisma
#   4 migrations found in prisma/migrations
#   Database schema is up to date!
```

### 6.2 Creación de `User` con y sin `email` (Postgres real)

```bash
POST /api/public/tenants/hito9-verify/bookings
  {"name":"Cliente Con Email","phoneNumber":"+34699111222","email":"cliente.con.email@example.test", ...}
  -> 201 {"success":true,"data":{"status":"PENDING"}}

POST /api/public/tenants/hito9-verify/bookings
  {"name":"Cliente Sin Email","phoneNumber":"+34699333444", ...}   # sin campo email
  -> 201 {"success":true,"data":{"status":"PENDING"}}
```

Consulta directa a Postgres (`docker exec core-reservas-db psql ...`):

```
              name        | phoneNumber  |             email
 Cliente Con Email        | +34699111222 | cliente.con.email@example.test
 Cliente Sin Email        | +34699333444 | (NULL)
```

Confirma: `email` se persiste cuando se envía, y queda `NULL` cuando se omite — el portal sigue
funcionando con "solo 2 datos" sin ningún cambio de comportamiento para quien no rellena el campo
nuevo.

### 6.3 `PENDING -> CONFIRMED` real, con `email` presente — dispara el intento de envío

```bash
PATCH /api/bookings/628a620c-... {"status":"CONFIRMED"}   # con cookie de sesión del Operator
-> 200, status pasa a CONFIRMED
```

Log del servidor (`/private/tmp/core-reservas-api.log`, redactando la dirección de correo personal
de la cuenta Resend que el propio proveedor incluye en su respuesta de error, igual que ya se
redactó en `docs/hitos/08f_fase4_email_notification.md` sección 6.5):

```
[Resend API Error]: {
  status: 403,
  error: { statusCode: 403, name: 'validation_error',
    message: 'You can only send testing emails to your own email address (...). To send emails to
    other recipients, please verify a domain at resend.com/domains, and change the `from` address to
    an email using this domain.' },
  path: '/emails'
}
[notification] Resend rejected booking-status-update (CONFIRMED) email for
  tenantId=adc2546e-a729-4f44-b9dd-4feca8904827, bookingId=628a620c-993c-4b5e-8b74-559764c41783:
  validation_error — You can only send testing emails to your own email address (...).
```

Lectura honesta (mismo patrón que 08f sección 6.5): la `RESEND_API_KEY` real presente en `.env`
autentica correctamente (`403` de restricción de dominio, no `401` de autenticación) — el código
llama a la API real de Resend con los datos correctos (plantilla renderizada, destinatario real del
`User`), pero el envío queda bloqueado por el mismo límite de modo sandbox sin dominio verificado ya
documentado en Fase 4. No es un bug de esta implementación.

### 6.4 `PENDING -> CANCELLED` real, sin `email` — omite el envío, no es un error

```bash
PATCH /api/bookings/e9f2f268-... {"status":"CANCELLED"}
-> 200, status pasa a CANCELLED
```

Log:
```
[notification] no email on file for tenantId=adc2546e-a729-4f44-b9dd-4feca8904827,
  bookingId=e9f2f268-c3d5-4ba7-bf1f-5cf4b0033496 — skipping status-update email
```

Sin excepción, sin intento de llamada a Resend, sin PII (solo `tenantId`/`bookingId`).

### 6.5 Fuera de alcance NO dispara nada — `CONFIRMED -> CANCELLED`

```bash
PATCH /api/bookings/628a620c-... {"status":"CANCELLED"}   # booking ya estaba CONFIRMED (6.3)
-> 200, status pasa a CANCELLED
```

Confirmado por inspección del log (varios segundos de margen tras la petición): **ninguna línea
`[notification]` nueva** — la restricción de alcance del founder (email SOLO en `PENDING ->
CONFIRMED`/`PENDING -> CANCELLED`) se respeta exactamente.

### 6.6 Condición de carrera — compare-and-swap real contra Postgres

Booking `83738042-...` (`PENDING`), dos `PATCH` casi simultáneos (`curl ... & curl ... & wait`):

```bash
PATCH .../83738042-... {"status":"CONFIRMED"}   &
PATCH .../83738042-... {"status":"CANCELLED"}   &
wait
```

Resultado:
```
A_HTTP:200   {"...":"status":"CONFIRMED", ...}
B_HTTP:409   {"success":false,"error":{"code":"CONFLICT",
  "message":"Booking '83738042-ea91-4d11-a198-c0617e51dd48' is no longer in status 'PENDING' —
  another operator likely already acted on it."}}
```

Verificación directa en Postgres tras la carrera: `status = CONFIRMED` (el ganador, sin
sobrescritura silenciosa por el perdedor) — exactamente el comportamiento que el CTO memo pedía
cerrar (Finding, punto 3).

### 6.7 `PATCH /api/users/:id` con `email` (nuevo campo opcional)

```bash
PATCH /api/users/03933e70-... {"name":"Cliente Sin Email","email":"cliente.corregido@example.test"}
-> 200, email actualizado
PATCH /api/users/03933e70-... {"name":"x","email":"not-an-email"}
-> 400 VALIDATION_ERROR (formato de email inválido, rechazado por Zod antes de llegar al servicio)
```

### 6.8 Render directo de ambas plantillas (sin pasar por Resend)

Invocadas directamente (`npx tsx`, script temporal borrado tras la prueba, no queda en el repo —
confirmado con `git status`) con datos de ejemplo: subject/HTML de `renderBookingConfirmedEmail`
(con y sin `resourceName`, confirmando la fila "Con" condicional) y `renderBookingCancelledEmail`
(confirmando el orden Servicio/Hora antes de la explicación, el botón CTA con la URL + UTM
correctos, y que ninguna de las dos usa rojo). Copy verificado carácter a carácter contra `09b`
secciones 2 y 4.

## 7. `git diff --stat`

```
 .env.example                                                      |   8 ++
 apps/api/src/infrastructure/email/templates/new-booking-pending.template.ts | 44 +------
 apps/api/src/repositories/booking.repository.ts                   |  35 +++++-
 apps/api/src/schemas/public-booking.schema.ts                     |  12 ++
 apps/api/src/schemas/user.schema.ts                                |  12 ++
 apps/api/src/services/booking.service.ts                           |  47 ++++++-
 apps/api/src/services/notification.service.ts                     | 138 ++++++++++++++++++++-
 apps/api/src/services/public-booking.service.ts                    |  23 +++-
 apps/api/src/services/user.service.ts                               |  18 ++-
 apps/api/src/validation/user.rules.ts                               |  18 +++
 prisma/schema.prisma                                                 |   1 +
 11 files changed, 302 insertions(+), 54 deletions(-)

 Archivos nuevos (no en el diff --stat de arriba):
 apps/api/src/infrastructure/email/format-email.ts
 apps/api/src/infrastructure/email/templates/booking-confirmed.template.ts
 apps/api/src/infrastructure/email/templates/booking-cancelled.template.ts
 prisma/migrations/20260918091000_add_user_email/migration.sql
 docs/hitos/09c_fase_a_backend.md (este documento)
```

`.env` (real, no versionado) también se editó localmente para añadir `PORTAL_BASE_URL` — no aparece
en `git status` porque está en `.gitignore`, mismo patrón que `RESEND_API_KEY`.

## 8. Pendiente / fuera de alcance de esta fase

- Entrega real de un email al buzón del `User` — bloqueado por el mismo límite de modo sandbox de
  Resend sin dominio verificado (sección 6.3), idéntico al estado ya documentado en Fase 4. Requiere
  la misma decisión del founder (verificar dominio o autorizar una prueba a su propia dirección).
- Fase B (frontend): campo de email opcional en el paso 3 del portal público, badge de pendientes en
  el sidebar, acciones inline de Confirmar/Rechazar en Agenda/Calendario — todo lo especificado en
  `docs/hitos/09a_blueprint_design.md`. Cero archivo de `apps/web` tocado en esta fase, por mandato
  explícito.
- Instrumentación de la métrica de recuperación (`09b` sección 6, % de `CANCELLED` que generan una
  nueva `Booking` en 72h) — el UTM del enlace ya está listo para eso, pero la query/reporte en sí no
  se construyó (no pedido en esta fase).
- Reintentos o cola de envío, tracking de aperturas/clics — mismas decisiones firmes del founder que
  ya aplicaban a Fase 4.
- Segunda pasada de `appsec-review` sobre este diff — no se ejecutó en esta sesión (mandato explícito
  de implementación + verificación funcional, no de revisión de seguridad formal), mismo patrón que
  Fase 4.
