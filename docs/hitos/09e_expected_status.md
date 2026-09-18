# Documento de Cierre: Hito 9 — `expectedStatus` obligatorio en `PATCH /api/bookings/:id`

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Tarea del tracker: `hito9-fase-b-expected-status` (iniciada por el CEO).
Estado: Implementado y verificado contra Postgres real (Docker, `core-reservas-db`), API real
(`tsx watch`, puerto 4000) y frontend real (`next start` de la build de producción, puerto 3000) con
Chrome headless. **No se hizo `git add` ni commit** (lo hace el CEO).
Aprobación: cambio de backend aprobado EXPLÍCITAMENTE por el founder (contrato del `PATCH`). Ninguno
de los gates 4.1-4.4 se activó: cero migración, cero dependencias en `package.json`, cero cambios en
auth/middleware, cero endpoints nuevos.

## 1. Resumen

Riesgo detectado en la Fase B: "Rechazar" sobre una tarjeta obsoleta podía cancelar una cita que otro
operador ya había confirmado, porque el compare-and-swap de `booking.repository.ts#updateStatus`
(Fase A) comparaba contra el estado que el SERVIDOR acababa de leer, no contra el que vio la UI.

Ahora `PATCH /api/bookings/:id` exige `{ status, expectedStatus }` (ambos obligatorios,
`.strict()`). `expectedStatus` = el estado que la UI mostraba al decidir el operador. Orden de
comprobaciones en `booking.service.ts#updateBookingStatus`, todas antes de escribir:

1. La reserva existe en el tenant -> si no, `404` (uniforme, sin cambios).
2. `expectedStatus === estado real` -> si no, `409 CONFLICT` con mensaje que nombra el estado real:
   `Booking '<id>' is not in status '<expected>' — it is currently '<real>'. Another operator likely already acted on it.`
   Sin escritura y sin email.
3. `expectedStatus -> status` es válido según `booking.rules.ts` (tabla NO modificada) -> si no,
   `409 "Invalid status transition: '<expected>' -> '<status>'."` (mismo error de dominio de siempre).
4. Escritura atómica: `updateMany WHERE id AND status = expectedStatus`. Si `count === 0` (perdió la
   carrera lectura/escritura) -> `409`, releyendo la fila para nombrar el estado real en el mensaje.

La notificación Resend al cliente final sigue disparándose SOLO tras `PENDING -> CONFIRMED` /
`PENDING -> CANCELLED` exitosas (alcance de Fase A intacto; ahora la condición se evalúa contra
`expectedStatus`, que el CAS acaba de probar que era el estado real).

## 2. Archivos tocados

Backend (`apps/api/src`):
- `schemas/booking.schema.ts` — `updateBookingSchema` añade `expectedStatus: z.enum(BookingStatus)`
  obligatorio; sigue `.strict()`; doc actualizado.
- `services/booking.service.ts` — `updateBookingStatus` reescrito (pasos 1-4 de arriba), nuevo helper
  privado `staleStatusMessage`, JSDoc con `@param/@returns/@throws`.
- `repositories/booking.repository.ts` — `updateStatus(id, expectedStatus, newStatus)`: mismo
  `updateMany` atómico; el parámetro pasa a llamarse `expectedStatus` y el JSDoc explica la nueva base.
- `controllers/booking.controller.ts` — solo comentario JSDoc del handler.
- `validation/booking.rules.ts` — SIN CAMBIOS (cero líneas).

Frontend (`apps/web`):
- `app/(dashboard)/page.tsx` — `handleTransition` envía `{ status: nextStatus, expectedStatus: booking.status }`
  (tipado con `BookingStatusUpdatePayload`); comportamiento en `409` intacto.
- `types/booking.ts` — nuevo `BookingStatusUpdatePayload`.

Docs: `apps/api/CLAUDE.md`, `apps/web/CLAUDE.md`, `docs/architecture.md`, este documento.

### Auditoría de llamadores del `PATCH` de estado de `Booking` (grep sobre `apps/` y `packages/`)

`grep -rniE "PATCH|apiPatch|/api/bookings" apps/web packages --include='*.ts' --include='*.tsx'`:
el ÚNICO llamador de `PATCH /api/bookings/:id` es `app/(dashboard)/page.tsx#handleTransition`. Agenda
(`booking-agenda-view.tsx`), HoverCard del Calendario (`booking-calendar-view.tsx`) y
`hooks/use-booking-transition.ts` reciben ese handler por props y no llaman a `apiPatch`.
`booking-form-dialog.tsx` solo hace `POST /api/bookings`; `clients/*` solo `PATCH /api/users/:id`;
`pending-bookings-context.tsx` solo `GET`. No existe ningún otro cliente del endpoint en el repo
(no hay bot que lo invoque; `packages/types` no define el DTO).

## 3. Decisiones y desviaciones

- **Orden estale-antes-que-transición.** Si `expectedStatus` es obsoleto Y además
  `expectedStatus -> status` es inválido, se responde el `409` de "obsoleto" (nombra el estado real):
  es la información que el cliente necesita para re-sincronizar. Solo si `expectedStatus` coincide con
  la realidad se evalúa la tabla de transiciones.
- **Re-lectura en la rama de carrera.** Cuando el CAS pierde, el servicio hace un `findById`
  adicional solo para nombrar el estado real en el mensaje (no en el camino feliz). Best-effort: si la
  fila desapareciera, mensaje genérico.
- **Mismo código de error (`409 CONFLICT`)** para estado obsoleto, transición inválida y carrera
  perdida, como pidió el founder ("mismo error de dominio ya usado"); solo el mensaje los distingue.
  El frontend ya trataba todo `409` igual (re-lee y muestra el estado real).
- **Sin retrocompatibilidad:** un cliente que no envíe `expectedStatus` recibe `400`. Es lo pedido; el
  único cliente en el repo ya está actualizado.
- **Frontend:** `expectedStatus` se toma de `booking.status` de la fila renderizada, NUNCA de una
  re-lectura previa al envío (anularía la protección). Documentado en JSDoc y en `apps/web/CLAUDE.md`.
- **Dev servers previos:** al empezar había un `next dev` (3000) y un `tsx watch` (4000) heredados de
  la sesión anterior; se detuvieron para poder hacer `build:client` sin pisar `.next` y tener logs
  controlados. Postgres (`core-reservas-db`) ya estaba levantado (healthy) y se DEJÓ como estaba
  (no lo arranqué yo; apagarlo afectaría a otros trabajos).

## 4. Verificación (salida real)

Datos de prueba: tenant nuevo `hito9e-verify` (`id=fcf4b1a7-5a88-44d4-930e-b65efa33470c`), dos
`Operator` `TENANT_ADMIN` (`op-a@`/`op-b@verify.test`, para simular "otro operador"), un `Resource`,
un `Service` y un `User` SIN email (así ninguna prueba dispara un envío real a Resend; el log
`no email on file` prueba que la notificación SE INVOCÓ). Reservas creadas por el endpoint
autenticado `POST /api/bookings` (sin tocar el rate limit del portal). Logs sin PII ni secretos.
Scripts fuera del repo (scratchpad de la sesión).

### (a) PATCH sin `expectedStatus` -> 400

```
a1 body {status:CONFIRMED}: HTTP 400 {"success": false, "error": {"code": "VALIDATION_ERROR", "message": "Invalid request body: expectedStatus: expectedStatus is required and must be one of PENDING, CONFIRMED, CANCELLED, COMPLETED."}}
a2 expectedStatus invalido: HTTP 400 {... "expectedStatus is required and must be one of PENDING, CONFIRMED, CANCELLED, COMPLETED."}
a3 body vacio: HTTP 400 {... "status: status must be one of ...; expectedStatus: expectedStatus is required ..."}
a4 campo extra (strict): HTTP 400 {... "Invalid request body: (body): Unrecognized key: \"x\""}
   estado tras (a): PENDING | lineas notification: []
```

### (b) `expectedStatus` correcto -> 200

```
b PENDING->CONFIRMED expected=PENDING: HTTP 200 {"success": true, "data": {"id": "5aea6150-...", ..., "status": "CONFIRMED", ...}}
   estado tras (b): CONFIRMED | lineas notification: ['[notification] no email on file for tenantId=fcf4b1a7-..., bookingId=5aea6150-... — skipping status-update email']
```

### (c) `expectedStatus` obsoleto -> 409, la reserva sigue en CONFIRMED, sin email

```
c0 operador B confirma: HTTP 200 {... "status": "CONFIRMED" ...}
c1 operador A 'Rechazar' con tarjeta obsoleta (CANCELLED, expected=PENDING): HTTP 409 {"success": false, "error": {"code": "CONFLICT", "message": "Booking '664a82f2-fe0e-4d6f-8df2-160e6697f6e3' is not in status 'PENDING' — it is currently 'CONFIRMED'. Another operator likely already acted on it."}}
   estado tras (c): CONFIRMED | lineas notification tras c1: []
```

Sin email: tras c1 no aparece NINGUNA línea `[notification]` en el log (en (b) sí aparecía una al
invocarse la notificación), es decir, `sendBookingStatusUpdateNotification` no se llamó.

### (d) Dos PATCH simultáneos con el mismo `expectedStatus` -> uno 200, el otro 409

Barrera de 2 hilos, 3 rondas (A->CONFIRMED vs B->CANCELLED, ambos `expectedStatus=PENDING`):

```
d0 B->CANCELLED: HTTP 200 ...   d0 A->CONFIRMED: HTTP 409 ... currently 'CANCELLED' ...   estado final CANCELLED | notification: 1
d1 B->CANCELLED: HTTP 200 ...   d1 A->CONFIRMED: HTTP 409 ... currently 'CANCELLED' ...   estado final CANCELLED | notification: 1
d2 B->CANCELLED: HTTP 200 ...   d2 A->CONFIRMED: HTTP 409 ... currently 'CANCELLED' ...   estado final CANCELLED | notification: 1
```

Con 10 hilos simultáneos por HTTP (3 rondas):

```
ronda 0: codigos={200: 1, 409: 9} estado final=CONFIRMED lineas notification=1
ronda 1: codigos={409: 9, 200: 1} estado final=CONFIRMED lineas notification=1
ronda 2: codigos={409: 9, 200: 1} estado final=CANCELLED lineas notification=1
```

Como por HTTP no se puede garantizar que la pérdida ocurra en la rama del CAS (y no en el
pre-chequeo del paso 2), se probó además la atomicidad del CAS directamente: script temporal (ya
borrado) con 10 `bookingRepository.updateStatus(id, PENDING, ...)` concurrentes (`Promise.all`)
sobre una misma reserva PENDING:

```
repo-level CAS, 10 concurrent updateStatus(expected=PENDING): winners: 1 | losers(null): 9
```

### (e) `expectedStatus` válido, transición inválida -> error de dominio, sin escribir

```
e1 PENDING->COMPLETED expected=PENDING: HTTP 409 {... "Invalid status transition: 'PENDING' -> 'COMPLETED'."}
e2 PENDING->PENDING expected=PENDING: HTTP 409 {... "Invalid status transition: 'PENDING' -> 'PENDING'."}
   estado tras e1/e2: PENDING
e3 CANCELLED->CONFIRMED expected=CANCELLED: HTTP 409 {... "Invalid status transition: 'CANCELLED' -> 'CONFIRMED'."}
   estado tras e3: CANCELLED
```

Extra: `CONFIRMED -> CANCELLED` con `expectedStatus=CONFIRMED` -> `HTTP 200`, y 0 líneas `[notification]`
(no notifica, alcance de Fase A intacto). Id inexistente -> `404 NOT_FOUND`.

### (f) Tipos, lint y builds

```
(apps/api) npx tsc --noEmit      -> exit 0, sin salida
(apps/api) npx eslint src        -> exit 0, sin salida
(apps/web) npx tsc --noEmit      -> exit 0, sin salida
(apps/web) npx eslint .          -> exit 0, sin salida
npm run build:server             -> tsc -p tsconfig.json, exit 0
npm run lint:server / lint:client -> exit 0
npm run build:client             -> "✓ Compiled successfully", "Finished TypeScript", 10/10 páginas, exit 0
```

### (g) Recorrido de UI real (Chrome headless, Playwright fuera del repo, `next start` + API real)

Agenda con 3 PENDING de hoy. Peticiones `PATCH` capturadas por el navegador:

```
Rechazar (armado 2 clics "Sí, rechazar") -> PATCH /api/bookings/d2388275-... body {"status":"CANCELLED","expectedStatus":"PENDING"} -> 200
Confirmar                                 -> PATCH /api/bookings/895dfe64-... body {"status":"CONFIRMED","expectedStatus":"PENDING"} -> 200
```

Tarjeta obsoleta: mientras la UI seguía mostrando la 3.ª como Pendiente, el operador B la confirmó
por API (200); luego, en la UI, Rechazar + "Sí, rechazar":

```
PATCH /api/bookings/ef8f227e-... body {"status":"CANCELLED","expectedStatus":"PENDING"} -> 409
texto de alerta: "Otra persona ya gestionó esta reserva: ahora figura como «Confirmada». No se aplicó tu cambio."
estado real de la 3a en backend: CONFIRMED
```

La tarjeta pasó a "Confirmada" en pantalla, sin toast, y el KPI/badge se resincronizaron
(captura revisada manualmente).

## 5. `git diff --stat`

`git diff --stat` del working tree completo (incluye los cambios SIN commitear de la Fase B previa,
que no son de esta tarea). Archivos de ESTA tarea: los 4 de `apps/api/src` (sus filas son íntegramente
de esta tarea), y `apps/web/app/(dashboard)/page.tsx` + `apps/web/types/booking.ts` (aquí mezclados
con Fase B; los cambios propios son ~+9 líneas y +14 líneas respectivamente) + los 3 archivos de docs.

```
 apps/api/CLAUDE.md                                 |  24 +-
 apps/api/src/controllers/booking.controller.ts     |   9 +-
 apps/api/src/repositories/booking.repository.ts    |  41 +--
 apps/api/src/schemas/booking.schema.ts             |  21 +-
 apps/api/src/services/booking.service.ts           |  75 +++--
 apps/web/CLAUDE.md                                 |  55 ++++   (Fase B + esta tarea)
 apps/web/app/(dashboard)/page.tsx                  | 226 +++++++++--   (Fase B + esta tarea)
 apps/web/types/booking.ts                          |  36 +++   (Fase B + esta tarea)
 docs/architecture.md                               |  28 +-   (Fase B + esta tarea)
 (+ docs/hitos/09e_expected_status.md nuevo, sin trackear)
```

## 6. NO verificado / pendientes

- **HoverCard del Calendario no ejercitado en el navegador.** Comparte `handleTransition` con la
  Agenda (único llamador, verificado por grep y por tipos), pero el recorrido de UI solo cubrió la
  Agenda (además Radix HoverCard solo abre con puntero real).
- **Camino real de envío del email** (Resend) no re-probado: las pruebas usan un `User` sin email; se
  verificó que la notificación se invoca o no se invoca (log `no email on file`), no la entrega. La
  entrega real sigue heredando el estado de `docs/hitos/09c_fase_a_backend.md` §6 (bloqueada por la
  restricción de cuenta de prueba de Resend).
- **Rama "CAS perdido" del servicio por HTTP** (paso 4) no se pudo forzar de forma determinista; se
  cubrió a nivel de repositorio (10 concurrentes -> 1 ganador) y el resultado HTTP concurrente (un 200,
  el resto 409) es consistente, pero por HTTP la derrota pudo ocurrir en el paso 2.
- No hay tests automatizados en el repo (mismo estado que hitos anteriores); todo lo anterior es
  reproducible con los comandos de arriba pero los scripts de verificación no se commitean.
- Datos de prueba (tenant `hito9e-verify`, sus operadores y reservas) quedan en la BD local de
  desarrollo; borrarlos requiere aprobación de la puerta 4.1 y no se hizo.
- Postgres sigue levantado (ya lo estaba); API y web fueron apagados (`lsof` sin listeners en 3000/4000).
