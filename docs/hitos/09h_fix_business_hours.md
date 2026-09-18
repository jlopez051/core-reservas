Documento de Cierre: Hito 9 (fix) — horario de apertura (`Tenant.businessHours`)

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Tarea del tracker: `hito9-fix-business-hours`
Estado: implementado y verificado contra Postgres real (Docker `core-reservas-db`), API real y navegador real
(Playwright, fuera del repo). **No se hizo commit ni `git add`** (fuera del alcance del departamento).

## 1. Resumen

Regla de negocio aprobada explícitamente por el founder:

1. `POST /api/public/tenants/:slug/bookings` (portal público) RECHAZA toda solicitud cuyo intervalo
   `[startTime, endTime)` no quede DENTRO del horario de apertura del tenant (`Tenant.businessHours`), evaluado en
   `Tenant.timezone` (IANA). `endTime = startTime + Service.durationMin`.
2. El dashboard interno (`POST /api/bookings`, autenticado) NO rechaza: un Operator puede crear fuera de horario,
   pero la UI muestra un aviso ("Volver" / "Crear de todas formas") ANTES de crear.

Cero migraciones, dependencias, endpoints nuevos ni cambios de auth/middleware/honeypot/rate limits/tabla de
transiciones/`expectedStatus`/`contactName`.

## 2. Cambios

### Backend (`apps/api/src`)

- `validation/business-hours.rules.ts` (nuevo, puro, `Intl`, sin dependencias):
  `checkWithinBusinessHours(businessHours, timeZone, start, end)` -> `{ within: true }` o
  `{ within: false, reason, weekday?, window? }`. Nunca lanza: todo lo inutilizable falla cerrado.
- `validation/business-hours.rules.test.ts` (nuevo): 19 casos.
- `errors/domain-error.ts`: nueva subclase `OutsideBusinessHoursError` (`400`, código `OUTSIDE_BUSINESS_HOURS`).
  Cero líneas de las clases existentes tocadas.
- `services/public-booking.service.ts#createPublicBooking`: la validación corre tras el `Service` lookup (necesario
  para derivar `endTime`) y ANTES de `findOrCreatePublicUser` y de los topes `PENDING`/24h. `endTime` se calcula
  una vez, antes, y se reutiliza en `createBooking`.

### Semántica (réplica EXACTA de `apps/web/lib/business-hours.ts`)

| Caso | Resultado |
|---|---|
| Día ausente, `null`, malformado, o ventana con `close <= open` (nocturna) | CERRADO (`CLOSED_DAY`) |
| Día elegido por | weekday LOCAL de `start` en `Tenant.timezone` |
| Dentro | `start >= open` Y `end <= close` (cierre inclusivo para el FIN, igual que `start + duración <= close` del portal), en la MISMA fecha local |
| Cruza medianoche local | rechazo (`CROSSES_MIDNIGHT`), aunque una ventana de 00:00-23:59 lo "contuviera" |
| `businessHours` sin ninguna ventana utilizable (`{}`, `null`, todos `null`, no-objeto) | **SIEMPRE rechazado** (`NO_BUSINESS_HOURS`) |
| `Tenant.timezone` inválida (es texto libre en BD) | falla cerrado (`INVALID_TIMEZONE`) |
| `end <= start` o fecha inválida | `INVALID_INTERVAL` |

**Consecuencia explícita: un tenant sin `businessHours` pasa a ser "siempre rechazado" en el portal.** Es coherente
con lo que el portal ya hacía (su rejilla queda vacía para ese tenant, así que nunca ofrecía huecos), pero antes
un `curl` directo sí podía crear la reserva y ahora no. Verificado con un tenant de prueba con `businessHours: {}`.
Un tenant así puede seguir recibiendo reservas creadas por Operators desde el dashboard.

DST: cada instante se convierte a su lectura de reloj en la zona con `Intl`; 09:00-18:00 significa 09:00-18:00 local a
ambos lados de un cambio de hora (probado el día del cambio en primavera y otoño). En la hora repetida de otoño se
juzga por lo que muestra el reloj; en la hora saltada de primavera no existe ningún instante.

### Por qué `400` y no `409`/`422`

`domain-error.ts` documenta `400` como "el input viola una regla de negocio validada en la capa de servicio"; `409`
se usa cuando lo que bloquea es ESTADO ajeno (solape, tope de pendientes) y una solicitud igual podría funcionar
más tarde. Aquí reintentar el mismo `startTime` nunca funciona, es la solicitud la que está mal. `422` no se usa en
ningún sitio del repo y el cliente (`api-client.ts`) discrimina por `code`, no por status. Código propio (no
`VALIDATION_ERROR`) porque el portal ya mapea `VALIDATION_ERROR` a "Ese horario ya ha pasado" y necesita copy distinto.
El mensaje del servidor es genérico y sin PII; el log solo lleva `tenantId` y el motivo.

### Frontend (`apps/web`)

- (a) Dashboard: `lib/business-hours-check.ts` (nuevo, `assessBusinessHours`/`describeOutsideHours`, misma semántica
  que el servidor, evaluada en `Tenant.timezone`) + `booking-form-dialog.tsx`: antes de enviar, si está fuera de
  horario abre un `Dialog` anidado (`components/ui/dialog.tsx`, ya existente) con `role="alertdialog"`, título y
  descripción accesibles, motivo concreto, foco inicial en "Volver", Escape = "Volver" (cierra solo esa capa), foco
  atrapado, y foco devuelto al botón "Crear reserva" al cerrar (Radix devolvía el foco a `<body>` porque el botón
  estaba deshabilitado: corregido con `onCloseAutoFocus`). Dentro de horario no hay aviso. `TenantScheduleDto`
  (`types/tenant.ts`) gana `timezone`; `layout.tsx` y `lib/api-server.ts` lo reenvían (el `Tenant` completo ya se
  leía).
- (b) Portal: `lib/booking-error-copy.ts` mapea `OUTSIDE_BUSINESS_HOURS` (recuperación "Elegir otro horario" ->
  Paso 2, igual que `VALIDATION_ERROR`; una línea en `handleErrorAction` de `app/(public)/[slug]/page.tsx`).
  **Título aprobado por el founder (2026-09-18); el resto del mensaje sigue sin firma de Marketing.** Texto de trabajo, escrito con la
  disciplina de `08c` (sin "reservar"/"confirmar", sin culpar, causa honesta, una salida clara):
  - Título: "Ese horario queda fuera del horario del negocio."
  - Cuerpo: "El negocio no recibe solicitudes a esa hora; puede que haya cambiado su horario desde que la elegiste. Elige
    otra y sigue con tu solicitud — tus datos no se han perdido."
  - Botón: "Elegir otro horario".
- (c) Desajuste de zona horaria de la rejilla (`10b` H8): **corregido, quedaba contenido.** `lib/zoned-time.ts` (nuevo,
  `Intl` puro) + `lib/business-hours.ts`: día, weekday y "ahora" se leen en el reloj de `tenant.timezone`, y el
  `startTime` enviado es esa hora local del tenant convertida a instante (DST-aware). Cambio de firma:
  `generateTimeSlots(businessHours, durationMin, timeZone, now?)` y `slotToIsoStartTime(slot, timeZone, now?)`; un
  llamador cada uno (`step2-schedule.tsx`, `app/(public)/[slug]/page.tsx`, una línea). Sin rediseño. Era necesario
  además para la coherencia de la regla nueva: sin él, un cliente con el móvil en otra zona veía huecos que el
  servidor rechazaría. Se eliminó `weekdayForDate` (export en zona del dispositivo, sin usos).

## 3. Decisiones y desviaciones

1. **Dashboard, tenant sin horario utilizable, zona inválida o tenant no legible => SIN aviso** (`unknown`). El
   servidor sí falla cerrado. Motivo: un aviso en cada reserva de un tenant que simplemente no configuró horario es
   ruido. Decisión de Developers, no del founder; fácil de invertir en `assessBusinessHours`.
2. **Tests web con `--tsconfig`:** `business-hours.ts` importa `@/types/public` (alias), así que su test se ejecuta con
   `npx tsx --tsconfig apps/web/tsconfig.json --test ...`. `calendar-range.test.ts` (existente) no lo necesita.
3. **Hora repetida de otoño en el portal:** `zonedWallTimeToInstant` devuelve uno de los dos instantes válidos (en la
   práctica el posterior). Solo afecta a un hueco dentro de esa única hora.
4. **Rate limit por IP** (`public-booking-rate-limit.ts`, sin tocar): cuenta toda petición que llega, también las
   rechazadas por horario. Lo que NO cuenta una petición rechazada son los topes por teléfono (`PENDING`/24h) ni la
   creación de `User`. Documentado en `apps/api/CLAUDE.md`.
5. **Servidores de verificación:** en `:3000`/`:4000` había un `next dev` y un `tsx watch` que no eran míos (arrancados
   ~21:05); no los toqué. Levanté los míos en `:4100` (API, `node dist/server.js`) y `:3100` (`next start` con
   `API_ORIGIN=http://localhost:4100`) y los apagué. Tras las pruebas se reconstruyó `.next` sin `API_ORIGIN`.
6. **Email:** las reservas públicas de prueba intentaron enviar el aviso al Operator de prueba (`op@h9h.example`);
   Resend lo rechazó con `403` (modo de pruebas). No se entregó ningún email. Comportamiento previo, no relacionado.

## 4. Verificación (salida real)

### 4.1 Unitarios

```
$ for z in UTC Europe/Madrid; do TZ=$z npx tsx --tsconfig apps/web/tsconfig.json --test \
    apps/api/src/validation/business-hours.rules.test.ts apps/api/src/validation/booking-contact-name.rules.test.ts \
    apps/web/lib/business-hours.test.ts apps/web/lib/business-hours-check.test.ts \
    apps/web/lib/calendar-range.test.ts apps/web/lib/booking-lookups.test.ts; done
TZ=UTC:           ℹ tests 62 ℹ pass 62 ℹ fail 0
TZ=Europe/Madrid: ℹ tests 62 ℹ pass 62 ℹ fail 0
```

Solo la función de la API: 19 casos, `TZ=UTC` y `TZ=Europe/Madrid`, 19/19 en ambos. Casos: dentro, límites exactos
(`start == open`, `end == close`), un minuto fuera por cada lado, antes/después, día cerrado (`null` y ausente), weekday
LOCAL vs UTC, cruce de medianoche (también terminando exactamente a 00:00), ventana nocturna, sin `businessHours`
(`undefined`/`null`/`{}`/`[]`/string/número/todo `null`/día malformado), entradas malformadas, timezone distinta de la
del sistema (Madrid, Nueva York, Tokio, Los Ángeles, Kolkata +5:30), DST primavera y otoño (Madrid, con un offset fijo
fallarían), hora saltada y hora repetida, intervalo inválido, zona inválida.

Prueba de mutación (los tests pueden fallar): cambiar `>` por `>=` en la comparación del cierre, o fijar `timeZone:
"UTC"`, hace fallar la suite (exit 1 en ambos casos). Restaurado y comprobado con `diff`.

### 4.2 API real (tenant NUEVO `h9h-horario-1789758716`, `Europe/Madrid`, lun/mar/jue/vie 09-18, mié 00:00-23:59, sáb `null`, dom ausente)

```
BEFORE: users=1 bookings=0
a) Lun 10:00 Madrid (dentro)            -> 201 {"success":true,"data":{"status":"PENDING"}}
b) Lun 07:00 Madrid (antes de abrir)    -> 400 {"code":"OUTSIDE_BUSINESS_HOURS", ...}
c) Lun 17:45+30 (termina 18:15)         -> 400 OUTSIDE_BUSINESS_HOURS
d) Sáb 10:00 (día cerrado, null)        -> 400 OUTSIDE_BUSINESS_HOURS
e) Mié 23:45+30 (cruza medianoche)      -> 400 OUTSIDE_BUSINESS_HOURS
AFTER:  users=2 bookings=1
users con los teléfonos rechazados (esperado 0): 0
user con el teléfono aceptado (esperado 1):      1
booking: 2026-09-21 08:00:00+00 | 2026-09-21 08:30:00+00 | PENDING | contactName=Cliente Portal
f) Lun 09:00 exacto (apertura)          -> 201
g) Lun 17:30->18:00 exacto (cierre)     -> 201
h) Dom 10:00 (día ausente)              -> 400 OUTSIDE_BUSINESS_HOURS
i) Mié 23:00->23:30 (00:00-23:59)       -> 201
j) tenant SIN businessHours ({}) Lun 10:00 -> 400 OUTSIDE_BUSINESS_HOURS
tenant1 users=5 bookings=4 | tenant sin horario: users=0 bookings=0
k) honeypot relleno + fuera de horario  -> 201 fake success (el honeypot corre antes: un bot no sondea el horario)
l) startTime pasado                     -> 400 VALIDATION_ERROR (sin cambios)
m) POST /api/bookings autenticado, sábado (día cerrado)          -> 201
n) POST /api/bookings autenticado, mié 23:45 -> jue 00:15        -> 201
   POST /api/bookings autenticado, domingo (día ausente)         -> 201
```

Log de la API (sin PII): `[public-booking] outside business hours tenantId=<uuid> reason=CLOSED_DAY`.
El rate limit por IP (5/10 min) obligó a reiniciar mi instancia de la API entre lotes, como estaba previsto.

### 4.3 Navegador real (Playwright 1.63 en `/tmp/h9h-pw`, fuera del repo; `timezoneId` del navegador según el caso)

Dashboard, 17/17:

```
PASS warning shown outside hours (role=alertdialog)
     description: La reserva empieza a las 07:00, antes de la apertura (09:00). Las horas son las del negocio
                  (zona horaria Europe/Madrid). Puedes crearla igualmente.
PASS warning names the concrete reason
PASS alertdialog has accessible name + description
PASS initial focus on the safe action 'Volver'
PASS nothing created while the warning is open
PASS focus trapped in the warning after Tab x4
PASS Escape closes the warning only (form still open)
PASS Escape created nothing
PASS focus returns to 'Crear reserva' after Escape
PASS 'Volver' closes warning, form open, nothing created
PASS 'Crear de todas formas' creates the booking (+1) and closes the form (30 -> 31)
PASS created booking is Tue 07:00 Madrid = 06:00Z (CET after DST end) (2026-11-10 06:00:00+00)
PASS closed day message (El negocio no abre los sábados ...)
PASS no stale warning after reopening
PASS inside hours: NO warning, booking created
PASS start == opening time (Mon 09:00): no warning, created
PASS ends 18:30 -> after closing message (La reserva termina a las 18:30, después del cierre (18:00). ...)
SUMMARY: 17/17 passed
```

Portal, 8/8 (dispositivo en `America/Los_Angeles`, reloj fijado en lun 2026-10-19 08:00 Madrid = dom 23:00 en LA;
antes del fix la rejilla habría estado vacía por "domingo"):

```
PASS grid follows tenant clock (Monday 09:00..17:30) despite device on Sunday (09:00..17:30)
PASS submitted startTime = Mon 14:00 Madrid = 12:00Z (not shifted by device zone) (2026-10-19 12:00:00+00|2026-10-19 12:30:00+00)
PASS (setup) tenant hours changed to Monday closed (HTTP 200)
  banner: Ese horario queda fuera del horario del negocio. | El negocio no recibe solicitudes a esa hora; puede que
          haya cambiado su horario desde que la elegiste. Elige otra y sigue con tu solicitud — tus datos no se han
          perdido. | Elegir otro horario
PASS step 3 shows the OUTSIDE_BUSINESS_HOURS copy
PASS copy respects lexical discipline (no 'reservar'/'confirmar', no blame)
PASS no raw backend message / code leaked
PASS rejected request created no User
PASS 'Elegir otro horario' returns to step 2
SUMMARY: 8/8 passed
```

Capturas locales (no en el repo): `/tmp/h9h-pw/warning-outside.png`, `/tmp/h9h-pw/portal-ok.png`,
`/tmp/h9h-pw/portal-outside.png`.

Nota honesta sobre el proceso: la primera versión del diálogo devolvía el foco a `<body>` al cerrar el aviso (el
test lo detectó, fallo real); corregido con `onCloseAutoFocus`. Un fallo posterior del script fue un error del propio
script (esperaba 05:00Z para el 27/oct, ya en CET = 06:00Z) y, más tarde, un estado de horarios que dejó el test
del portal; ambos corregidos en el script, no en el producto. Tras reestructurar el JSX (segundo `Dialog` dentro del
`Dialog` raíz para no reindentar el archivo) se volvió a ejecutar la batería completa.

### 4.4 Estático y builds

```
apps/api  tsc --noEmit: exit=0     npm run lint:server: exit=0 (sin salida)
apps/web  tsc --noEmit: exit=0     npm run lint:client: exit=0 (sin salida)
npm run build:server: exit=0
npm run build:client: exit=0   (✓ Compiled successfully; Finished TypeScript)
```

## 5. `git diff --stat` (solo archivos de esta tarea; el árbol tiene además cambios ajenos sin commitear)

```
 apps/api/CLAUDE.md                               |  46 +++-
 apps/api/src/errors/domain-error.ts              |  20 ++
 apps/api/src/services/public-booking.service.ts  |  48 +++-   (incluye cambios previos de contactName)
 apps/web/CLAUDE.md                               |  77 ++++++
 apps/web/app/(dashboard)/booking-form-dialog.tsx | 121 ++++++++-
 apps/web/app/(dashboard)/layout.tsx              |  13 +-    (1 línea mía; el resto, calendario)
 apps/web/app/(public)/[slug]/page.tsx            |   5 +-
 apps/web/components/public/step2-schedule.tsx    |   2 +-
 apps/web/lib/api-server.ts                       |   6 +     (2 líneas mías; el resto, calendario)
 apps/web/lib/booking-error-copy.ts               |  13 ++
 apps/web/lib/business-hours.ts                   |  78 ++++---
 apps/web/types/tenant.ts                         |  35 +++    (4 líneas mías; el resto, calendario)
 docs/architecture.md                             |  16 ++
Nuevos (sin trackear):
 apps/api/src/validation/business-hours.rules.ts (219)   apps/api/src/validation/business-hours.rules.test.ts (180)
 apps/web/lib/zoned-time.ts (125)   apps/web/lib/business-hours-check.ts (148)
 apps/web/lib/business-hours-check.test.ts (90)   apps/web/lib/business-hours.test.ts (74)
 docs/hitos/09h_fix_business_hours.md
```

## 6. NO verificado / pendientes

- **Navegadores:** solo Chromium headless (Playwright). No Firefox/Safari, ni lector de pantalla real (la
  accesibilidad se comprobó por roles/ARIA/foco programático, no con tecnología asistiva).
- **Dashboard con navegador en zona distinta de `Tenant.timezone`:** solo cubierto por tests unitarios de la función,
  no en navegador. El `<input type="datetime-local">` está en la zona del navegador y se compara en la del tenant; el
  aviso muestra horas del negocio y su zona, pero el Operator teclea horas de su reloj. Preexistente (el calendario
  tiene la misma suposición, `09f`).
- **`Tenant.timezone` inválida y `businessHours` malformado** vía API real: solo probado en unitarios (la API no deja
  crear `businessHours` malformado; la zona sí se acepta como texto libre).
- **Portal con varios `Resource`, viewport móvil del aviso del dashboard, 429 de rate limit, concurrencia:** no
  probados en esta tarea.
- **Copy del portal (`OUTSIDE_BUSINESS_HOURS`):** pendiente de firma de Marketing.
- **Riesgo para el rediseño del portal (`10a` K / `10b` H8):** la rejilla ya usa la zona del tenant, pero la UI no le
  dice al cliente que las horas son las del negocio ni en qué día ("hoy" del tenant puede no ser "hoy" del cliente
  cerca de medianoche). Si el rediseño añade selector de día o muestra el día, debe pasar `tenant.timezone` a esas
  funciones y etiquetar la zona cuando difiera de la del dispositivo.
- **Datos de prueba que permanecen en Postgres (sin borrar, por instrucción):** tenants `h9h-horario-1789758716` y
  `h9h-sinhorario-1789758716` con su Operator (`op@h9h.example`), recursos, servicios, usuarios y reservas.
  El tenant `h9h-horario-*` quedó con `businessHours = { lun: null, mar: 09-18 }` tras la prueba del portal, y
  luego se restauró a lun/mar/mié(00-23:59)/jue/vie 09-18, sáb `null` por el script del dashboard.
