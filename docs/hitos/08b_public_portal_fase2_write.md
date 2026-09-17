Documento de Cierre: Hito 8, Fase 2 - Portal Público de Reservas (primer endpoint público de ESCRITURA)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 8, Fase 2 (`POST /api/public/tenants/:slug/bookings`)
Estado: Implementado y verificado contra Postgres real. **Pendiente de la segunda pasada de `appsec-review`
contra este diff real (exigida explícitamente por el memo del CTO y por el appsec-review de diseño) y de
revisión/commit por el CEO. No se hizo commit.**

## 1. Resumen del Hito

Primer endpoint público SIN autenticación que ESCRIBE en la base de datos (`User`/`Booking`) del sistema.
Implementa el diseño exacto aprobado por el founder en
`docs/hitos/cto-memo-hito8-fase2-public-booking-write.md` y revisado en
`docs/hitos/appsec-review-hito8-fase2-public-booking-write.md` (8 hallazgos F1-F8). Reutiliza
`bookingService.createBooking` (Hito 4) SIN MODIFICARLO, `resolvePublicTenant` (Fase 1) SIN MODIFICARLO, y
`userRepository`/`bookingRepository` (Hitos 4) SIN MODIFICARLOS. Cero dependencias nuevas, cero migraciones.

## 2. Cambios de esquema

Ninguno. `Booking.createdAt` ya existía en `prisma/schema.prisma` (usado para el tope de creación en 24h) —
no fue necesario tocar `prisma/schema.prisma` ni ejecutar `npx prisma migrate dev`, por lo que el gate de
aprobación de la sección 4.1 de `CLAUDE.md` raíz no aplicó.

## 3. Infraestructura local

Contenedor Docker existente `core-reservas-db` (`postgres:16`), verificado `healthy` durante toda la
verificación. `apps/api` se arrancó y reinició varias veces con `npm run dev:server` (necesario para resetear
el `Map` en memoria del rate-limiter entre tandas de prueba — ver sección 5); cada reinicio es intencional y
no afecta el estado de Postgres.

## 4. Backend implementado (`apps/api/src`)

### Archivos nuevos
- `validation/public-booking.rules.ts` — dos funciones puras: `isNotBeforeClockTolerance` (tolerancia de
  reloj de 5 min) e `isHoneypotFilled` (predicado del honeypot, "no vacío tras `trim()`, incluyendo tipos
  no-string coaccionados a texto"). Deliberadamente NO en `booking.rules.ts` (comparten las mutaciones
  internas del Operator).
- `schemas/public-booking.schema.ts` — `createPublicBookingSchema`, `.strict()`, acepta EXACTAMENTE
  `{name, phoneNumber, resourceId, serviceId, startTime, website}`. `website: z.unknown().optional()`
  (hallazgo F1). Reutiliza `isValidPhoneNumber`/`isNonBlankName` de `validation/user.rules.ts` vía `.refine()`,
  sin duplicar el regex.
- `services/public-booking.service.ts` — orquesta: tolerancia de reloj → honeypot (corta sin tocar BD) →
  resolución de `Service` (para `durationMin`, necesario para derivar `endTime`) → find-or-create de `User`
  por `(tenantId, phoneNumber)` → tope `PENDING` (409) → tope 24h (429) → delega en
  `bookingService.createBooking` sin modificarlo.
- `controllers/public-booking.controller.ts` — DTO de respuesta EXACTAMENTE `{status: "PENDING"}`, nunca el
  `id` interno del `Booking` ni datos de `resource`/`service`, para que sea indistinguible byte a byte del
  éxito falso del honeypot.
- `middleware/public-booking-rate-limit.ts` — rate-limit por IP en memoria (`Map`), sin dependencia externa:
  ventana de ráfaga (5/10min) + ventana sostenida (20/24h), mismo mensaje/código para ambas. Incluye barrido
  periódico (`setInterval` cada 5 min, `unref()`'d) y tope duro de 50 000 IPs con desalojo LRU (hallazgo F3).
- `routes/public-booking.routes.ts` — monta, en este orden EXACTO: `publicBookingRateLimit` →
  `resolvePublicTenant` (reutilizado) → `validateBody(createPublicBookingSchema)` → `createPublicBooking`.

### Archivos editados (puntuales, ambos aditivos)
- `app.ts` — `app.set("trust proxy", false)` fijado EXPLÍCITAMENTE (hallazgo F2, ver sección 6 de este
  documento y el comentario extenso dejado en el propio archivo) + registro de `publicBookingRouter`.
- `errors/domain-error.ts` — **DESVIACIÓN respecto al memo, declarada explícitamente**: se añadieron dos
  subclases nuevas de `DomainError`, `PendingLimitError` (409, código `PENDING_LIMIT_REACHED`) y
  `DailyLimitError` (429, código `DAILY_LIMIT_REACHED`). El memo no listaba este archivo entre los "cero
  cambios", pero tampoco lo prohibía explícitamente; fue necesario porque las clases existentes
  (`ConflictError`→`CONFLICT`, sin más granularidad) no pueden producir los códigos de error EXACTOS que el
  contrato público exige. Cambio puramente aditivo (2 clases nuevas, ninguna clase existente tocada) — no
  afecta ningún endpoint interno. **Señalado aquí explícitamente para que la segunda pasada de appsec-review
  lo evalúe.**

### Cero cambios en (confirmado por `git diff --stat`, ver sección 7)
`booking.service.ts`, `booking.rules.ts`, `resolve-public-tenant.ts`, cualquier `public-*.controller.ts` de
Fase 1, `package.json`, `prisma/schema.prisma`, `middleware/validate.ts`, `middleware/error-handler.ts`,
`user.repository.ts`, `booking.repository.ts`, `apps/web`.

## 5. Desviaciones de diseño respecto al memo del CTO (declaradas, para la segunda revisión)

1. **`startTime` fuera de tolerancia NO se valida vía `.refine()` en el schema Zod**, a pesar de que el
   criterio de aceptación #2 del memo lo pedía así. Motivo: `middleware/validate.ts#validateBody` envuelve
   TODO mensaje de error Zod como `"Invalid request body: <path>: <mensaje>"` — con eso, el copy exacto
   exigido (`"La fecha y hora de la reserva debe ser futura."`, sin prefijo) habría sido IMPOSIBLE de producir
   sin modificar `validate.ts` (compartido por todos los demás endpoints del sistema, fuera del alcance
   aislado de esta tarea). Se optó por: el schema solo valida que `startTime` sea una fecha parseable; la
   regla de tolerancia de reloj (`isNotBeforeClockTolerance`, función pura en el archivo nuevo pedido por el
   memo) se evalúa en `public-booking.service.ts`, que lanza `ValidationError` directamente — mismo patrón ya
   usado por el propio hallazgo F1 del honeypot (decisión de negocio fuera de Zod). Verificado con `curl`:
   copy exacto byte a byte, ver sección 6.
2. **Prefetch de `Service`** antes de llamar a `bookingService.createBooking`: el contrato público no incluye
   `endTime` (solo `startTime`) — se deriva de `service.durationMin`, lo que obliga a resolver el `Service`
   ANTES de poder construir el input que `bookingService.createBooking` espera. No estaba explícito en el
   memo; es la única forma de cumplir "sin modificar `booking.service.ts`" y a la vez no pedirle `endTime` al
   llamante público.
3. **`errors/domain-error.ts` editado** (ver sección 4) — no estaba en la lista de "cero cambios" del memo,
   pero tampoco fuera de ella explícitamente; cambio aditivo, necesario para los códigos de error exactos.

Ninguna de las 3 desviaciones toca autenticación, criptografía ni middlewares de seguridad existentes
(sección 4 de `CLAUDE.md` raíz, punto 3) — las 3 son aditivas y quedan aisladas a los archivos nuevos de esta
Fase, salvo la extensión puramente aditiva de `domain-error.ts`.

## 6. Evidencia de pruebas (contra Postgres real en Docker, tenant real preexistente `hito6-real-docker`)

Todas las pruebas se ejecutaron con `curl` contra `apps/api` en `localhost:4000` (`npm run dev:server`).
`resourceId`/`serviceId` reales usados: `d662a1a8-83d0-41ff-94f6-4f2a63b8f9e1` ("CEO Verify Resource") /
`ddbdbc8c-855f-4689-8236-675145192d06` ("CEO Verify Service", `durationMin=30`), ambos preexistentes y
activos para `hito6-real-docker`.

**Nota metodológica:** el rate-limiter de IP obliga a reiniciar `apps/api` entre tandas de prueba (cada
reinicio limpia su `Map` en memoria sin afectar Postgres) para no agotar el cupo de 5 req/10min de la propia
IP de pruebas mientras se verifican los otros controles. Cada tanda se documenta por separado.

### Tanda 1 (éxito real + honeypot x3 + tolerancia de reloj, 5 requests desde la misma IP)
1. Éxito real (`startTime` = ahora+1h, teléfono `+34600100001`) → `201
   {"success":true,"data":{"status":"PENDING"}}`.
2. Honeypot con `website` string (`"http://bot.example"`, teléfono `+34600200001`) → `201` **idéntico byte a
   byte** al anterior.
3. Honeypot con `website` numérico (`123`, teléfono `+34600200002`) → `201` idéntico.
4. Honeypot con `website` booleano (`true`, teléfono `+34600200003`) → `201` idéntico.
5. `startTime` = ahora−2min (dentro de tolerancia, teléfono `+34600300001`) → `201` idéntico (éxito real).

**Verificación SQL directa:**
```sql
SELECT u."phoneNumber", b.status, b."startTime" FROM "User" u JOIN "Booking" b ON b."userId"=u.id
WHERE u."phoneNumber" IN ('+34600100001','+34600200001','+34600200002','+34600200003','+34600300001');
-- 2 filas: +34600100001 (PENDING) y +34600300001 (PENDING). Los 3 teléfonos de honeypot: 0 filas.

SELECT * FROM "User" WHERE "phoneNumber" IN ('+34600200001','+34600200002','+34600200003');
-- 0 filas — CERO escrituras en User ni Booking para los 3 intentos de honeypot, incluidos los 2 con tipos
-- no-string coaccionados a texto (F1 confirmado end-to-end).
```

### Tanda 2 (reinicio de `apps/api`; 400 + 4×404, 5 requests)
6. `startTime` = ahora−10min (fuera de tolerancia) → `400
   {"success":false,"error":{"code":"VALIDATION_ERROR","message":"La fecha y hora de la reserva debe ser futura."}}`
   — copy EXACTO, sin el prefijo `"Invalid request body: ..."` que `validateBody` habría añadido (ver
   desviación #1 de la sección 5).
7. Slug inexistente (`this-slug-does-not-exist-xyz`) → `404 {"code":"NOT_FOUND","message":"Tenant '...' not found."}`.
8. `resourceId` inexistente (UUID válido, no existe) → `404 {"code":"NOT_FOUND","message":"Resource '...' not found."}`.
9. `serviceId` inexistente → `404 {"code":"NOT_FOUND","message":"Service '...' not found."}`.
10. `resourceId`/`serviceId` de OTRO tenant (se creó un tenant B real, `hito8f2-cross-tenant-test`, vía
    `POST /api/tenants` con `X-Platform-Key`, y un `Resource`/`Service` reales dentro de él vía sus endpoints
    autenticados) enviados contra el slug del tenant A (`hito6-real-docker`) → `404
    {"code":"NOT_FOUND","message":"Service '...' not found."}` — mismo código/formato que "no existe",
    reutilizando el comportamiento ya probado de `booking.service.ts` sin ninguna modificación.

### Tanda 3a (reinicio; tope `PENDING`, 4 requests, teléfono `+34600400001`)
Se crean 3 `Booking` `PENDING` reales (horarios `+2h`, `+3h`, `+4h`, sin solape entre sí) → los 3 `201`. El
4º intento (`+5h`) → `409
{"success":false,"error":{"code":"PENDING_LIMIT_REACHED","message":"Ya tienes reservas pendientes de confirmación con este negocio. Espera a que se confirmen antes de solicitar una nueva."}}`
— copy exacto.

### Tanda 3b (reinicio; tope 24h, 3 requests públicos + 3 `PATCH` autenticados intercalados, mismo teléfono)
Se libera cupo `PENDING` confirmando/cancelando 3 de los `Booking` anteriores vía `PATCH /api/bookings/:id`
(endpoint autenticado existente, sin cambios — sesión de `Operator` de prueba sembrada con
`npm run seed:operator`, credenciales sintéticas nunca impresas) intercalado con 2 creaciones públicas nuevas
más, hasta acumular 5 creaciones exitosas totales en <24h. El 6º intento (con cupo `PENDING` ya liberado a 2,
para aislar específicamente el tope de 24h del tope `PENDING`) → `429
{"success":false,"error":{"code":"DAILY_LIMIT_REACHED","message":"Has alcanzado el límite de solicitudes de reserva para este número en las últimas 24 horas. Inténtalo de nuevo más tarde."}}`
— copy exacto. Confirma que el orden de chequeo (`PENDING` antes que 24h) funciona correctamente: con
`PENDING` bajo el tope, el 6º intento SÍ cae en el tope de 24h en vez de en el de `PENDING`.

### Tanda 4 (reinicio; rate-limit por IP, 6 requests idénticos y rápidos a un slug inexistente)
Las primeras 5 requests llegan al handler con normalidad (`404 Tenant not found` — el rate-limiter corre
ANTES de `resolvePublicTenant`, así que el conteo por IP no depende de que el slug exista). La 6ª → `429
{"success":false,"error":{"code":"RATE_LIMITED","message":"Has realizado demasiadas solicitudes. Inténtalo de nuevo en unos minutos."}}`
con cabecera `Retry-After: 600` (segundos exactos hasta liberar el cupo de ráfaga de 10 min).

### Verificación de `trust proxy` (mismo IP, sin reiniciar tras la Tanda 4)
7ª y 8ª requests con cabecera `X-Forwarded-For` FALSIFICADA (dos valores distintos, `203.0.113.99` y
`198.51.100.7`) desde el mismo socket real → ambas siguen devolviendo `429 RATE_LIMITED` (con `Retry-After`
decreciente: 591s en ambas, mismo valor porque comparten el mismo timestamp más antiguo de la ventana) — el
contador NO se resetea ni se falsea, confirmando que `app.set('trust proxy', false)` hace que Express ignore
`X-Forwarded-For` por completo y use el socket real (hallazgo F2 cerrado).

### Verificación de F3 (barrido/tope de tamaño del `Map`, test de carga sintético)
Se importó `middleware/public-booking-rate-limit.ts` directamente en un script Node (`tsx`, fuera de
`apps/api`, sin tocar Postgres) y se simularon 60 000 IPs distintas (por encima del tope duro de 50 000). Tras
esa carga, la primera IP insertada (`10.0.0.1`) fue tratada como completamente nueva (se le permitieron 5
requests de ráfaga de nuevo), confirmando que fue desalojada por LRU y que el `Map` nunca creció sin límite.
El barrido periódico (`setInterval` cada 5 min) se verificó por lectura de código, no por ejecución en vivo
(esperar 5+ minutos no era práctico en esta sesión) — es lógica trivial de filtrado ya cubierta indirectamente
por la prueba de desalojo LRU.

### Verificación de PII en logs
`grep` de las 3 direcciones de teléfono usadas en la tanda de honeypot/límites contra el log completo del
proceso `apps/api` de esa tanda → **0 resultados** en texto plano. Se confirmó adicionalmente, en un
re-disparo aislado del honeypot vía una IP de origen fresca (`127.0.0.1` explícito, para no chocar con el
cupo de la Tanda 4), que la línea de log SÍ se emite pero enmascarada:
`[public-booking] honeypot triggered tenantId=... phone=+34699***777` — `grep` del número completo
`34699888777` sobre ese mismo log → 0 resultados. Los 3 controles (`honeypot`, `PENDING_LIMIT_REACHED`,
`DAILY_LIMIT_REACHED`) comparten literalmente la misma llamada a `maskPhoneNumber` en el código, así que este
comportamiento es uniforme entre los tres (confirmado por lectura directa de
`services/public-booking.service.ts`, no solo por la muestra en vivo del honeypot).

**Nota:** el archivo de log (`/tmp/api-server.log`, herramienta de sesión, no versionado) se sobreescribe en
cada reinicio de `apps/api` (necesario para resetear el rate-limiter entre tandas) — el `grep` de "cero
resultados" se hizo por tanda, no acumulado en un único archivo continuo de toda la sesión.

### Comandos de calidad
- `npm run lint:server` (`eslint src`, workspace `apps/api`) → sin errores.
- `npm run build:server` (`tsc -p apps/api/tsconfig.json`) → sin errores.

## 7. Gobernanza y alcance (cumplimiento de CLAUDE.md)

`git diff --stat` (sin commitear):
```
apps/api/src/app.ts                 | 27 +++++++++++++++++++++++++++
apps/api/src/errors/domain-error.ts | 27 +++++++++++++++++++++++++++
2 files changed, 54 insertions(+)
```
Más 6 archivos nuevos: `controllers/public-booking.controller.ts`,
`middleware/public-booking-rate-limit.ts`, `routes/public-booking.routes.ts`,
`schemas/public-booking.schema.ts`, `services/public-booking.service.ts`,
`validation/public-booking.rules.ts`.

Cero cambios en `apps/web`, `prisma/`, cualquier `package.json`, `booking.service.ts`, `booking.rules.ts`,
`resolve-public-tenant.ts`, o cualquier `public-*.controller.ts` de Fase 1. Las únicas 2 ediciones a archivos
existentes (`app.ts`, `domain-error.ts`) son puntuales y aditivas — ver sección 4 y la desviación #3 de la
sección 5 para `domain-error.ts` en particular.

Approval gate de la sección 4 de `CLAUDE.md` raíz ("exponer nuevos endpoints públicos"): el founder dio el
"Aprobado" explícito, en el formato exacto de esa sección, sobre el paquete completo de números/copy del memo
del CTO, antes de iniciar esta implementación.

**Gate pendiente, explícito:** el memo del CTO y el appsec-review de diseño exigen una **segunda pasada de
`appsec-review` contra este diff real** antes de mergear/commitear — no se ha ejecutado todavía. Este
documento, junto con las 3 desviaciones declaradas en la sección 5, es el input para esa segunda pasada.

## 8. Datos de prueba dejados en la base de datos

Consistente con el precedente de Fase 1 (`docs/hitos/08a_public_portal_fase1_read.md`, sección 5, punto 7):
no se limpiaron los datos sintéticos de esta verificación — ninguno afecta datos de negocio reales.
- Tenant `hito8f2-cross-tenant-test` (activo) + 1 `Operator`, 1 `Resource`, 1 `Service` de prueba, usados
  únicamente para la prueba de 404 cross-tenant.
- Tenant `hito6-real-docker`: 1 `Operator` nuevo de prueba (`hito8f2-verify@example.test`), varios `User`
  sintéticos (`+346002xxxxx`, `+346003xxxxx`, `+346004xxxxx`, `+34699888777` — ninguno es un número real) y
  sus `Booking` asociados (`PENDING`/`CONFIRMED`/`CANCELLED` según la tanda de prueba).

## 9. Fast-follow (developers, cierre de la segunda pasada de `appsec-review`)

Tras la segunda pasada de `appsec-review` contra el diff real
(`docs/hitos/appsec-review-hito8-fase2-SECOND-PASS.md`), se cerraron las 2 condiciones no bloqueantes de
código/gobernanza (SP1, SP2). SP3 (race condition find-then-create de `User`) queda aceptado como riesgo
residual, sin tocar, mismo criterio que F8.

### SP1 — Documentación (gate sección 6 de `/CLAUDE.md` raíz)

Añadida la entrada "Hito 8, Fase 2" a `apps/api/CLAUDE.md` (mismo formato que la entrada Fase 1 ya
existente): el endpoint, el valor exacto de `trust proxy` (`false`) y su razón (verificado de nuevo contra
`docker-compose.yml`: solo contiene el servicio `db`, ningún proxy real delante de `apps/api` en ningún
entorno actual), los 2 códigos de error nuevos (`PendingLimitError` 409/`PENDING_LIMIT_REACHED`,
`DailyLimitError` 429/`DAILY_LIMIT_REACHED`) y los 4 números de control (5 req/10min + 20 req/24h por IP; 3
`PENDING` simultáneos; 5 creaciones/24h). También se añadió una sección "Hito 8" a `docs/architecture.md`
(mantiene un inventario de endpoints por hito; Fase 1 no tenía entrada propia todavía, así que se documentó
junto a Fase 2 para no dejar el inventario incompleto). Esto cierra también la afirmación que quedó
inexacta en el comentario de `app.ts` ("ver `apps/api/CLAUDE.md` for this same note") — ahora es cierta.

### SP2 — Fix del honeypot para arrays/objetos vacíos

`validation/public-booking.rules.ts#isHoneypotFilled` usaba `String(website).trim().length > 0`, que para
`website: []` produce `String([]) === ""` (string vacío) y por tanto NO dispara el honeypot. Cambiado a
`JSON.stringify(website).trim().length > 0` (`JSON.stringify([])` → `"[]"`, `JSON.stringify({})` → `"{}"`,
ambos no vacíos). El `if` inicial de `undefined`/`null` no se tocó — ese comportamiento sigue exactamente
igual. Único archivo tocado por este fix.

**Regresión verificada con `curl` contra Postgres real (contenedor `core-reservas-db`, mismo tenant
`hito6-real-docker`, `resourceId=d662a1a8-83d0-41ff-94f6-4f2a63b8f9e1` / `serviceId=ddbdbc8c-855f-4689-8236-675145192d06`
ya usados en la sección 6):**

1. `website: []` (teléfono `+34600500001`) → `201 {"success":true,"data":{"status":"PENDING"}}` — idéntico
   byte a byte al éxito real.
2. `website: {}` (teléfono `+34600500002`) → `201` idéntico.
3. `website` ausente del body (teléfono `+34600500003`, slot limpio `2027-02-01T10:00:00.000Z`) → `201`
   real (comportamiento sin cambios: sigue sin disparar el honeypot).
4. `website: null` (teléfono `+34600500004`, slot limpio `2027-02-01T11:00:00.000Z`) → `201` real
   (comportamiento sin cambios).

**Verificación SQL directa** (misma metodología que la sección 6):
```sql
SELECT u."phoneNumber", b.status, b."startTime" FROM "User" u JOIN "Booking" b ON b."userId"=u.id
WHERE u."phoneNumber" IN ('+34600500001','+34600500002','+34600500003','+34600500004');
-- 2 filas: +34600500003 y +34600500004 (ambos PENDING, creación real). Los 2 casos de honeypot
-- (+34600500001, +34600500002): 0 filas.

SELECT count(*) FROM "User" WHERE "phoneNumber" IN ('+34600500001','+34600500002');
-- 0 -- CERO filas de User para los 2 casos de honeypot (array/objeto vacío): SP2 confirmado cerrado
-- end-to-end, sin escritura alguna en User ni Booking.
```

Nota metodológica: el primer intento de los casos 3/4 con el `startTime` original de la tanda (`+1h` desde
"ahora") chocó con un `409 CONFLICT` de solape de horario contra `Booking`s preexistentes de sesiones
anteriores en el mismo `resourceId` — no relacionado con el honeypot ni con este fix. Se repitió con un
slot limpio (`2027-02-01`) para obtener evidencia de éxito real limpia; el punto relevante para SP2 (que
NO se dispara el honeypot para estos 2 valores) ya quedaba confirmado en el primer intento, cuyo `409` de
solape solo podía ocurrir tras crear el `User` real (i.e., después de que el honeypot ya hubiera dejado
pasar la request).

### SP2 (corrección adicional) — regresión de `website: ""` detectada en verificación independiente

Verificación independiente del fix de SP2 (agente externo, mismo repo) encontró que
`JSON.stringify(website).trim().length > 0` arreglaba `website: []`/`{}` pero introducía una regresión
nueva y más grave: `JSON.stringify("")` produce el string de **dos** caracteres `'""'` (las comillas son
caracteres literales del string, no delimitadores), no un string vacío — `JSON.stringify("").trim().length`
es `2`, no `0`. Con la implementación de SP2, `website: ""` (string vacío) disparaba el honeypot igual que
un valor relleno. Esto importa en la práctica porque el futuro frontend de Fase 3 casi con certeza
renderizará `website` como un `<input>` controlado por React inicializado en `""` — el patrón estándar. Un
humano real que nunca toca ese campo (correcto: está oculto) seguiría enviando `website: ""` en el submit,
NO `website: undefined`. Sin este fix adicional, **toda reserva real de un cliente legítimo habría
disparado el honeypot** en cuanto existiera un frontend (éxito falso, cero fila creada) — una regresión que
habría roto el flujo de reservas completo para cualquier usuario real, más grave que el bug original de SP2
(que solo afectaba al caso raro de `website: []`/`{}`).

**Fix**: reemplazado el `JSON.stringify` único por una distinción por tipo — strings se comparan por
`trim().length` (preserva el comportamiento correcto: `""`/`"   "` → no relleno, cualquier texto real →
relleno); cualquier valor no-`undefined`/`null` que NO sea string (number, boolean, array, object) se trata
como relleno sin necesidad de serializar nada:

```ts
export function isHoneypotFilled(website: unknown): boolean {
  if (website === undefined || website === null) {
    return false;
  }
  if (typeof website === "string") {
    return website.trim().length > 0;
  }
  return true;
}
```

El doc-comment de la función se actualizó para describir esta implementación final (rama por tipo) como el
comportamiento real, conservando la explicación de por qué `String(...)` (pre-SP2) y `JSON.stringify(...)`
(SP2) eran insuficientes como nota histórica. Único archivo de lógica tocado por esta corrección:
`validation/public-booking.rules.ts` (mismo archivo que SP2, sin tocar ningún otro).

**Verificado con `curl` contra Postgres real** (mismo contenedor `core-reservas-db`, mismo tenant
`hito6-real-docker`, mismo `resourceId=d662a1a8-83d0-41ff-94f6-4f2a63b8f9e1` /
`serviceId=ddbdbc8c-855f-4689-8236-675145192d06`, slots limpios `2027-03-01T09:00–13:00Z` para evitar
solapes con datos de sesiones anteriores), repitiendo los 4 casos ya confirmados en SP2 más el caso nuevo:

1. `website: []` (teléfono `+34600600001`) → `201 {"success":true,"data":{"status":"PENDING"}}` — éxito
   falso del honeypot, igual que antes.
2. `website: {}` (teléfono `+34600600002`) → `201` idéntico, éxito falso.
3. `website` ausente del body (teléfono `+34600600003`) → `201` real, comportamiento sin cambios.
4. `website: null` (teléfono `+34600600004`) → `201` real, comportamiento sin cambios.
5. **`website: ""`** (teléfono `+34600600005`) → `201` real — el caso que esta corrección arregla. Antes de
   este fix habría producido el mismo `201` pero como éxito falso del honeypot (cero filas); con el fix, es
   una creación real.

Los 5 casos devuelven el mismo `201 {"success":true,"data":{"status":"PENDING"}}` byte a byte — la
respuesta HTTP nunca distinguió honeypot de éxito real (por diseño, F1) — así que la única forma de
verificar cuál ocurrió de verdad es el estado de la base de datos:

```sql
SELECT u."phoneNumber", b.status, b."startTime" FROM "User" u JOIN "Booking" b ON b."userId"=u.id
WHERE u."phoneNumber" IN ('+34600600001','+34600600002','+34600600003','+34600600004','+34600600005')
ORDER BY u."phoneNumber";
-- 3 filas: +34600600003, +34600600004, +34600600005 (las 3 PENDING, creación real).
-- +34600600001 y +34600600002 (array/objeto vacío): 0 filas, confirmando que el honeypot sigue
-- disparando correctamente para esos 2 casos.

SELECT count(*) FROM "User" WHERE "phoneNumber" IN ('+34600600001','+34600600002');
-- 0 -- honeypot sigue bloqueando array/objeto vacío tras este fix.

SELECT count(*) FROM "User" WHERE "phoneNumber" IN ('+34600600003','+34600600004','+34600600005');
-- 3 -- incluye +34600600005 (website: ""): creación real confirmada, YA NO dispara el honeypot.
```

Confirmado end-to-end: `website: []`/`{}` (y por extensión cualquier `number`/`boolean`) siguen disparando
el honeypot; `website` omitido, `null`, y ahora también `""` (string vacío o solo espacios) crean el
`User`/`Booking` real.

### SP3 — sin cambios

No se tocó `services/public-booking.service.ts#findOrCreatePublicUser`. Aceptado como riesgo residual de
baja severidad, mismo criterio que el hallazgo F8 ya aceptado en Hito 4.

### Comandos de calidad (re-ejecutados tras SP1/SP2)

- `npm run lint:server` (`eslint src`, workspace `apps/api`) → sin errores.
- `npm run build:server` (`tsc -p apps/api/tsconfig.json`) → sin errores.

Re-ejecutados de nuevo tras la corrección adicional de `website: ""` descrita arriba: `npm run lint:server`
y `npm run build:server` → sin errores, ambos.

### Alcance del diff de este fast-follow

`git diff --stat` (sin commitear) queda así tras SP1/SP2, sumado a lo ya existente de la implementación
original de Fase 2:
```
apps/api/CLAUDE.md                  | 47 +++++++++++++++++++++++++++++++++++++
apps/api/src/app.ts                 | 27 +++++++++++++++++++++ (pre-existente, sin tocar en este fast-follow)
apps/api/src/errors/domain-error.ts | 27 +++++++++++++++++++++ (pre-existente, sin tocar en este fast-follow)
docs/architecture.md                | 23 ++++++++++++++++++
4 files changed, 124 insertions(+)
```
`apps/api/src/validation/public-booking.rules.ts` no aparece en `git diff --stat` porque sigue siendo un
archivo nuevo sin trackear (`??` en `git status`, igual que el resto de archivos nuevos de Fase 2) — su
único cambio en este fast-follow es el fix de `isHoneypotFilled` descrito arriba, confirmado por lectura
directa del archivo. Ningún otro archivo de Fase 2 (`booking.service.ts`, `public-booking.service.ts`,
`public-booking.schema.ts`, `public-booking.controller.ts`, `public-booking-rate-limit.ts`,
`public-booking.routes.ts`), ni `package.json`, ni `prisma/`, fue tocado por este fast-follow.

La corrección adicional de `website: ""` (arriba) no cambia este alcance: sigue siendo el mismo único
archivo de lógica nuevo sin trackear, `apps/api/src/validation/public-booking.rules.ts` — ningún archivo
tracked adicional se tocó por esta corrección más allá de este propio documento.

**No se hizo commit** — pendiente del commit de cierre único del CEO para toda la Fase 2.
