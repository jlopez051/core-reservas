# 13c — M6, selector de día futuro en el portal público

Fecha 2026-09-28, HEAD `5dc1484` al empezar (sin `git add`/commit). Tarea del tracker: `hito13-m6-future-dates`.
Trabajo en paralelo con `hito13-noshow-notification` (otro agente, mismo directorio, sin git worktrees) en
`apps/api` (`booking.service.ts`, `notification.service.ts`, plantillas de email) — no se tocó nada de eso.

## 1. Decisión de arquitectura (ya tomada por CEO+CTO, no reabierta)

`docs/hitos/13a_appsec_review_consolidada.md` (hallazgo M6-1) dejó dos caminos descartados para "saber qué huecos
futuros están libres": (a) sondear el `POST` real (crea `Booking`s `PENDING` reales, autobloquea al cliente contra
su propio tope de 3 pendientes) y (b) un endpoint de lectura nuevo (dispara el gate 4.4 de `/CLAUDE.md`, sin
aprobar). La decisión fue reutilizar el patrón YA EXISTENTE de `apps/web/lib/business-hours.ts` (huecos calculados
en el CLIENTE a partir de `Tenant.businessHours` + duración) y extenderlo para aceptar un día objetivo, no solo
"hoy". **Cero cambios en `apps/api`. Cero endpoints nuevos.** El chequeo real de disponibilidad sigue siendo el
`POST .../bookings` (puede devolver `409 CONFLICT`, `400 OUTSIDE_BUSINESS_HOURS` o `400 BOOKING_TOO_FAR_AHEAD`) —
ese comportamiento no cambia, y este hito no toca ni una línea de `apps/api`.

## 2. Alcance entregado

1. **`business-hours.ts`**: `generateTimeSlots`/`getTodayStatus`/`diagnoseSlots`/`slotToIsoStartTime` ganan un
   parámetro opcional `daysAhead` (default `0` = hoy) — ningún llamador previo se tocó. Nuevos helpers puros
   exportados: `calendarDayNumber`/`dayNumberToCalendarDate`/`formatCalendarDate` (misma técnica de conteo de días
   que `apps/api/src/validation/booking-advance.rules.ts#localDayNumber`). Para `daysAhead > 0` no se aplica la
   tolerancia de reloj de 5 min de "hoy" (un día futuro no tiene huecos "ya pasados"); `getTodayStatus` nunca
   devuelve `pastLast` para un día futuro (solo `open`/`closed`) — es una garantía por construcción, verificada
   por test.
2. **Selector de día** (`step2-schedule.tsx`): `<input type="date" min max>` nativo. `min` = hoy, `max` = el
   ÚLTIMO día que el servidor de verdad acepta (`lib/public-advance.ts`, ver sección 3 — réplica exacta de
   `booking-advance.rules.ts`, verificada con un caso límite real, ver sección 5). Un día fuera de rango no se
   puede seleccionar (guarda de `min`/`max` del navegador + una segunda guarda propia en `handleDateChange` que
   ignora cualquier valor fuera de `[0, maxDaysAhead]` que llegase igualmente). Cambiar de día limpia el hueco
   elegido (`onSelectDate`), mismo patrón que `onChangeService`.
3. **Recibo/ticket**: cuando el día elegido no es hoy, `TicketSummary`/`Step4Confirmation` usan la variante firmada
   `ticket.time.value.futureDate`/`step4.body.futureDate` con fecha explícita; cuando es hoy, siguen diciendo
   "hoy" exactamente como antes.
4. **Copy firmado de `13b`**: las 9 claves de `UNSIGNED_COPY_KEYS` quedan firmadas (texto sin cambios) y salen de
   la lista; `OUTSIDE_BUSINESS_HOURS.body`/`BOOKING_TOO_FAR_AHEAD.body` firmados; choque léxico de `13b` §4
   corregido en `DEFAULT_COPY.body` ("siga libre" → "no ha llegado a enviarse") y `CONFLICT.body` ("ha reservado"
   → "ha solicitado"), con el caso de test léxico que `13b` señalaba como pendiente (antes sin cobertura, ahora en
   `booking-error-copy.test.ts`).
5. **Etiqueta de zona horaria (H5)**: `step2.timezoneNote` aparece SOLO cuando el día elegido es "hoy" (única vez
   que el copy dice "hoy") pero el calendario del propio DISPOSITIVO del cliente no coincide con el de hoy en la
   zona del tenant (cerca de medianoche, dispositivo en otra zona). Para cualquier otro día no aparece nunca: el
   copy ya nombra la fecha explícita, no hay nada que confundir.
6. Todo lo que M5 construyó se mantiene: recibo persistente, accesibilidad A1-A5, honestidad de disponibilidad
   (nunca "libre"/"disponible ahora"/"quedan N"), honeypot intacto, "solo 2 datos" intacto.

## 3. `lib/public-advance.ts` (nuevo) — limitación declarada, no asumida

El tope de antelación real vive en `apps/api`'s `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (default 14), y **el API nunca lo
envía a ningún cliente** — confirmado leyendo `public-booking.service.ts` y citado explícitamente en `13a`
("Verificación específica pedida"). Exponerlo (endpoint nuevo o campo de DTO) estaba fuera de alcance de este
hito (tocar `apps/api`). Así que `apps/web` lee su PROPIA variable, `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS`
(opcional, default 14 — el mismo default del servidor, así que un despliegue sin configurar ninguna de las dos
coincide por construcción). **Si un despliegue cambia una sin la otra, el cliente puede ofrecer un día que el
servidor rechaza, o esconder uno que aceptaría — es un riesgo de producto/UX, no de seguridad: el servidor sigue
siendo la única fuente de verdad y revalida cada request de forma completamente independiente.** Declarado aquí,
en `apps/web/CLAUDE.md` y en el propio doc-comment del módulo.

`getSelectableDateRange(timeZone, now, maxDays)` da `{min, max, todayDayNumber}` para el `<input type="date">`.
`parseSelectedDateToDaysAhead` hace el camino inverso. `dayLooksDifferentOnDevice` implementa H5.

## 4. Desviación deliberada del texto literal del encargo (con evidencia)

El encargo decía "`max` = hoy + (tope de antelación − 1) día". Verificado contra el código real del servidor
(`booking-advance.rules.ts`: `daysAhead > maxDays ? rechazado : aceptado`, y su propio doc-comment: *"con
maxDays = 14, cualquier inicio en hoy+14 (local) se acepta hasta su último minuto y hoy+15 (local) se
rechaza"*) y confirmado con un **`400 BOOKING_TOO_FAR_AHEAD` real contra Postgres** (sección 5): el último día que
el servidor acepta es **hoy + tope**, no hoy + (tope − 1). Implementé `max = hoy + maxDays` (inclusive) y lo
verifiqué con el caso límite real, tal como pedía el encargo ("verifícalo con un caso límite real, no lo asumas").
Usar "hoy + (tope − 1)" habría deshabilitado en el selector un día que el servidor sí acepta, violando la propia
instrucción "ni un día más ni uno menos". Señalado explícitamente para que CEO/CTO lo revisen si el texto original
reflejaba una intención distinta.

## 5. Verificación

### 5.1 Tests puros (`node:test`, salida real)

```
TZ=UTC           npm test  ->  ℹ tests 274  ℹ suites 32  ℹ pass 274  ℹ fail 0
TZ=Europe/Madrid npm test  ->  ℹ tests 274  ℹ suites 32  ℹ pass 274  ℹ fail 0
```

274 = 245 previos (declarados en el encargo) + 29 nuevos/reescritos de este hito, repartidos en:
`business-hours.test.ts` (+4: `daysAhead=0` idéntico al comportamiento previo, ventana completa sin recorte de
reloj para un día futuro, cruce de mes/año, DST con `daysAhead`), `business-hours-diagnosis.test.ts` (+4: un día
futuro nunca es `pastLast`, ventana completa sin importar la hora actual, día futuro cerrado, día futuro `noFit`),
`public-advance.test.ts` (nuevo, 13 casos: rango por defecto, caso límite exacto hoy+14 vs hoy+13, cruce de
mes/año, `maxDays=0`, zona del tenant no del dispositivo/UTC, zona inválida, round-trip de
`parseSelectedDateToDaysAhead`, entrada malformada, H5 solo para `daysAhead=0`), `public-format.test.ts` (+1: día
objetivo, cruce de mes), `public-copy.test.ts` (+4 nuevos/reescritos: variantes "con selector"/"futureDate"
firmadas, `UNSIGNED_COPY_KEYS` actualizado), `public-funnel.test.ts` (reescrito: `Step1View` sin `closed`/
`pastLast`), `booking-error-copy.test.ts` (+4: el choque léxico de `13b` §4, antes sin cobertura).

Mutación de control (revertida): quitar el guard `daysAhead !== 0` de `dayLooksDifferentOnDevice` (el bug real
encontrado en el propio navegador, sección 5.3) rompe 1 test nuevo.

### 5.2 `typecheck`/`lint:client`/`build:client` (dentro del cerrojo `/tmp/alpha-web.lock`, liberado al terminar)

```
npm run typecheck    -> exit 0  ("✓ Types generated successfully"; api + web limpios)
npm run lint:client  -> exit 0  (eslint sin salida)
npm run build:client -> exit 0  ("✓ Compiled successfully", rutas /, /[slug], /clients, /login, /resources, /services, /settings, /team)
```

### 5.3 Navegador real (Chromium 153.0.8010.12 vía Playwright, instalado y ejecutado FUERA del repo en
`/tmp/h13m6-pw`, dentro del cerrojo mientras `next dev` estuvo corriendo)

API propia en `:4301` (mismo `DATABASE_URL`/Postgres real de `core-reservas-db`, sin tocarlo ni reiniciarlo) y
`apps/web` en `:3301`/`:3302` (Next dev; solo una instancia a la vez contra el mismo `.next`, confirmado: `next
dev` rechaza una segunda instancia concurrente en el mismo directorio — "Another next dev server is already
running" — así que las fases con distinto `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` se ejecutaron en serie, no en
paralelo). Tenant nuevo `h13m6-12270` (prefijo `h13m6-`, no se borró nada existente): `businessHours` lun-sáb
09:00-20:00, domingo cerrado (`sun: null`), 1 `Service` (60 min, 20€), 1 `Resource`. Hoy = lunes 2026-09-28
(Europe/Madrid).

- **Día futuro dentro del tope (miércoles 30 sep, hoy+2):** sin nota de zona horaria (no es "hoy"), etiqueta del
  día "miércoles 30 de septiembre", 21 huecos calculados, recibo y paso 4 con "El miércoles 30 de septiembre a las
  09:00" (nunca "hoy"), `POST` real → **201**, `startTime` = `2026-09-30T07:00:00.000Z` (día correcto, 09:00
  Madrid CEST = 07:00 UTC). 0 errores de consola.
- **Último día permitido (hoy+14 = lunes 12 oct):** 21 huecos, `POST` real → **201** (el servidor de verdad acepta
  hoy+14, confirmando la sección 4). 0 errores de consola.
- **Día siguiente al tope (hoy+15 = 13 oct):** al intentar forzar ese valor en el `<input type="date">`, el
  componente NO lo acepta como seleccionado (`min`/`max` nativos + guarda propia); el valor comprometido sigue
  siendo `2026-09-28` (hoy).
- **`400 BOOKING_TOO_FAR_AHEAD` real** (cliente deliberadamente desincronizado:
  `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS=20` contra el API con el tope real en 14, `:3302`): el selector ofrece
  hasta hoy+20 (2026-10-18); se eligió viernes 16 oct (hoy+18, dentro del tope del CLIENTE pero fuera del tope
  REAL del servidor); `POST` real → **400**, `error.code = "BOOKING_TOO_FAR_AHEAD"`, mensaje del servidor
  (`"La fecha elegida queda demasiado lejos..."`) NUNCA mostrado; el banner de error muestra el título/cuerpo
  FIRMADOS ("Todavía no aceptamos solicitudes para esa fecha." / "El negocio solo acepta solicitudes con unos días
  de antelación..."), botón "Elegir otra fecha" (decisión de M6, ver `apps/web/CLAUDE.md`), y al pulsarlo el
  selector vuelve a hoy. Único "error de consola" = el aviso del propio 4xx esperado (mismo patrón ya declarado en
  `12d` §3.2), no un fallo real.
- **`400 OUTSIDE_BUSINESS_HOURS` real** (domingo cerrado, hoy+6 = 4 oct): la UI correctamente NUNCA ofrece ese día
  con huecos (no hay forma de construir esa solicitud desde el teclado/ratón), así que se verificó con
  `page.route()` interceptando la petición REAL ya en vuelo hacia el backend real y reescribiendo `startTime` al
  domingo (simulando qué pasaría si el horario del negocio cambiase entre la carga y el envío, o cualquier
  llamador que no pase por esta UI) — sigue siendo un `POST` real contra Postgres real. `POST` → **400**,
  `error.code = "OUTSIDE_BUSINESS_HOURS"`; banner con el título aprobado por el founder y el cuerpo firmado por
  `13b` ("El negocio no acepta solicitudes a esa hora..."), botón "Elegir otro horario". 0 errores de consola
  inesperados.
- **Día futuro cerrado sin manipular nada (domingo 4 oct, elegido normalmente en el selector):** estado vacío con
  "H13M6 Test Tenant no abre el domingo 4 de octubre." (fecha explícita, nunca "hoy"), sin huecos, sin nota de
  zona horaria (bug encontrado y corregido aquí mismo — ver sección 4 de `apps/web/CLAUDE.md` y el commit de
  `dayLooksDifferentOnDevice`: una versión anterior mostraba la nota para CUALQUIER día futuro, no solo para
  "hoy"; corregido y con test de regresión).
- **Teclado y layout:** `<input type="date">` alcanzable por teclado, `outline: solid` visible al enfocar; sin
  scroll horizontal a 320/360/768/1280 px con el selector visible.
- **Honeypot intacto:** presente en el DOM (`name="hp_confirm_details"`, no `"website"` — sin cambios), `tabIndex
  = -1`, `aria-hidden`.

### 5.4 `git diff --stat` (solo mis archivos)

```
 apps/web/app/(public)/[slug]/page.tsx             |  55 +++++++--
 apps/web/components/public/step1-service.tsx      |  45 ++++---
 apps/web/components/public/step2-schedule.tsx     | 109 ++++++++++++++---
 apps/web/components/public/step4-confirmation.tsx |  27 ++++-
 apps/web/components/public/ticket-summary.tsx     |  17 ++-
 apps/web/lib/booking-error-copy.test.ts           |  34 +++++-
 apps/web/lib/booking-error-copy.ts                |  39 +++---
 apps/web/lib/business-hours-diagnosis.test.ts     |  31 ++++-
 apps/web/lib/business-hours.test.ts               |  32 +++++
 apps/web/lib/business-hours.ts                    | 140 +++++++++++++++++-----
 apps/web/lib/public-copy.test.ts                  |  80 ++++++++++++-
 apps/web/lib/public-copy.ts                       |  95 +++++++++++----
 apps/web/lib/public-format.test.ts                |  13 ++
 apps/web/lib/public-format.ts                     |  27 ++++-
 apps/web/lib/public-funnel.test.ts                |  28 +++--
 apps/web/lib/public-funnel.ts                     |  25 ++--
 16 files changed, 640 insertions(+), 157 deletions(-)
```

Más 2 archivos nuevos, sin seguimiento: `apps/web/lib/public-advance.ts` (126 líneas) y
`apps/web/lib/public-advance.test.ts` (140 líneas). Confirmado por `git status --short`: **cero archivos tocados
fuera de mi propiedad** (`apps/api/**`, `app/(dashboard)/**`, `app/(auth)/**`, `components/dashboard/**` intactos;
los cambios de `apps/api/CLAUDE.md` y `apps/api/src/**` en el árbol de trabajo son del agente paralelo
`hito13-noshow-notification`, no de esta tarea).

## 6. Desviaciones respecto al encargo, con motivo

1. **`getStep1View` perdió el parámetro `today` y los valores `closed`/`pastLast`** (no estaba en el ALCANCE
   explícito). Necesario para que M6 funcione en absoluto: antes de este cambio, "hoy está cerrado" bloqueaba
   permanentemente el paso 1 sin salida — el cliente nunca podría llegar al selector de día para elegir otro día.
   Con selector, ese aviso pasa a ser no bloqueante (ver sección 2, punto 6 del `apps/web/CLAUDE.md`). Documentado
   como cambio deliberado, con test de regresión.
2. **`max = hoy + tope` (no `hoy + tope − 1`)** — ver sección 4, con evidencia real.
3. **`step1.closedNow.{pastLast,closed}.body` corregidos** (SIN FIRMA, M6): la versión de M5 decía "Vuelve a
   intentarlo mañana/otro día", inexacto ahora que el cliente puede elegir otro día en el momento.
4. **`BOOKING_TOO_FAR_AHEAD.actionLabel` → "Elegir otra fecha"**: `13b` dejó esta decisión explícitamente pendiente
   de que M6 construyera el selector de día; ya construido, se aplica el cambio que `13b` sugería.
5. **No se tocó `ticket-summary.tsx` para mostrar la nota de zona horaria** (solo `step2-schedule.tsx` y
   `step4-confirmation.tsx`): decisión deliberada para mantener el recibo compacto; el aviso ya aparece en los dos
   sitios donde se decide/confirma la hora.

## 7. Lo NO verificado (declarado)

- **Safari/Firefox**: solo Chromium.
- **Lector de pantalla**: no probado (mismo estado que M5).
- **Dispositivo móvil real**: viewport emulado.
- **`next start` (build de producción) en navegador**: solo `next build` estático (exit 0) y `typecheck`/`lint`;
  no se relanzó el navegador contra el build de producción como sí hizo M5.
- **H5 con el reloj real del sistema en otra zona**: verificado con test unitario inyectando `now`/zona, no con el
  reloj real del navegador configurado en una zona distinta de la del tenant (Playwright no cambió la zona del
  navegador en esta pasada).
- **`NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` real en un despliegue de producción**: verificado el mecanismo de
  drift (sección 5.3) pero no un despliegue real con las dos variables desincronizadas por descuido humano.

## 8. Bloqueos

Ninguno. Incidencias: `next dev` no permite dos instancias concurrentes contra el mismo directorio/`.next` (dos
puertos, dos configuraciones de `NEXT_PUBLIC_...`) — se ejecutaron en serie, deteniendo la anterior antes de
levantar la siguiente, cada vez dentro del cerrojo. Todos los procesos (API, ambas instancias de `next dev`,
Playwright/Chromium) se detuvieron al terminar; Postgres (`core-reservas-db`) se dejó corriendo, sin tocar. El
tenant `h13m6-12270` y sus reservas `PENDING` de prueba (2 creadas con éxito: hoy+2 y hoy+14 — los intentos de
`BOOKING_TOO_FAR_AHEAD`/`OUTSIDE_BUSINESS_HOURS` fueron rechazados por diseño y no crearon fila) quedan en la base
de datos de desarrollo, sin borrar nada existente.

## 9. Confirmación

Sin `git add`/commit. Sin escritura en `.claude/company/project.json` ni `company project ...`. Cero cambios en
`apps/api`. Cero endpoints nuevos. Cero dependencias/fuentes nuevas.
