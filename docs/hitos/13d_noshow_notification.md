Documento de Cierre: Hito 13d — Aviso al cliente final cuando el negocio cancela una reserva
YA `CONFIRMED` (prevención de no-show)

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 13, tarea `hito13-noshow-notification`.
Estado: Implementado y verificado contra Postgres real (`core-reservas-db`, Docker) y contra un
servidor `apps/api` real arrancado con una `RESEND_API_KEY` ficticia (los envíos se capturan por el
rechazo `401`/`validation_error` de Resend, mismo patrón de verificación honesta que `08f`/`09c`).
**No se hizo commit** (fuera de alcance del departamento `developers`, exclusivo del CEO/tracker).
Trabajado en paralelo con 3 agentes más (revisión de seguridad solo lectura, firma de copy de
Marketing sobre `booking-cancelled.template.ts`, selector de fechas futuras en `apps/web`) — ningún
archivo tocado por esta tarea se solapa con los suyos (confirmado con `git status`/`git diff` antes y
después: `booking-cancelled.template.ts` cambió por Marketing, no por esta tarea).

## 1. Problema aprobado por el founder

Hasta este hito, el `User` (cliente final) solo recibía un email en las transiciones `PENDING ->
CONFIRMED` y `PENDING -> CANCELLED` (decisión original de Hito 9, Fase A). Si el negocio cancelaba una
reserva que YA estaba `CONFIRMED` (`PATCH { status: 'CANCELLED', expectedStatus: 'CONFIRMED' }`), el
cliente no recibía ningún aviso y se quedaba con un "Confirmado" falso — riesgo real de no-show. El
founder aprobó ampliar el alcance del aviso para cubrir también `CONFIRMED -> CANCELLED`.

## 2. Resumen de lo implementado

Cero migración, cero dependencia npm nueva, cero endpoint nuevo, cero cambio en
`validation/booking.rules.ts` (la tabla de transiciones no cambia: `CONFIRMED -> CANCELLED` ya era una
transición válida desde Hito 4) ni en el mecanismo de compare-and-swap/`expectedStatus` (Hito 9, M2).

1. **Regla de disparo extraída a un módulo puro y testeado** —
   `apps/api/src/validation/booking-notification.rules.ts` (nuevo), mismo patrón "regla pura +
   test" que `booking.rules.ts#isValidStatusTransition`:
   - `isPendingResolutionNotification(expectedStatus, status)` — el alcance original de Hito 9
     (`PENDING -> CONFIRMED` / `PENDING -> CANCELLED`), byte-idéntico en comportamiento al `if` inline
     que reemplaza.
   - `isConfirmedCancellationNotification(expectedStatus, status)` — nuevo: SOLO `CONFIRMED ->
     CANCELLED`.
   - Ambos comparan siempre contra `input.expectedStatus` (el estado REAL que el compare-and-swap
     acaba de probar, nunca el valor crudo antes de comprobar), igual que el branch original.
   - `isPendingResolutionNotification` se declaró como *type predicate* de TypeScript
     (`status is Extract<BookingStatus, "CONFIRMED" | "CANCELLED">`) porque `sendBookingStatusUpdateNotification`
     exige ese tipo estrecho para `newStatus` — extraer la condición a una función normal rompía el
     estrechamiento de tipo que el `if` inline le daba gratis a TypeScript; con el *type predicate*,
     `tsc` vuelve a aceptar `input.status` en `newStatus` sin ningún `as`/cast.
2. **`booking.service.ts#updateBookingStatus`**: junto al `if` existente (ahora usando
   `isPendingResolutionNotification`), un segundo `if` (`isConfirmedCancellationNotification`) dispara
   `void notificationService.sendBookingCancelledAfterConfirmedNotification({...})` — fire-and-forget
   (`void`, nunca `await`), ids planos (`tenantId`, `bookingId`, `userId`, `contactName`, `serviceId`,
   `resourceId`, `startTime`), nunca entidades pre-cargadas — mismo razonamiento documentado en Hito 9
   (`09c` sección 5.1): esta función no tiene ninguna de esas entidades cargadas, y cargarlas aquí
   añadiría awaits al camino síncrono de la respuesta `PATCH`.
3. **`notification.service.ts#sendBookingCancelledAfterConfirmedNotification`** (función NUEVA, no una
   variante de la existente): mismo contrato best-effort/un-solo-intento/nunca-relanza que
   `sendBookingStatusUpdateNotification`. Internamente:
   - Carga `Tenant`/`Service`/`User` en paralelo (`Promise.all`) — deliberadamente sin `Resource`: la
     plantilla nueva no tiene fila "Con" (no hace falta el nombre del recurso), así que no se pide esa
     entidad de más.
   - Si falta `Tenant`/`Service`/`User`, loguea solo ids y omite el envío.
   - `contactName ?? user.name` vía `resolveBookingContactName` (mismo helper que las demás
     funciones de este módulo desde el fix de Hito 9, `09g`).
   - Si `User.email` es `null`, loguea `"no email on file ... skipping confirmed-cancellation email"`
     (solo `tenantId`/`bookingId`) y retorna sin error — mismo patrón "sin destinatario" ya usado en
     todo el proyecto.
   - Renderiza `renderBookingCancelledAfterConfirmedEmail` y llama `resendClient.emails.send` con
     `composeCustomerEnvelope({tenantName})` (remitente saneado por tenant, Hito 12 M3).
   - Captura tanto `{error}` de Resend como cualquier excepción — nunca relanza.
   - El enlace CTA reutiliza el mecanismo de `buildRejectedRecoveryPortalUrl` pero con una
     `utm_campaign` DISTINTA (`booking_confirmed_cancelled_recovery` en vez de
     `booking_rejected_recovery`) — nueva función local `buildConfirmedCancelledRecoveryPortalUrl`,
     mismo `PORTAL_BASE_URL` ya existente, sin variable de entorno nueva.
4. **Plantilla nueva** — `apps/api/src/infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts`
   (`renderBookingCancelledAfterConfirmedEmail({tenantName, serviceName, customerName, startTime,
   timezone, portalUrl})`). **`booking-cancelled.template.ts` NO se tocó** (lo estaba editando
   Marketing en paralelo, ver sección 6 más abajo). Mismo patrón visual que el resto de plantillas
   (header oscuro con `tenant.name`, tabla Servicio/Hora, footer, `escapeHtml` en todo valor
   interpolado, `formatBookingStartTime` compartido, botón CTA neutro `#111827`, nunca rojo).
   - Asunto: `"Tu cita en {tenant.name} ha sido cancelada"`.
   - Cuerpo: nunca dice "no hemos podido confirmar tu solicitud" (esa frase es exclusiva del rechazo
     de una reserva `PENDING`, ya cubierto por el otro flujo) — dice explícitamente que la cita "ya
     estaba confirmada" y "ha sido cancelada". No culpa al cliente ni inventa un motivo de la
     cancelación (sin frases como "el negocio no tiene disponibilidad", que sí usa el otro template
     para el caso de rechazo). CTA para buscar otro horario, igual de honesto que el resto del sistema
     sobre el verbo "solicitar" (disciplina léxica de `08c` sección 3).
   - **COPY SIN FIRMA DE MARKETING** — marcado así en el comentario de cabecera del archivo y en este
     documento. A diferencia de `booking-confirmed`/`booking-cancelled` (copy exacto y aprobado de
     `09b`), este texto es nuevo y no pasó por revisión de Marketing.
5. **Tests `node:test` nuevos**:
   - `apps/api/src/validation/booking-notification.rules.test.ts` — cubre las 16 combinaciones
     `(expectedStatus, status)` de los 4 valores de `BookingStatus` para AMBOS predicados (bucle
     exhaustivo, no solo los casos felices) más un test dedicado a que nunca disparen los dos a la vez
     para la misma transición.
   - `email-templates.test.ts` ampliado con un `describe` para la plantilla nueva: contenido, tenant
     name en asunto/header/footer, fecha local legible, botón nunca rojo, escapado de HTML/XSS, Y una
     aserción explícita de que el HTML/asunto NUNCA contienen la frase de rechazo `"No hemos podido
     confirmar"`.

## 3. Verificación (Postgres real + servidor real)

Servidor `apps/api` arrancado en un puerto propio (`4013`, para no chocar con los otros 3 agentes en
paralelo) contra `core-reservas-db` (Postgres 16 en Docker, `healthy` durante toda la prueba), con
`RESEND_API_KEY="re_dev_fake_hito13_verify"` (ficticia, deliberada — captura el envío por el rechazo
`401`/`validation_error` de Resend, nunca por un envío real). Tenant nuevo creado para esta prueba
(`hito13-noshow-verify`, `id=7fa47111-731b-4348-8307-1ab3f3063d0e`, no se tocó ningún dato existente),
un `Operator` `TENANT_ADMIN`, un `Resource`, un `Service`, y dos `User` (uno con `email`, uno sin —
vía `PATCH /api/users/:id`, ya que `createUserSchema` sigue sin campo `email` por diseño, `09c`
decisión 5).

### 3.1 Build, tipos y lint

```bash
npx tsc --noEmit -p apps/api/tsconfig.json   # sin salida — limpio
npm run lint:server                          # eslint src (apps/api) — sin salida — limpio
npm run build:server                         # tsc -p apps/api/tsconfig.json — sin salida — limpio
```

### 3.2 Tests `node:test` (nuevos + suite completa de `apps/api`, sin regresión)

```bash
TZ=UTC npx tsx --tsconfig apps/web/tsconfig.json --test "apps/api/src/**/*.test.ts"
# ℹ tests 154
# ℹ suites 30
# ℹ pass 154
# ℹ fail 0
```

Incluye los 8 tests nuevos de `booking-notification.rules.test.ts` y los 6 nuevos de
`email-templates.test.ts` (describe `booking-cancelled-after-confirmed`). Los 140 tests
preexistentes (incluidos los de `email-templates.test.ts` para `booking-confirmed`/`booking-cancelled`/
`new-booking-pending`, y los de `booking-advance`/`business-hours`/rate-limits/`email-identity`/etc.)
siguen en verde sin ningún ajuste — cero regresión.

### 3.3 Escenario principal: `PENDING -> CONFIRMED -> CANCELLED` (el negocio cancela una reserva ya
confirmada) — dispara el email NUEVO, contenido correcto

Booking `754ec29f-a5ae-4d55-a511-afd2d1327512`, usuario CON email:

```bash
PATCH /api/bookings/754ec29f-... {"status":"CONFIRMED","expectedStatus":"PENDING"}
-> 200, status pasa a CONFIRMED
PATCH /api/bookings/754ec29f-... {"status":"CANCELLED","expectedStatus":"CONFIRMED"}
-> 200, status pasa a CANCELLED
```

Log del servidor (`/tmp/hito13-api.log`, sin PII, solo `tenantId`/`bookingId`):

```
[notification] Resend rejected booking-status-update (CONFIRMED) email for tenantId=7fa47111-..., bookingId=754ec29f-...: validation_error — API key is invalid
[notification] Resend rejected confirmed-cancellation email for tenantId=7fa47111-..., bookingId=754ec29f-...: validation_error — API key is invalid
```

Lectura honesta: la `RESEND_API_KEY` ficticia produce un rechazo de AUTENTICACIÓN (`401`), no un envío
real — pero confirma que el código SÍ llama a la API real de Resend con la función nueva
(`confirmed-cancellation`) exactamente en esta transición, y solo en esta. Verificado en Postgres tras
la carrera de escritura: `status = CANCELLED` para este booking.

**Contenido de la plantilla nueva** (renderizado directo, sin pasar por Resend, mismo patrón que `09c`
sección 6.8; script temporal borrado tras la prueba, confirmado con `git status`):

```
SUBJECT: Tu cita en Hito13 Verify ha sido cancelada
CONTAINS_REJECTION_COPY ("No hemos podido confirmar"): false
```

HTML completo (extracto relevante — cuerpo, tabla, CTA):

```html
<h1 ...>Tu cita en Hito13 Verify ha sido cancelada</h1>
<p ...>
  Hola Cliente Con Email H13,<br /><br />
  Te avisamos de que tu cita en Hito13 Verify, que ya estaba confirmada, ha sido cancelada:
</p>
<table>...Servicio: Servicio Verificacion / Hora: lunes, 5 de octubre de 2026 a las 12:00...</table>
<p ...>
  Ya no tienes que acudir a esta cita. Si quieres, puedes elegir otro horario en Hito13 Verify ahora
  mismo: solo necesitas tu nombre y tu teléfono.
</p>
<a href="http://localhost:3000/hito13-noshow-verify?utm_source=email&amp;utm_medium=transactional&amp;utm_campaign=booking_confirmed_cancelled_recovery">
  Buscar otro horario en Hito13 Verify
</a>
```

Confirmado: el texto de rechazo de `PENDING` ("no hemos podido confirmar tu solicitud") NO aparece en
ningún punto del asunto ni del HTML; la cita se presenta como algo que SÍ estuvo confirmado, sin culpar
al cliente ni inventar un motivo.

### 3.4 Sin `User.email` — no se intenta enviar, sin error, sin PII

Booking `24f8f9d0-ff39-4c57-a0af-4dd70e42a6cf`, usuario SIN email, misma secuencia
`PENDING -> CONFIRMED -> CANCELLED`:

```bash
PATCH /api/bookings/24f8f9d0-... {"status":"CONFIRMED","expectedStatus":"PENDING"}   -> 200
PATCH /api/bookings/24f8f9d0-... {"status":"CANCELLED","expectedStatus":"CONFIRMED"} -> 200
```

Log:

```
[notification] no email on file for tenantId=7fa47111-..., bookingId=24f8f9d0-... — skipping status-update email
[notification] no email on file for tenantId=7fa47111-..., bookingId=24f8f9d0-... — skipping confirmed-cancellation email
```

Sin excepción, sin intento de llamada a Resend para ninguna de las dos transiciones, solo
`tenantId`/`bookingId` en el log (nunca teléfono/nombre/email en texto plano).

### 3.5 Regresión — `PENDING -> CONFIRMED` y `PENDING -> CANCELLED` siguen disparando EXACTAMENTE lo
mismo que antes

Booking `712c00cb-...` (`PENDING -> CONFIRMED`, usuario con email):

```bash
PATCH /api/bookings/712c00cb-... {"status":"CONFIRMED","expectedStatus":"PENDING"} -> 200
```

Log: `[notification] Resend rejected booking-status-update (CONFIRMED) email for tenantId=7fa47111-..., bookingId=712c00cb-...` —
misma línea/función (`sendBookingStatusUpdateNotification`, con `newStatus=CONFIRMED`) que documenta
`09c` sección 6.3. Ninguna línea `confirmed-cancellation` para este booking (nunca se movió a
`CONFIRMED -> CANCELLED`).

Booking `a0bcea17-...` (`PENDING -> CANCELLED`, usuario con email):

```bash
PATCH /api/bookings/a0bcea17-... {"status":"CANCELLED","expectedStatus":"PENDING"} -> 200
```

Log: `[notification] Resend rejected booking-status-update (CANCELLED) email for tenantId=7fa47111-..., bookingId=a0bcea17-...` —
misma función/rama que documenta `09c` sección 6.4 (ahí sin email; aquí con email, mismo resultado de
"intenta enviar"). Confirma que el branch original (`isPendingResolutionNotification`, ahora extraído a
`booking-notification.rules.ts`) sigue disparando para `PENDING -> CANCELLED` sin ningún cambio de
comportamiento tras la refactorización.

### 3.6 `CONFIRMED -> COMPLETED` — sigue sin disparar NADA (ninguna de las dos funciones)

Booking `0269f195-...`: `PENDING -> CONFIRMED` (dispara `booking-status-update (CONFIRMED)`, esperado)
y a continuación `CONFIRMED -> COMPLETED`:

```bash
PATCH /api/bookings/0269f195-... {"status":"CONFIRMED","expectedStatus":"PENDING"}  -> 200
PATCH /api/bookings/0269f195-... {"status":"COMPLETED","expectedStatus":"CONFIRMED"} -> 200
```

Log: ninguna línea `[notification]` nueva tras el segundo `PATCH` (verificado con margen de varios
segundos, mismo método que `09c` sección 6.5) — `isConfirmedCancellationNotification` exige
`status === CANCELLED`, así que `CONFIRMED -> COMPLETED` no dispara ninguna de las dos funciones.

### 3.7 Estado final en Postgres (los 5 bookings de la prueba)

```
                  id                  |  status
--------------------------------------+-----------
 754ec29f-a5ae-4d55-a511-afd2d1327512 | CANCELLED   (escenario principal)
 24f8f9d0-ff39-4c57-a0af-4dd70e42a6cf | CANCELLED   (sin email)
 712c00cb-ffcd-4493-93d9-de4682ba5f4c | CONFIRMED   (regresión PENDING->CONFIRMED)
 a0bcea17-aaaa-4ea4-8fa1-a0c3d7a79a29 | CANCELLED   (regresión PENDING->CANCELLED)
 0269f195-54f5-4284-b7f6-8228a9a4f77b | COMPLETED   (CONFIRMED->COMPLETED, nunca notifica)
```

### 3.8 Ausencia de PII/secretos en los logs

```bash
grep -niE "\+346|cliente\.h13@example\.test|Cliente Con Email|Cliente Sin Email|re_dev_fake" /tmp/hito13-api.log
# NO PII / SECRETS FOUND IN LOG
```

Servidor de verificación detenido al terminar (`kill` sobre el proceso en el puerto `4013`); no queda
ningún proceso de esta tarea corriendo.

## 4. Decisiones y desviaciones declaradas

1. **Nueva función, no una variante inline de la existente** —
   `sendBookingCancelledAfterConfirmedNotification` es una función separada de
   `sendBookingStatusUpdateNotification` (que mantiene su firma/comportamiento intactos), no un
   `newStatus` adicional en la existente. Motivo: la existente ya tiene una firma pública
   (`BookingStatusUpdateNotificationInput`) con `newStatus: Extract<BookingStatus, "CONFIRMED" |
   "CANCELLED">` documentada como "solo se llama para `PENDING -> {CONFIRMED,CANCELLED}`" — forzar el
   caso nuevo dentro de esa función habría exigido o bien romper esa garantía documentada, o bien un
   parámetro adicional que distinguiera "vengo de PENDING" vs "vengo de CONFIRMED" además de
   `newStatus`, lo cual es más confuso que dos funciones con nombre explícito. El encargo explícitamente
   dejaba abierta esta elección ("nueva función o variante clara").
2. **Regla de disparo extraída a `validation/booking-notification.rules.ts`** en vez de dejar los dos
   `if` inline en `booking.service.ts` (como estaba el original de Hito 9) — no pedido explícitamente
   por el encargo, pero es el único modo de cumplir el requisito "tests `node:test` para la lógica
   nueva (qué transiciones disparan qué, y que las demás no cambian)" sin acoplar el test a Prisma/Resend
   reales, siguiendo el patrón ya establecido en el propio repo (`booking.rules.ts`,
   `booking-contact-name.rules.ts`, `booking-advance.rules.ts`, `business-hours.rules.ts`: regla pura +
   test dedicado, reutilizada por el servicio). Efecto colateral positivo: el branch original de Hito 9
   ahora también está cubierto por un test unitario exhaustivo (antes solo estaba verificado
   manualmente contra Postgres real en `09c`).
3. **`sendBookingCancelledAfterConfirmedNotification` no carga `Resource`** — a diferencia de
   `sendBookingStatusUpdateNotification`, que sí lo hace para decidir la fila "Con" condicional del
   email de confirmación. La plantilla nueva no tiene esa fila (no fue pedida, y el copy de referencia
   del encargo tampoco la sugiere), así que cargar el `Resource` habría sido una query de más sin uso.
   El campo `resourceId` sigue viajando en el input de la función (mismo shape que el branch hermano,
   por si una futura revisión decide añadir esa fila) pero no se usa todavía.
4. **`utm_campaign` distinta para el enlace de recuperación** (`booking_confirmed_cancelled_recovery`
   vs. `booking_rejected_recovery` de Hito 9) — no pedido explícitamente, pero evita que ambos flujos
   de recuperación (uno desde una solicitud nunca aceptada, otro desde una cita cancelada tras estar
   confirmada) queden mezclados bajo la misma campaña si algún día se instrumenta la métrica que `09b`
   sección 6 ya proponía para el otro flujo. Mismo `PORTAL_BASE_URL`, sin variable de entorno nueva.
5. **`isPendingResolutionNotification` declarada como *type predicate*** (`status is Extract<...>`) —
   necesario para que `tsc` siguiera aceptando `input.status` como `newStatus` en la llamada existente a
   `sendBookingStatusUpdateNotification` tras extraer la condición a una función; sin el *type predicate*
   TypeScript perdía el estrechamiento de tipo que el `if` inline daba gratis y `npx tsc --noEmit`
   fallaba (`TS2322`). Verificado limpio tras el cambio (sección 3.1).

## 5. `git diff --stat`

```
 apps/api/CLAUDE.md                                                              |  46 ++++++++
 apps/api/src/infrastructure/email/templates/email-templates.test.ts             |  49 +++++++++
 apps/api/src/services/booking.service.ts                                        |  44 ++++++--
 apps/api/src/services/notification.service.ts                                   | 117 +++++++++++++++++++++
 4 files changed, ~256 insertions(+), 6 deletions(-)

 Archivos nuevos (no en el diff --stat de arriba):
 apps/api/src/infrastructure/email/templates/booking-cancelled-after-confirmed.template.ts
 apps/api/src/validation/booking-notification.rules.ts
 apps/api/src/validation/booking-notification.rules.test.ts
 docs/hitos/13d_noshow_notification.md (este documento)
```

Nota: `apps/api/src/infrastructure/email/templates/booking-cancelled.template.ts` aparece modificado en
`git status` durante esta sesión — es el trabajo EN PARALELO de Marketing (`docs/hitos/13b_copy_signoff.md`,
firma de copy sobre ese mismo archivo), no de esta tarea. Confirmado con `git diff` antes de escribir este
documento: cero líneas de esta tarea tocan ese archivo, tal como exigía el encargo.

## 6. Pendiente / fuera de alcance

- **Entrega real de un email al buzón del `User`** — sigue bloqueada por el mismo límite de modo sandbox de
  Resend sin dominio verificado ya documentado en `08f`/`09c` (aquí, además, se usó una `RESEND_API_KEY`
  deliberadamente ficticia, así que ni siquiera se intentó autenticar contra la cuenta real). Requiere la
  misma decisión del founder (verificar dominio o autorizar una prueba a su propia dirección).
- **Firma de Marketing sobre el copy nuevo** — la plantilla `booking-cancelled-after-confirmed.template.ts`
  está marcada "SIN FIRMA DE MARKETING" en su comentario de cabecera y en este documento; no se coordinó con
  la tarea paralela de Marketing (que en esta sesión firmaba `booking-cancelled.template.ts`, un archivo
  distinto).
- **Métrica de recuperación para este nuevo flujo** (equivalente a la de `09b` sección 6 para el rechazo de
  `PENDING`) — el UTM ya está listo (`booking_confirmed_cancelled_recovery`), pero la query/reporte en sí no
  se construyó (no pedido en esta tarea).
- **Segunda pasada de `appsec-review` sobre este diff** — no ejecutada en esta sesión (mandato explícito de
  implementación + verificación funcional; además, otro agente en paralelo estaba haciendo una revisión de
  seguridad de solo lectura sobre el estado general del repo, no específicamente sobre este diff).
