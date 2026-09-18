# Hito 9 (fix) — Rango horario de la Vista Calendario

Tarea del tracker: `hito9-fix-calendar-range`. Solo `apps/web` + tipos + docs. Cero cambios en `apps/api`,
`prisma/` y `package.json`.

## 1. Problema

`booking-calendar-view.tsx` tenía `min=07:00` / `max=21:00` fijos. Una reserva fuera de ese rango (datos reales
del founder: 21:56, 23:56 y 00:56 en `hito6-real-docker`; 05:30 en `hito8f3-portal-verify`) se pintaba
superpuesta fuera de la rejilla.

## 2. Qué cambia

| Archivo | Cambio |
|---|---|
| `apps/web/lib/calendar-range.ts` (nuevo) | Lógica pura: `computeCalendarRange`, `getVisibleDays`, `parseBusinessHours`, `toGridBounds`, constante `DEFAULT_CALENDAR_HOURS` (07-21) y `MIN_EVENT_VISUAL_MINUTES` (30). JSDoc completo. |
| `apps/web/lib/calendar-range.test.ts` (nuevo) | 18 tests con `node:test` (ver §5). |
| `apps/web/lib/tenant-schedule-context.tsx` (nuevo) | `TenantScheduleProvider` / `useTenantSchedule()`, mismo patrón que `session-context.tsx`. |
| `apps/web/app/(dashboard)/layout.tsx` | Monta el provider con `tenant.businessHours` (del mismo `getTenantBranding` que ya hacía). |
| `apps/web/lib/api-server.ts` | `TenantBrandingInfo.businessHours: unknown`. |
| `apps/web/types/tenant.ts` | `TenantScheduleDto`, `TenantBusinessHours`, `TenantBusinessHoursWindow`, `TenantWeekday`. |
| `apps/web/types/react-big-calendar.d.ts` | Declara `scrollToTime` y `showMultiDayTimes` (verificados contra `lib/TimeGrid.js`). |
| `apps/web/app/(dashboard)/booking-calendar-view.tsx` | Sustituye `min`/`max` fijos por el rango calculado; `scrollToTime`; `showMultiDayTimes`; `key` del `<Calendar>`. |
| `apps/web/app/(dashboard)/booking-calendar-view.css` | Ancla al borde inferior los chips `.rbc-event-continues-later`. |
| `apps/web/CLAUDE.md` | Sección "Hito 9 (fix)". |

## 3. Decisiones

1. **Origen de `businessHours` sin tocar `apps/api`.** `GET /api/tenants/:id` ya devuelve la fila `Tenant`
   completa (`tenant.controller.ts#getTenantById`, sin DTO recortado) y el layout del dashboard ya la pedía para el
   branding. Solo se amplía el tipo TS y se reenvía por contexto. Cero peticiones nuevas, cero endpoints.
   `businessHours` es `Json` en Prisma, por eso viaja como `unknown` y se valida al usarlo (`parseBusinessHours`
   descarta días mal formados en vez de lanzar).
2. **Rango = apertura del tenant ∪ reservas.** min(apertura) / max(cierre) de los días visibles (Semana: los 7
   días del lunes al domingo, como rbc con el locale `es`; Día: uno), redondeado hacia fuera a hora en punto.
   Luego se amplía SIEMPRE con todas las reservas (cualquier estado, incluidas CANCELLED) que toquen un día
   visible. Se recibe el `bookings` completo, sin filtrar por estado.
3. **Sin horario utilizable** (ausente, malformado, `{}`, cerrado todos los días visibles, o ventana con
   `close <= open` como "22:00-02:00", igual que `lib/business-hours.ts`) → `DEFAULT_CALENDAR_HOURS` 07-21 (el
   rango histórico del calendario), constante nombrada y comentada; también ampliable por las reservas.
4. **Medianoche.** Cada reserva se recorta por día visible a `[00:00, 24:00]` y se activa `showMultiDayTimes`.
   Verificado en `node_modules/react-big-calendar/lib/TimeGrid.js#renderEvents`: sin esa prop, una reserva que
   cruza medianoche se manda a la fila "Todo el día" en lugar de la rejilla. Con ella, rbc la parte en un segmento
   por día, que es exactamente el recorte que hace la función pura. Una reserva que acaba justo a las 00:00 no
   toca el día siguiente.
5. **Chip mínimo.** rbc da a cada chip `min-height: 20px` (= 30 min a 40 px/hora, el mínimo). Un segmento más
   corto sobresalía por debajo de la última fila (lo detectó el navegador, ver §4). Dos medidas: (a) en el rango
   cada segmento cuenta como mínimo 30 min (`MIN_EVENT_VISUAL_MINUTES`); (b) los segmentos que acaban en 24:00
   (la rejilla no puede crecer más allá de medianoche, p. ej. la cola 23:56-24:00) se anclan abajo por CSS
   (`.rbc-event-continues-later { top:auto !important; bottom:0 }`). Coste asumido: una reserva de 15 min que
   termina justo al cierre (17:45-18:00 con cierre 18:00) añade una hora extra al final.
6. **Scroll inicial.** rbc solo aplica `scrollToTime` al montar el TimeGrid (`componentDidMount`), así que el
   `<Calendar>` lleva `key={vista-primerDíaVisible}`: navegar de semana/día remonta y re-aplica el scroll; un
   repintado optimista o un refresco de reservas no cambia la clave (no se remontan chips ni HoverCards, se
   conserva el manejo optimista de Hito 9). Objetivo: primera reserva que EMPIEZA en los días visibles; una cola
   nocturna a las 00:00 no arrastra el scroll arriba; si solo hay colas, la primera cola; sin reservas, la
   apertura.
7. **Mes no cambia** (no tiene rejilla horaria; `getVisibleDays` devuelve `[]`). Agenda tampoco.
8. **Test en el repo sin dependencias:** `node:test` + el `tsx` que ya está en el monorepo (`apps/api`), porque
   `apps/web` no tiene runner y no se puede tocar `package.json`.

## 4. Verificación (salida real)

Ejecutada con Postgres (contenedor `core-reservas-db`, ya levantado antes de empezar, no se ha tocado), `apps/api`
(`npm run dev:server`) y `apps/web` (`npm run dev:client`) levantados por mí y apagados al terminar.

### 4.1 Checks estáticos (tras el último cambio)

```
$ cd apps/web && npx tsc --noEmit
(sin salida)  exit=0

$ npm run lint:client
> web@0.1.0 lint
> eslint
(sin salida)  exit=0

$ npm run build:client
▲ Next.js 16.3.5 (Turbopack)
✓ Compiled successfully in 269ms
  Finished TypeScript in 618ms ...
  ... (rutas: /, /_not-found, /[slug], /clients, /login, /resources, /services, /settings, /team)
```

### 4.2 Tests unitarios

```
$ TZ=Europe/Madrid npx tsx --test apps/web/lib/calendar-range.test.ts
ℹ tests 18
ℹ pass 18
ℹ fail 0
$ TZ=UTC npx tsx --test apps/web/lib/calendar-range.test.ts
ℹ pass 18
ℹ fail 0
```

Cubren: horario normal exacto, redondeo 09:30-17:15 → 9-18, min/max entre días, horario ausente/malformado/cerrado
→ default, reservas 05:30/22:00/23:56 ensanchan a 5-24, cruce de medianoche (se reparte por día y no toca el
día siguiente si acaba a las 00:00), reserva multi-día, reserva corta al cierre, reservas fuera de los días
visibles o con timestamps inválidos ignoradas, Mes → default, reglas de scroll, `toGridBounds`.

### 4.3 Navegador real (Playwright 1.63 desde la caché de `npx`, Chromium, `Europe/Madrid`, viewport 1280x900)

Scripts y capturas fuera del repo (`/tmp/hito9f/`). Tres tenants de prueba NUEVOS creados por API/seed oficial
(`hito9f-range-wide`, `hito9f-range-normal`, `hito9f-range-nohours`); reservas creadas con `POST /api/bookings`
autenticado. Fecha de prueba: hoy (vie 18-sep-2026).

- `wide` (horario 09-18): reservas 05:30-06:30, 10:00-11:00, 22:00-23:00 (pasada a CANCELLED por PATCH, para probar
  "cualquier estado") y 23:56 → 00:56 del día siguiente.
- `normal` (09-18): 10:00 y 14:00. `nohours` (`businessHours: {}`): 10:00.

```
wide/day    gutter 05:00 .. 23:00 (19 filas)        eventos 4, en fila "Todo el día": 0
wide/day+1  gutter 00:00 .. 17:00 (18 filas)        eventos 1 (segmento 00:00-00:56)
wide/week   gutter 00:00 .. 23:00 (24 filas), 7 columnas, eventos 5 (4 reservas, una partida en 2 días), todo el día: 0
normal/Día  gutter 09:00 .. 17:00 (9 filas)         eventos 2
normal/Sem  gutter 09:00 .. 17:00 (9 filas)         eventos 2
nohours/Día gutter 07:00 .. 20:00 (14 filas)        eventos 1

33/33 checks passed
```

Los 33 checks (todos PASS) incluyen: todos los chips dentro de su columna (`top >= -1` y `bottom >= -1` px frente a
la columna `.rbc-day-slot`) en Día y Semana; ninguno en la fila "Todo el día"; la cola 23:56-24:00 anclada dentro
(`bottom: 0`); el tenant de horario normal muestra exactamente 9 horas, no 24, y sin scroll; `nohours` usa 7-21;
scroll inicial de Semana en `scrollTop=200` (05:00) con el chip 05:30 visible; día solo con la cola → scroll 0 y
chip visible; sin errores de página no capturados; Mes y Agenda siguen renderizando; HoverCard de una reserva
PENDING muestra Confirmar/Rechazar, Confirmar envía `PATCH` con `{"status":"CONFIRMED","expectedStatus":"PENDING"}`
y el servidor responde 200.

Un primer intento del test falló 2/30: los chips de la cola 23:56-24:00 sobresalían 17 px por debajo de la
rejilla por el `min-height: 20px` de rbc. Es lo que motivó las decisiones 5(a) y 5(b); tras el arreglo pasó todo.

Capturas revisadas a ojo: `/tmp/hito9f/wide-day.png`, `wide-week.png`, `wide-week-bottom.png` (el chip de 22:00
rojo/cancelado y el de 23:56 quedan dentro de la rejilla, pegado al borde inferior).

### 4.4 NO verificado

- **Los datos reales del founder** (`hito6-real-docker`, `hito8f3-portal-verify`) no se abrieron: exigen credenciales
  de esos tenants y no se quiso resetear contraseñas de operadores existentes. Se reprodujeron sus horas
  (05:30, 22:00, 23:56→00:56) en tenants de prueba nuevos. Falta que el founder lo confirme visualmente en los suyos.
- El navegador se probó contra `next dev` (Turbopack), no contra el build de producción (`next start`); el build solo se comprobó compilando.
- Solo Chromium/Playwright con `timezoneId=Europe/Madrid`. Sin Safari/Firefox, sin móvil, sin tema oscuro.
- **Navegador en zona distinta de `Tenant.timezone`** no probado (ver Riesgos).
- Cambio de hora (DST) no probado en navegador; el código lee campos de hora local, no aritmética de ms.
- Acciones del HoverCard: solo se probó Confirmar (una vez, sobre el chip de cola 23:56). Rechazar (armado de 2
  clics) no se ejecutó tras este cambio; su código no se tocó.
- Desde la UI no se creó la reserva por el formulario "Nueva reserva"; con bookings nuevos el rango se recalcula
  por `useMemo` (cubierto por los tests unitarios, no por navegador).
- Tenants con `businessHours` distintos por día (p. ej. sábado 08-20 y domingo cerrado) solo probados en
  unitarios.
- Mecanismo del `key`: probado que navegar re-aplica el scroll (Día → Día+1 → Hoy → Semana); no se midió el
  coste de remontaje en tenants con miles de reservas.

## 5. Cómo reproducir

```bash
cd "/Users/juanlopez/PERSONAL PROJECTS/01_Activos/PROYECTO_ALPHA"
npx tsc --noEmit -p apps/web              # exit 0
npm run lint:client                        # exit 0
npm run build:client                       # Compiled successfully
TZ=Europe/Madrid npx tsx --test apps/web/lib/calendar-range.test.ts   # 18 pass, 0 fail
```

Prueba manual: `npm run dev:server` + `npm run dev:client`, abrir `/`, Calendario → Día/Semana, en un tenant con
reservas fuera de horario.

## 6. `git diff --stat`

```
 apps/web/CLAUDE.md                                 | 32 +++++++++++++++++
 apps/web/app/(dashboard)/booking-calendar-view.css | 13 +++++++
 apps/web/app/(dashboard)/booking-calendar-view.tsx | 40 ++++++++++++++++++++--
 apps/web/app/(dashboard)/layout.tsx                | 13 ++++---
 apps/web/lib/api-server.ts                         |  4 +++
 apps/web/types/react-big-calendar.d.ts             |  9 +++++
 apps/web/types/tenant.ts                           | 32 +++++++++++++++++
 7 files changed, 137 insertions(+), 6 deletions(-)
```

Archivos nuevos (sin seguimiento hasta el commit): `apps/web/lib/calendar-range.ts`,
`apps/web/lib/calendar-range.test.ts`, `apps/web/lib/tenant-schedule-context.tsx`,
`docs/hitos/09f_fix_calendar_range.md`.

## 7. Riesgos y pendientes

- **Zona horaria.** Los cálculos usan la zona del navegador, igual que rbc. Si el operador está en otra zona
  que `Tenant.timezone`, la parte de apertura (que es hora de pared del tenant) puede desalinearse; las reservas
  siempre quedan dentro. Pendiente decidir si el dashboard debe mostrar todo en `Tenant.timezone` (cambio mayor,
  fuera de alcance).
- **Semana laboral** (`work_week`) no se usa; `getVisibleDays` lo trata como semana completa (superconjunto, seguro).
- Tenants con horarios nocturnos tipo "22:00-02:00" se ignoran para la base (ventana con `close <= open`); las
  reservas los ensanchan igualmente.
- Coste asumido en la decisión 5: reserva de menos de 30 min en el último tramo del rango añade una hora.
- La cola de 4 min (23:56-24:00) se dibuja con 20 px pegada al borde inferior: es una marca de "continúa" más
  grande que su duración real; la hora exacta está en el HoverCard.
- Los datos de prueba creados (3 tenants `hito9f-range-*`, sus operadores y reservas) quedan en Postgres, según lo
  pedido. La contraseña temporal de sus operadores está solo en `/tmp/hito9f/creds.json` (modo 600, fuera del repo).
