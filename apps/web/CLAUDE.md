@AGENTS.md

# apps/web — notas locales

Ver también `/CLAUDE.md` (raíz, constitución del sistema) y `/docs/architecture.md`
(layout completo del monorepo y decisiones de arquitectura).

## Estado actual (Hito 6 — esqueleto del dashboard)

Primer hito que toca `apps/web` desde el scaffold de Hito 1. Implementa el
login y el shell del dashboard privado — **sin ninguna pantalla de
negocio** (eso es un hito posterior).

- `proxy.ts` (reemplazo de `middleware.ts` en Next 16) — comprueba
  únicamente la **presencia** de la cookie de sesión (`SESSION_COOKIE_NAME`
  de `@core-reservas/types`), nunca la firma del JWT. `JWT_SECRET` nunca
  sale de `apps/api`. `matcher` excluye `/login`, `/api`, estáticos.
- `next.config.ts` — `rewrites()`: `/api/:path*` → `apps/api`
  (`API_ORIGIN`, default `http://localhost:4000`). Hace que, desde el
  navegador, todo sea same-origin (`localhost:3000`), así la cookie
  `httpOnly` que emite `apps/api` fluye sin configuración CORS/cross-site
  adicional.
- `lib/api-server.ts` — helpers *solo servidor* (`next/headers#cookies()`,
  nunca importado desde un Client Component): `getCurrentOperator()`
  (`GET /api/auth/me`, reenvía la cookie a mano) y `getTenantBranding(id)`
  (`GET /api/tenants/:id`, mismo patrón).
- `lib/contrast.ts` — funciones puras WCAG (`getAccessibleBrandColors`):
  ajusta la luminosidad de `Tenant.primaryColor` si su contraste contra la
  superficie neutra cae bajo 3:1 (WCAG 1.4.11), y elige el color de texto
  (`brandOnPrimary`) entre negro/blanco. Ver `docs/hitos/06_dashboard_skeleton.md`
  para el razonamiento matemático de por qué el umbral se aplica contra la
  superficie y no contra blanco/negro.
- `lib/session-context.tsx` — `SessionProvider` + `useSession()`, puebla el
  contexto UNA vez desde `app/(dashboard)/layout.tsx` (ya tiene el
  `AuthenticatedOperator`), evita que cada Client Component vuelva a pedir
  `/api/auth/me`.
- `app/(auth)/login/page.tsx` (`/login`, pública) — formulario
  `tenantSlug`/`email`/`password` (mismo shape que
  `apps/api/src/schemas/auth.schema.ts#loginSchema`), `react-hook-form`
  para el estado del form + `zod` para pre-validación de UX. `POST
  /api/auth/login` con URL relativa (same-origin gracias al rewrite). Error
  siempre genérico, nunca distingue qué campo falló.
- `app/(dashboard)/layout.tsx` (Server Component, envuelve `/`) — el guardia
  REAL: llama `getCurrentOperator()`, `redirect('/login')` si `null` (cubre
  el caso que `proxy.ts` no puede: cookie presente pero JWT
  inválido/expirado). Resuelve el branding del tenant server-side por
  request y lo inyecta como variables CSS (`--brand-primary`,
  `--brand-on-primary`, y sobreescribe `--primary`/`--primary-foreground`
  para que el `Button` de shadcn generado por la CLI se re-skinee de
  verdad).
- `app/(dashboard)/page.tsx` (`/`) — placeholder `"Bienvenido, {role}"`,
  sin lógica de negocio.
- `components/ui/button.tsx` — único componente shadcn generado en este
  hito (valida el mecanismo de theming). `components/dashboard/sidebar.tsx`
  — shell colapsable, denso, foco de teclado siempre visible
  (`focus-visible:ring-2`), sin pantallas de negocio dentro.

## Dependencias (Hito 6)

Ver `docs/hitos/06_dashboard_skeleton.md` sección de dependencias para la
lista exacta instalada y las dos desviaciones del baseline por defecto de
`shadcn init` (paquete `cn` → sustituido por `clsx`+`tailwind-merge`
hechos a mano; `lucide-react`/`tw-animate-css` → desinstalados por no usarse
y no estar en la lista aprobada).

## Comandos

```bash
npm run dev:client         # next dev (Turbopack), puerto 3000
npm run build --workspace=apps/web
npm run lint --workspace=apps/web
npm run typecheck --workspace=apps/web   # next typegen && tsc --noEmit
npm test                   # (raíz) TODOS los *.test.ts del monorepo (api + web)
npm run verify             # (raíz) typecheck + lint + test + build, falla al primer error
npx shadcn@latest add <componente>   # añade más componentes shadcn/ui
```

### Pruebas y typecheck (Hito 12, M1)

- `npm test` (raíz) ejecuta `node:test` vía `tsx` con `--tsconfig
  apps/web/tsconfig.json`: sin ese flag los tests de `lib/` fallan con
  `Cannot find module '@/types/public'` (alias `@/*`). El script ya lo lleva.
  Tests nuevos: `lib/**/algo.test.ts` (o cualquier `*.test.ts` bajo `apps/`);
  se descubren por glob. Detalle en `apps/api/CLAUDE.md` § Pruebas.
- `typecheck` de web es `next typegen && tsc --noEmit`, no solo `tsc`: los
  tipos globales `LayoutProps`/`PageProps` (usados en `app/layout.tsx`) los
  genera Next en `.next/types`. Verificado: sin `.next` ni `next-env.d.ts`
  (clon limpio) un `tsc --noEmit` a secas falla con `TS2304: Cannot find name
  'LayoutProps'`; con `next typegen` delante pasa.

## Hito 8, Fase 3 — Portal Público de Reservas (`app/(public)/[slug]/`)

Primera superficie de `apps/web` sin sesión de `Operator`: el portal de reservas del cliente
final, orientado a móvil, en `app/(public)/[slug]/`, coexistiendo con `(dashboard)` bajo el
mismo dominio/nivel de path (`core-reservas.com/{slug}` vs. `core-reservas.com/clients`, etc.).
Ver `docs/hitos/cto-memo-hito8-fase3-frontend-location.md` para la decisión de arquitectura
completa y `docs/hitos/08e_fase3_frontend_implementation.md` para el detalle de esta
implementación.

- **`proxy.ts` pasó de denylist a ALLOWLIST explícito.** Antes de este hito, el `matcher`
  protegía "todo excepto `/login`/`/api`/estáticos" — válido solo mientras `(dashboard)` era la
  única superficie. Con `(public)/[slug]/` añadido, esa asunción se volvió falsa: una visita
  anónima a `/{slug}` (el 100% del tráfico esperado del portal) caería en la rama
  `!hasSessionCookie` y sería redirigida a `/login`, rompiendo el portal por completo. El
  `matcher` ahora enumera EXPLÍCITAMENTE los segmentos raíz de `(dashboard)/`: `/`,
  `/clients/:path*`, `/resources/:path*`, `/services/:path*`, `/settings/:path*`,
  `/team/:path*`.

  **REGLA OBLIGATORIA:** toda ruta nueva del dashboard interno debe registrarse explícitamente
  en el allowlist de `apps/web/proxy.ts`; de lo contrario quedará expuesta sin protección de
  sesión (la protección real de `app/(dashboard)/layout.tsx#getCurrentOperator()` la seguiría
  cubriendo tras el render completo, pero `proxy.ts` dejaría de ser la primera línea de defensa
  para esa ruta). Añadir la ruta al `matcher` en el MISMO PR que la crea.

- **Blocklist de slugs reservados**, `apps/api/src/validation/tenant.rules.ts#RESERVED_TENANT_SLUGS`
  (`login`, `clients`, `resources`, `services`, `settings`, `team`, `api`, `public`) — cierra en
  origen la colisión de namespace entre las rutas estáticas de `(dashboard)/` y el slug dinámico
  del portal (Next.js resuelve una ruta estática con prioridad sobre una dinámica del mismo
  nivel; un `Tenant.slug` reservado dejaría su portal permanentemente inalcanzable). Mantener en
  sincronía con la lista de arriba.

- **Límites de import entre `(public)` y `(dashboard)`**, regla de ESLint en
  `apps/web/eslint.config.mjs` (`no-restricted-imports`, zona `app/(public)/**` +
  `components/public/**`): prohíbe importar código dashboard-only (`app/(dashboard)/**`,
  `components/dashboard/**`, `lib/session-context`, `getCurrentOperator`/`getTenantBranding` de
  `lib/api-server`) y las dependencias pesadas del dashboard (`react-big-calendar`,
  `@tanstack/react-table`, `react-day-picker`) — garantiza que esas dependencias nunca lleguen al
  bundle del cliente móvil anónimo del portal, sin depender de disciplina manual.

- **2 tokens CSS nuevos** en `app/globals.css` (mismo bloque `:root`/`.dark` que el resto del
  sistema, nunca un archivo de estilos local del portal): `--error-surface` / `--status-pending-ring`
  — ver `docs/hitos/08d_fase3_design_spec.md` sección 2.2 para el origen OKLCH y la verificación
  de contraste.

- El layout del portal (`app/(public)/[slug]/layout.tsx`) resuelve el tenant vía el DTO público
  (`GET /api/public/tenants/:slug`) e inyecta `--brand-primary`/`--brand-on-primary` con la
  MISMA `getAccessibleBrandColors()` de `lib/contrast.ts` — nunca llama a `getCurrentOperator()`
  ni monta `<SessionProvider>`, manteniendo el aislamiento de sesión que da por construcción la
  separación de route groups de Next.js App Router.

## Hito 9, Fase B — triaje de reservas `PENDING` (dashboard) + email opcional (portal)

Implementa `docs/hitos/09a_blueprint_design.md` (secciones 4-8) y el copy de
`docs/hitos/09b_blueprint_marketing.md` §0.2 sobre el backend de `docs/hitos/09c_fase_a_backend.md`.
Detalle, decisiones, desviaciones y verificación en `docs/hitos/09d_fase_b_frontend.md`. Cero
dependencias, endpoints ni tokens de color nuevos.

- **Estado compartido de pendientes:** `lib/pending-bookings-context.tsx`
  (`PendingBookingsProvider` en `app/(dashboard)/layout.tsx`, `usePendingBookings()`). Una sola
  lista `PENDING` del tenant, sondeo de 30 s solo con la pestaña visible (+ refresco inmediato al
  volver a la pestaña), se detiene ante `401`/`403`. `markResolved(id)` quita la reserva de forma
  optimista y devuelve un `rollback`; un contador de "época" descarta respuestas de sondeo
  anteriores a un cambio local (evita que una lectura vieja "resucite" una reserva ya resuelta).
- **Manejador único de transiciones:** `app/(dashboard)/page.tsx#handleTransition`
  (`BookingTransitionHandler`, `types/booking.ts`). Optimista: repinta → `PATCH` → OK: copia del
  servidor; fallo: revierte al snapshot (solo si la fila aún lleva NUESTRO estado optimista) y
  restaura el badge; `409`: además relee `GET /api/bookings/:id` y muestra el estado REAL. Nunca
  lanza; devuelve `BookingTransitionResult`. Sin logs (sin PII).
- **UI compartida Agenda/Calendario:** `components/dashboard/booking-transition-actions.tsx` +
  hooks `hooks/use-booking-transition.ts` (in-flight/error/micro-confirmación, vive en el PADRE
  para sobrevivir al desmontaje de la fila de botones) y `hooks/use-armed-confirmation.ts`
  (armado de 2 clics: 5 s, `Escape`, `focusin` fuera). Etiquetas por estado de ORIGEN en
  `lib/booking-lookups.ts#getTransitionAction`: `PENDING -> CANCELLED` = "Rechazar" (con armado),
  `CONFIRMED -> CANCELLED` = "Cancelar" (1 clic, fuera de alcance según `09a` §11.3). La
  micro-confirmación solo aparece TRAS la respuesta OK del servidor (nunca antes).
- **Calendario:** el renderizador de evento es un componente de MÓDULO alimentado por contexto
  (`CalendarViewContext`), no una flecha inline en `components={{...}}` — una flecha inline cambia de
  identidad en cada render y remonta todos los chips (y su HoverCard) con cada repintado optimista.
  El HoverCard está controlado y se mantiene abierto durante el vuelo y la micro-confirmación
  (1,2 s). Limitación conocida: Radix `HoverCard` solo abre con el puntero (ignora táctil y el
  trigger no es enfocable), así que las acciones del Calendario son solo ratón; la Agenda es la vía
  de teclado/táctil.
- **Sidebar:** badge ámbar (`--status-pending`) en el ítem "Dashboard", enlace propio (un `<Link>`
  anidado sería HTML inválido) a `/?booking=<id>` de la PENDING más antigua por `createdAt`;
  `count === 0` no renderiza nada; colapsado = insignia superpuesta; objetivo mínimo 24x24 px.
  `page.tsx` consume el parámetro (salto de día, cambio a Agenda, `ring-2` estático hasta la
  primera interacción manual, foco programático) y lo limpia con `router.replace("/", {scroll:false})`.
  `useSearchParams` va bajo `<Suspense>`.
- **KPI:** "Pendientes de confirmación" -> "Pendientes de hoy"/"Pendientes de este día" (sigue
  acotado al día; el badge es el global).
- **Portal (Paso 3):** campo "Tu email (opcional)" con la microcopy exacta de `09b` §0.2. Nunca
  obligatorio; formato validado SOLO si se rellena, con el mismo patrón que `z.string().email()` del
  backend (`lib/email-format.ts`, sin importar `zod` al bundle del portal). La clave `email` se
  OMITE del body si está vacía (un `""` daría `400`). `UserDto.email: string | null`.
- **Regla:** cualquier nueva acción de estado sobre una `Booking` debe pasar por
  `handleTransition`, nunca un `apiPatch` suelto en una vista.
- **`expectedStatus` obligatorio en el `PATCH` (`docs/hitos/09e_expected_status.md`):**
  `handleTransition` es el ÚNICO llamador del `PATCH /api/bookings/:id` (auditado por grep: Agenda,
  HoverCard del Calendario y `use-booking-transition` pasan todos por él; `booking-form-dialog` solo
  hace `POST`, y el módulo de clientes solo toca `/api/users`). Envía
  `{ status: nextStatus, expectedStatus: booking.status }` (tipo `BookingStatusUpdatePayload`,
  `types/booking.ts`), donde `booking` es la fila que la vista renderizó — el estado que el operador
  VIO, nunca uno releído justo antes de enviar (eso anularía la protección). Ante `409` el
  comportamiento no cambia (relee `GET /api/bookings/:id`, muestra el estado real, sin toast).

## Hito 9 (fix) — rango horario del Calendario (`docs/hitos/09f_fix_calendar_range.md`)

La rejilla Día/Semana de `app/(dashboard)/booking-calendar-view.tsx` ya no lleva `min=07:00`/`max=21:00`
fijos (una reserva fuera de ese rango se pintaba fuera de la rejilla). Cero dependencias, endpoints, cambios
en `apps/api`/`prisma/` ni colores nuevos.

- **Función pura:** `lib/calendar-range.ts#computeCalendarRange({ days, businessHours, bookings })` →
  `{ startHour, endHour, scrollToMinutes }`. Rango = min(apertura)/max(cierre) de `Tenant.businessHours` sobre
  los días visibles (`getVisibleDays`), redondeado a hora en punto; sin horario utilizable →
  `DEFAULT_CALENDAR_HOURS` (07-21, constante nombrada). SIEMPRE se amplía para contener toda reserva (cualquier
  estado) que toque un día visible. `toGridBounds` lo convierte en `min`/`max`/`scrollToTime` (24:00 =
  `23:59:59.999`, el `max` por defecto de rbc). Tests: `TZ=Europe/Madrid npx tsx --test apps/web/lib/calendar-range.test.ts`
  (18 casos, `node:test` vía el `tsx` ya presente en el monorepo; `apps/web` no tiene runner propio).
- **De dónde sale `businessHours`:** `GET /api/tenants/:id` ya devuelve el `Tenant` completo; el layout del
  dashboard ya lo pedía para el branding. `TenantBrandingInfo.businessHours: unknown` (Prisma `Json`) se reenvía
  por `lib/tenant-schedule-context.tsx` (`TenantScheduleProvider`/`useTenantSchedule()`, mismo patrón que
  `session-context`). Se valida en el punto de uso (`parseBusinessHours`), nunca se confía. Sin petición extra.
- **Medianoche:** cada reserva se recorta POR DÍA visible a `[00:00, 24:00]` (un segmento por día) y
  `showMultiDayTimes` está activo, así rbc la dibuja en la rejilla en vez de mandarla a la fila "Todo el día".
  Un segmento que termina en 24:00 no puede ampliar la rejilla: `.rbc-event-continues-later` se ancla abajo en
  `booking-calendar-view.css`. Un segmento se dimensiona como mínimo 30 min (`MIN_EVENT_VISUAL_MINUTES`, el
  `min-height:20px` de rbc) para que un chip corto no sobresalga de la última fila.
- **Scroll inicial:** primera reserva que EMPIEZA en los días visibles (una cola nocturna a las 00:00 no arrastra
  el scroll arriba; si solo hay colas, la primera cola; sin reservas, la apertura). rbc aplica `scrollToTime`
  solo al montar el grid, por eso el `<Calendar>` lleva `key={vista-primerDíaVisible}`: navegar lo remonta
  (re-aplica scroll); un refresco de reservas o un repintado optimista NO.
- **Zona horaria:** todo se calcula en la zona del navegador (la misma con la que rbc coloca los eventos);
  `Tenant.businessHours` se interpreta ahí. Si el navegador no está en `Tenant.timezone`, solo puede
  desviarse la parte "horario de apertura"; las reservas siempre quedan dentro.
- **Regla:** cualquier cambio en cómo se dimensiona la rejilla se hace en `lib/calendar-range.ts` (con test),
  nunca con `min`/`max` sueltos en la vista.

## Hito 9 (fix) — nombre por reserva (`docs/hitos/09g_fix_booking_name.md`)

`BookingDto.contactName: string | null` (mirror de `Booking.contactName`; `null` en reservas antiguas). Un
`User` se comparte entre todas las reservas del mismo teléfono, así que `user.name` puede ser el de otra
reserva. **Regla:** nunca pintar `user.name`/`getUserName` junto a una reserva; usar
`lib/booking-lookups.ts#getBookingClientName(booking, userMap)` (`contactName ?? user.name`, en blanco =
ausente, último recurso "Cliente no disponible"). Sitios: Agenda (`booking-agenda-view.tsx`), Calendario
(título del evento y HoverCard, `booking-calendar-view.tsx`, cambio mínimo de 3 líneas + import).
Sin cambios necesarios: KPIs/tarjetas del dashboard y sidebar (no muestran nombres), `/clients` (lista
`User`s, no reservas), Paso 4 del portal (no muestra el nombre del cliente), formulario de reserva (elige
un `User` existente; el backend guarda su nombre en `contactName`). Tests:
`npx tsx --test apps/web/lib/booking-lookups.test.ts`.

## Hito 9 (fix) — horario de apertura (`docs/hitos/09h_fix_business_hours.md`)

El servidor rechaza las solicitudes del PORTAL fuera de `Tenant.businessHours` (en `Tenant.timezone`,
`400 OUTSIDE_BUSINESS_HOURS`); el dashboard NO bloquea, avisa antes de crear. Cero dependencias, endpoints,
migraciones ni colores nuevos.

- **Zona horaria (`lib/zoned-time.ts`, nuevo, `Intl` puro):** `getZonedParts`, `zonedWallTimeToInstant`
  (DST-aware), `isValidTimeZone`. Espejo de la lectura de `apps/api/src/validation/business-hours.rules.ts`
  (MANTENER EN SINCRONÍA: `apps/web` y `apps/api` no comparten código de runtime).
- **Portal (`lib/business-hours.ts`):** la rejilla del Paso 2 ya NO usa la zona del dispositivo. Hoy, weekday y
  "ahora" se leen en el reloj de `tenant.timezone`; `generateTimeSlots(businessHours, durationMin, timeZone,
  now?)` y `slotToIsoStartTime(slot, timeZone, now?)` (firmas cambiadas; llamadores: `step2-schedule.tsx` y
  `app/(public)/[slug]/page.tsx`, una línea cada uno). Antes, un cliente con el móvil en otra zona veía horas
  que el servidor rechazaría (hallazgo H8 de `10b`). Zona inválida => sin huecos. Tests:
  `TZ=UTC npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours.test.ts` (idem `TZ=Europe/Madrid`).
- **Copy del portal:** `lib/booking-error-copy.ts` mapea `OUTSIDE_BUSINESS_HOURS` (recuperación
  "Elegir otro horario" -> Paso 2, igual que `VALIDATION_ERROR`; `handleErrorAction` en `page.tsx`).
  **Título aprobado por el founder (2026-09-18)**; el resto del mensaje (descripción y etiqueta de la acción) es
  texto de trabajo de Developers, sin firma de Marketing, escrito con la disciplina de `08c`: "solicitar", nunca
  "reservar"/"confirmar", sin culpar.
- **Dashboard (`lib/business-hours-check.ts`, `booking-form-dialog.tsx`):** al enviar el formulario de "Nueva
  reserva", `assessBusinessHours(businessHours, timezone, start, end)` (misma semántica que el servidor,
  evaluada en `Tenant.timezone`) devuelve `within` / `unknown` / `outside`. Si `outside`, un `Dialog`
  anidado con `role="alertdialog"` muestra el motivo concreto y dos acciones: "Volver" (foco inicial; también
  Escape; no crea nada) y "Crear de todas formas". Dentro de horario no hay aviso. `unknown` (sin horario
  configurado, zona inválida, tenant no legible) => sin aviso: un aviso permanente en un tenant sin horario
  sería ruido, no información. `TenantScheduleDto` (`types/tenant.ts`) gana `timezone` (el layout ya leía el
  `Tenant` completo). Limitación: el `<input type="datetime-local">` está en la zona del NAVEGADOR y se compara
  en la del tenant; si difieren, el Operator ve horas de su reloj evaluadas en el del negocio (el aviso
  muestra las horas del negocio y su zona).
- **Regla:** cualquier cambio de semántica del horario se hace a la vez en `business-hours.rules.ts` (API),
  `lib/business-hours.ts` (rejilla) y `lib/business-hours-check.ts` (aviso), con sus tests.

## Hito 12 M2 — tope de antelación y rewrite (`docs/hitos/12b_m2_prepilot_hardening.md`)

- **Copy nuevo `BOOKING_TOO_FAR_AHEAD`** (`lib/booking-error-copy.ts`; el API responde `400` cuando el día natural de
  `startTime` (zona del tenant) supera hoy + `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, 14 por defecto). Recuperación
  «Elegir otro horario» -> Paso 2, igual que `VALIDATION_ERROR`/`OUTSIDE_BUSINESS_HOURS` (`handleErrorAction` en
  `app/(public)/[slug]/page.tsx`). **Título, cuerpo y acción son texto de trabajo de Developers, SIN FIRMA DE
  MARKETING**, escrito con la disciplina de `08c` («solicitar», nunca «reservar»/«confirmar», sin culpar, sin cifras: el
  límite es configurable y el API no lo envía). Test: `apps/web/lib/booking-error-copy.test.ts`. Hoy el portal solo
  ofrece «hoy», así que el código no se dispara desde la UI; queda listo para el selector de fechas (M6).
- **El rewrite `/api/:path*` NO propaga la IP del cliente** (medido en Next 16.3.5, `dev` y `start`): no añade
  `X-Forwarded-For` y deja pasar el que traiga la petición. Para que el rate limit distinga clientes hace falta un
  proxy de borde delante de Next que añada la IP real y `TRUST_PROXY=1` en `apps/api` (ver `apps/api/CLAUDE.md`,
  «Endurecimiento previo al piloto»). `API_ORIGIN` se evalúa en `next build`, no en `next start`.
- **Login:** `apps/web/app/(auth)/login/page.tsx` NO se modificó. Un `429` del nuevo límite de intentos cae en su rama
  genérica «No se pudo iniciar sesión. Verifica tus datos e inténtalo de nuevo.» (no distingue del `401`). Es seguro
  pero poco claro para un Operator legítimo bloqueado; un mensaje específico para `429` queda como mejora pendiente
  (fuera de la lista aprobada).

## Pendiente / fuera de alcance de Hito 6

- Cualquier pantalla de negocio (reservas, recursos, servicios, usuarios,
  operadores) — hito posterior.
- Selector de tenant en la UI — por ahora el tenant se resuelve siempre del
  `tenantId` del Operator autenticado (sin selector, un Operator pertenece
  a un único tenant).
- Refresh tokens (ya fuera de alcance desde Hito 5).
- Verificación de la firma del JWT en `proxy.ts` (decisión firme, ver
  `docs/hitos/06_dashboard_skeleton.md`).

## Visibilidad del Operator y copy del panel (Hito 12 M3, `docs/hitos/12c_m3_emails_operator.md`)

Sin endpoints, dependencias ni migraciones nuevas: todo sale de datos que el panel ya cargaba.

- **Contacto del cliente en la reserva (B5).** La tarjeta de la Agenda y el HoverCard del Calendario muestran el teléfono
  del cliente y, solo si existe, su email, como enlaces `tel:` / `mailto:` (`components/dashboard/booking-contact.tsx`,
  `BookingContactInfo`). Datos de `userMap` vía `lib/booking-lookups.ts#getBookingContact` (`GET /api/users` ya devolvía
  `phoneNumber` y `email`); el nombre sigue siendo `contactName ?? user.name`. `buildTelHref` deja solo dígitos y un `+`
  inicial (sin modificadores de marcado); `buildMailtoHref` solo enlaza si pasa `lib/email-format.ts` (nada de `?bcc=`).
  PII: solo en pantalla, NUNCA en logs. El HoverCard sigue siendo solo-ratón: la Agenda es la vía de teclado/táctil.
- **Enlace público del portal (B5).** `components/dashboard/portal-link.tsx` (pie de la barra lateral, solo expandida) muestra
  `{origen}/{slug}` con "Copiar" y "Abrir". El origen sale de `window.location.origin` (`useSyncExternalStore`, sin
  dominios fijos y sin desajuste de hidratación); el slug llega de `layout.tsx` (`getTenantBranding` ahora incluye `slug`).
  Confirmación no intrusiva: el botón pasa a "Copiado" 2 s y una región `role="status"` lo anuncia; si el portapapeles falla
  se selecciona el campo y se avisa. Barra colapsada: no se muestra.
- **Copy (11b):** "Citas de hoy/del día" -> "Reservas de hoy/del día"; el subtítulo con texto de especificación interna se
  sustituyó por uno neutro; menú "Dashboard" -> "Panel"; "Cancelar/Completar cita" (nombre accesible) -> "reserva"; el rol
  se muestra como "Administrador"/"Personal". Login: sin "Tenant"/"Operator" ni `acme-salon`; el `429` del límite de M2 muestra
  "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." (`lib/login-error-copy.ts`, con test; no revela si la
  cuenta existe). Los textos que no venían de Marketing están marcados "sin firma de Marketing" en el doc de cierre.
- **Pendiente:** recuperar contraseña (no existe flujo ni endpoint); moneda en "Ingresos proyectados" (el modelo no tiene
  campo de moneda); "Operator"/"TENANT_ADMIN" siguen visibles en `/team`; la barra colapsada no ofrece el enlace del portal.

## Portal v2, Dirección 1 "Recibo" (Hito 12 M5, `docs/hitos/12d_m5_portal_v2.md`)

Implementa `10a` (Dirección 1) + `10b` (copy y callejones). Sin dependencias, fuentes, endpoints, migraciones ni cambios de
auth. El portal sigue reservando SOLO para hoy (fechas futuras = M6) y lo dice en cada pantalla.

- **Copy: un solo diccionario.** `lib/public-copy.ts` (`PORTAL_COPY`, `copy(clave, variables)`), con las claves estables de `10b`
  §4. **Ninguna cadena de cliente va incrustada en un componente.** Los errores de envío siguen en `lib/booking-error-copy.ts`
  (por `error.code`, nunca el mensaje del backend). Las cadenas SIN firma de Marketing están en `UNSIGNED_COPY_KEYS`
  (`ticket.*`, `step2.group.*`, `ticket.time.value`, `ticket.change.time.aria`, `step2.loadError.title`); un test comprueba léxico
  ("solicitar" antes de enviar, "confirmar" solo con el negocio de sujeto, sin "libre" fuera de las dos frases firmadas, sin
  terminología de nicho ni nombre de plataforma).
- **Tokens.** Un único token nuevo: `--border-strong` (`globals.css`, aditivo; 3,54:1 sobre `--surface`, 3,24:1 sobre `--muted`).
  Fondo de página `--muted`; barra superior, recibo y filas `--surface`. La marca es RELLENO o trazo no textual, nunca texto (R1).
  `lib/public-theme.ts#getPortalBrandColors` = el mismo `getAccessibleBrandColors` evaluado contra `--muted` (el fondo más oscuro
  del portal), no contra `--surface`: un primario pálido ajustado a 3:1 sobre `--surface` medía ~2,8:1 sobre `--muted`.
  Tinte de hover derivado (`color-mix`, sin hex nuevos) en `components/public/styles.ts`.
- **Foco (A2/A5).** `outline` de 2 px `--ink` con offset 2 px, nunca `box-shadow`/`ring` (sobrevive a `forced-colors`).
  `components/ui/button.tsx` (compartido con el dashboard) cambió SOLO su clase de foco: capturas del dashboard con el `button.tsx`
  antiguo y el nuevo, idénticas píxel a píxel salvo el anillo. `outline-none` + `outline-2` NO se pueden combinar en Tailwind v4
  (el estilo se queda en `none`): no usar `outline-none` en un control que deba mostrar foco. El `Button` lleva `transition-all`:
  el anillo aparece con 150 ms (medir el foco tras esperar).
- **Composición.** `PortalHeader` (barra de 4 px + placa de logo 48 px + nombre 2 líneas con `title` + "Paso n de 3"),
  `TicketSummary` (recibo "Tu solicitud": líneas Servicio/Horario/Contacto, "Cambiar" por línea, líneas pendientes solo ≥1024 px,
  `aria-hidden`), `EmptyState`, `LoadError`, `TimeSlotGrid` (4 columnas, Mañana/Tarde solo si hay ambos grupos). CTA del paso 3
  `position: sticky` (no `fixed`) en móvil, con la frase de expectativa encima; el `<form>` es `relative` por el honeypot.
- **Estado del embudo en funciones puras y testeadas.** `lib/business-hours.ts#getTodayStatus`/`diagnoseSlots` (cerrado hoy /
  ya pasó la última hora / no cabe el servicio) y `lib/public-funnel.ts#getStep1View` (lista, carga, error de carga, catálogo
  vacío, cerrado, ya pasó). **Un fallo de red al cargar servicios/recursos NUNCA se pinta como "sin servicios"** (`LoadError`
  con "Reintentar"). El estado "hoy" depende del reloj y el componente se renderiza también en servidor: se lee con
  `useSyncExternalStore` (snapshot de servidor fijo "open") para no provocar un error de hidratación.
- **Atrás.** Todo lo escrito vive en el estado de `page.tsx`: "Cambiar servicio"/"Cambiar horario" del recibo no pierden nada
  (mismo servicio conserva el hueco; otro servicio lo descarta). El botón "atrás" del navegador NO se intercepta (sale del portal).
- **Errores de campo:** el mensaje va en `--ink` con icono `--destructive`, no en texto `--destructive` (4,38:1 sobre `--muted`).
- **Pruebas nuevas:** `lib/business-hours-diagnosis.test.ts`, `lib/public-funnel.test.ts`, `lib/public-format.test.ts`,
  `lib/public-copy.test.ts`, `lib/public-contrast.test.ts` (40 casos; contraste con 9 primarios extremos, mecanismo real).

## Portal v2 — selector de día (Hito 13 M6, `docs/hitos/13c_m6_future_dates.md`)

Extiende la Dirección 1 para aceptar un DÍA OBJETIVO además de "hoy". Decisión de arquitectura tomada por CEO+CTO
tras `docs/hitos/13a_appsec_review_consolidada.md` (hallazgo M6-1): **NO se sondea disponibilidad contra el `POST`
real** (crearía `Booking`s `PENDING` reales y autobloquearía al cliente contra su propio tope de 3 pendientes) **ni
se construye ningún endpoint nuevo de disponibilidad** (gate 4.4 sin aprobar). Los huecos se siguen calculando en el
CLIENTE a partir de `Tenant.businessHours` + duración; el chequeo real sigue siendo el `POST .../bookings` (puede
devolver `409 CONFLICT`, `400 OUTSIDE_BUSINESS_HOURS` o `400 BOOKING_TOO_FAR_AHEAD`). **Cero cambios en `apps/api`.**

- **`lib/business-hours.ts`**: `generateTimeSlots`/`getTodayStatus`/`diagnoseSlots`/`slotToIsoStartTime` ganan un
  parámetro opcional `daysAhead` (default `0` = hoy, ningún llamador previo tocado). `daysAhead` son días naturales
  del calendario del TENANT (misma técnica de conteo de días que `booking-advance.rules.ts#localDayNumber`, ahora
  también en el cliente: `calendarDayNumber`/`dayNumberToCalendarDate`/`formatCalendarDate`, exportadas). Para
  `daysAhead > 0` NO se aplica la tolerancia de reloj de 5 min de "hoy" (un día futuro no puede tener huecos "ya
  pasados"); `getTodayStatus` nunca devuelve `pastLast` para un día futuro (solo `open`/`closed`).
- **`lib/public-advance.ts` (nuevo)**: réplica en el cliente del tope de antelación del servidor
  (`apps/api/src/validation/booking-advance.rules.ts` + `security-config.ts#parseMaxAdvanceDays`/
  `DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS=14`). **Limitación declarada, no asumida:** el API NO envía su
  `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` a ningún cliente (confirmado en `13a`) y este hito no podía añadir un endpoint
  ni un campo de DTO para exponerlo (sería tocar `apps/api`, fuera de alcance). El cliente lee su PROPIA variable,
  `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (opcional, default 14 — el mismo default del servidor, así que un
  despliegue sin configurar ninguna de las dos coincide por construcción). Si un despliegue cambia una sin la otra,
  el selector puede ofrecer un día que el servidor rechaza (o esconder uno que aceptaría) — es un riesgo de
  producto/UX, no de seguridad: el servidor sigue siendo la única fuente de verdad y valida cada request de forma
  independiente. `getSelectableDateRange(timeZone, now, maxDays)` da `min`/`max` (`YYYY-MM-DD`) para el
  `<input type="date">`; verificado con un caso límite real (ver abajo): `max` = hoy + `maxDays` INCLUSIVE (el
  servidor acepta `daysAhead <= maxDays`, no `< maxDays` — con el default 14, hoy+14 se acepta y hoy+15 se
  rechaza, confirmado leyendo `booking-advance.rules.ts` y con un `400 BOOKING_TOO_FAR_AHEAD` real contra Postgres).
  `dayLooksDifferentOnDevice(timeZone, daysAhead, now)` (H5, `09h` §6): solo compara cuando `daysAhead === 0` (la
  única vez que el copy dice "hoy", que podría estar mal cerca de medianoche con el dispositivo en otra zona) —
  para cualquier otro día el copy ya nombra la fecha explícita, así que NUNCA hay nada que avisar (bug real
  encontrado y corregido durante la verificación en navegador: una versión anterior avisaba en TODO día futuro).
- **Selector en el paso 2** (`step2-schedule.tsx`): `<input type="date" min max>` nativo, `min`/`max` de
  `getSelectableDateRange`; cambiar de día limpia el hueco elegido (`onSelectDate`, mismo patrón que
  `onChangeService`). Los 3 estados vacíos (`cerrado`/`ya pasó`/`no cabe`) son conscientes del día: `pastLast` solo
  existe para hoy (por construcción de `getTodayStatus`); `closed`/`noFit` tienen variante "día futuro" con la
  fecha explícita en vez de "hoy" (`step2.empty.closed.future.title`/`step2.empty.noFit.future.title`).
- **Recibo y paso 4 conscientes del día**: `TicketSummary`/`Step4Confirmation` reciben `isToday`/`daysAhead` +
  `dayParts` (calculados una vez en `page.tsx` con la MISMA aritmética que la rejilla) y eligen entre la variante
  "hoy" (`ticket.time.value`/`step4.body`) y la de fecha explícita (`ticket.time.value.futureDate`/
  `step4.body.futureDate`).
- **Gate de Step 1 retirado (cambio de comportamiento deliberado).** El aviso previo de `10b` S5 ("hoy no queda
  nada, no gastes un tap") BLOQUEABA el paso 1 antes de M6 — con selector de día, "hoy está cerrado" ya NO es un
  callejón sin salida (el cliente puede elegir servicio y luego otro día). `lib/public-funnel.ts#getStep1View`
  perdió el parámetro `today` y los estados `closed`/`pastLast` (ahora solo `loading`/`list`/`loadError`/
  `emptyCatalog`); `Step1Service` recibe `todayStatus` aparte y pinta un AVISO NO BLOQUEANTE encima de la lista
  (reutiliza `step1.closedNow.*.title`, sin cambios) — la lista de servicios sigue siendo usable debajo.
- **Copy (`docs/hitos/13b_copy_signoff.md`, firma de Marketing).** Las 9 claves `SIN FIRMA` de M5
  (`ticket.*`/`step2.group.*`/`step2.loadError.title`) quedan FIRMADAS (texto sin cambios) y salen de
  `UNSIGNED_COPY_KEYS`. `step1.subtitle`/`step2.h2` pasan a la variante "(con selector)" de `10b` (verbatim /
  quitar "de hoy"). `booking-error-copy.ts`: `OUTSIDE_BUSINESS_HOURS.body` y `BOOKING_TOO_FAR_AHEAD.body`
  firmados (13b §2/§3); `DEFAULT_COPY.body` y `CONFLICT.body` corregidos (choque léxico de 13b §4: "siga libre" →
  "no ha llegado a enviarse"; "ha reservado" → "ha solicitado" — con test léxico nuevo, antes sin cobertura).
  `BOOKING_TOO_FAR_AHEAD.actionLabel` → "Elegir otra fecha" (decisión de M6 que `13b` dejó explícitamente pendiente
  de esta UI). Nuevas SIN FIRMA en `UNSIGNED_COPY_KEYS`: `step2.dayLabel.future`, `step2.empty.noFit.future.title`,
  `step2.empty.closed.future.title`, `step2.timezoneNote`, y dos claves EXISTENTES corregidas por M6
  (`step1.closedNow.{pastLast,closed}.body`: ya no dicen "vuelve a intentarlo [mañana/otro día]", inexacto con
  selector de día). `ticket.time.value.futureDate` (texto exacto de `13b`) y `step4.body.futureDate` (sustitución
  mecánica que `10b` ya autorizaba para ese campo) SÍ están firmadas.
- **Verificación en navegador real** (Chromium vía Playwright fuera del repo, API+Postgres reales, tenant
  `h13m6-12270`, servicio 60 min, `businessHours` lun-sáb 09-20 / dom cerrado): elegir un día futuro dentro del
  tope (miércoles 30 sep, hoy+2) → huecos calculados, recibo/paso 4 con fecha explícita, `POST` real `201`;
  último día permitido (hoy+14, lunes 12 oct) → `201` real; día siguiente al tope (hoy+15) no se puede
  seleccionar en el `<input type="date">` (`min`/`max` nativos + guarda propia en `handleDateChange`); un cliente
  deliberadamente desincronizado (`NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS=20` contra un API con el tope real en 14)
  reproduce un `400 BOOKING_TOO_FAR_AHEAD` REAL con el copy firmado renderizado en la banner; un `400
  OUTSIDE_BUSINESS_HOURS` REAL contra un domingo cerrado (vía intercepción de la petición real con
  `page.route`, ya que la UI correctamente nunca ofrece ese día) también con el copy correcto. Día futuro
  cerrado (domingo) muestra el estado vacío con fecha explícita, sin nota de zona horaria (no es "hoy"). Sin
  scroll horizontal a 320/360/768/1280 con el selector visible; foco de teclado con `outline` visible en el
  `<input type="date">`; honeypot intacto (presente, `tabIndex=-1`, no autocompletable).
- **NO verificado** (declarado): Safari/Firefox (solo Chromium); lector de pantalla; dispositivo móvil real;
  build de producción (`next start`) probado en navegador (solo `next build` estático); el caso genuino de H5
  (dispositivo en zona distinta a la del tenant cerca de medianoche) solo se verificó con test unitario
  inyectando el reloj, no con el reloj real del sistema del navegador en otra zona.

## `types/tenant.ts` gana `coverImageUrl`/`currencyCode` (Hito 17, gate 4.1 aprobado, `docs/hitos/17a_tenant_schema_migration.md`)

`TenantBrandingDto` (el DTO que mira la forma real de `GET`/`PATCH /api/tenants/:id/branding`) gana
los 2 campos aditivos nuevos de `Tenant` (ver `apps/api/CLAUDE.md`), para no quedar desincronizado del
JSON real que ya devuelve el backend. **Ningún componente los lee ni los escribe todavía** —
`/settings` (`app/(dashboard)/settings/page.tsx`) sigue enviando solo `logoUrl`/`primaryColor`/
`secondaryColor` en su `PATCH` (el endpoint es `.partial()`, así que omitirlos es válido y no los
toca). Cablear un input de portada o de moneda en `/settings`, un selector de Mood, o un panel de
Finanzas es trabajo de un hito posterior — deliberadamente fuera de alcance aquí (no tocado:
`components/public/**`, `components/dashboard/sidebar.tsx`).

## `/finanzas` — panel de analítica del negocio (Hito 17b, `docs/hitos/16d_finanzas_analytics_spec.md`, `docs/hitos/17c_finanzas_panel.md`)

Ruta nueva `app/(dashboard)/finanzas/` (`page.tsx` + `finanzas-cards.tsx`), consumiendo el endpoint
AUTENTICADO nuevo `GET /api/analytics/finance` (ver `apps/api/CLAUDE.md`). Mismo patrón
fetch-on-mount que `/resources`/`/services`/`/clients` (`react-hooks/set-state-in-effect`: sin
`setState` antes de un `await`, `cancelled` guarda contra un set tras desmontar) — es una vista de
SOLO LECTURA, ningún `apiPost`/`apiPatch` en esta página. `proxy.ts` gana `/finanzas/:path*` en el
allowlist (regla obligatoria de este archivo — ver arriba) y `apps/api/src/validation/tenant.rules.ts#RESERVED_TENANT_SLUGS`
gana `"finanzas"` (evita que un `Tenant.slug` futuro colisione con esta ruta estática, mismo mecanismo
que ya protege `clients`/`resources`/etc.). **No toca** `components/dashboard/sidebar.tsx` (el enlace
de navegación lo añade la tarea paralela de Hito 17, Moods/Dashboard) ni `app/globals.css`.

- **Moneda real, por fin.** `Service.price` siempre existió (`Decimal` no-nullable) — lo que NO
  existía hasta el Hito 17a era un `Tenant.currencyCode` real con el que formatearlo. Antes de este
  hito, la única cifra monetaria del dashboard (`app/(dashboard)/page.tsx`, "Ingresos proyectados
  hoy") se pintaba con un `toFixed(2)` desnudo, sin símbolo. `lib/finanzas-format.ts#formatCurrencyAmount`
  es el primer sitio de este código que convierte un precio en una cadena de moneda real y correcta
  vía `Intl.NumberFormat("es-ES", { style: "currency", currency: tenant.currencyCode })` — nunca un
  `"$"`/`"€"` fijo. Un `currencyCode` bien formado (3 letras, pasa `isValidCurrencyCode` en el
  backend) pero no reconocido por `Intl` cae a `"<importe> <código>"` en vez de lanzar y romper todo
  el panel. `currencyCode` viaja en la MISMA respuesta de `/api/analytics/finance` (no una segunda
  petición a `/api/tenants/:id`) porque cada cifra monetaria de la vista lo necesita.
- **Bento, sin rejilla rígida.** `finanzas-cards.tsx` sigue el espíritu de
  `docs/hitos/16a_design_blueprint.md` §3 (tamaño de celda = jerarquía, sin tablas rígidas por
  defecto, glassmorphism prohibido en paneles permanentes) con composición propia de esta tarea —
  ningún pixel-perfect venía dado. Proyección de ingresos es la celda más ancha (2 columnas, el dato
  más urgente); matriz de servicio y alertas de churn ocupan la fila siguiente a 2 columnas cada una.
- **4 métricas de `16d`, tratamiento honesto de "datos insuficientes":** ningún estado vacío se pinta
  como `0%`/`-100%` — recurrencia, variación de actividad y matriz de servicio muestran
  explícitamente "Datos insuficientes" (`FinanceRecurrence.status`/`FinanceActivityVariation.status`/
  tier `"sin_datos"`) cuando el schema no da suficiente historial, réplica exacta de la regla que
  `apps/api/src/validation/finance-analytics.rules.ts` calcula server-side — esta página nunca
  reinterpreta ni recalcula esos estados, solo los formatea.
- **`types/finance.ts`** (nuevo) — DTOs mano-a-mano con `apps/api/src/services/finance-analytics.service.ts#FinanceAnalyticsDto`,
  mismo patrón "hand-picked, no 1:1 con Prisma" que `types/tenant.ts`. `apps/web`/`apps/api` no
  comparten código de runtime (ver sección "Zona horaria" arriba) — mantener en sincronía a mano si
  cualquiera de los dos cambia.
- **Tests:** `lib/finanzas-format.test.ts` (12 casos: EUR vs. USD renderizan visiblemente distinto,
  código no reconocido no lanza, signo `+`/`-` de variaciones, singular/plural de "días"). Verificado
  en navegador real (Chromium/Playwright fuera del repo) contra 2 tenants de prueba reales, uno EUR y
  uno USD, con datos variados en Postgres — capturas y comparación manual en
  `docs/hitos/17c_finanzas_panel.md`.

## Motor de Moods + Bento Box (Hito 17a, `docs/hitos/16a_design_blueprint.md` §4, `docs/hitos/16c_dev_technical_feasibility.md`, `docs/hitos/17b_moods_engine_dashboard.md`)

Sistema de 3 "Moods" (`contemporaneo`/`editorial`/`artesanal`) que cambia carácter tipográfico, radios,
espaciado y movimiento del Dashboard. **El color de marca NUNCA cambia por Mood** — sigue derivándose
al 100% de `getAccessibleBrandColors()` (`lib/contrast.ts`), inyectado como un `style` independiente
en el MISMO elemento. Cero fuentes nuevas/autohospedadas (restricción explícita de esta fase — solo
`Geist`/`Geist Mono`, ya instaladas); cero dependencias nuevas; cero migración (`mood` vive en
`Tenant.configJson.mood`).

- **Mecanismo:** atributo `data-mood="contemporaneo"|"editorial"|"artesanal"` en el `<div>` shell de
  `app/(dashboard)/layout.tsx` (NO en `<html>` — deliberado, así el Portal público `(public)/[slug]/`
  queda intacto), resuelto server-side por request desde `tenant.configJson.mood`
  (`lib/mood.ts#parseMood`, default `"contemporaneo"` para todo tenant sin Mood elegido — cero
  regresión). `app/globals.css` define un bloque `[data-mood="..."]` por Mood con: `--radius`
  (reescala TODA la escala `--radius-sm..4xl` vía `@theme inline`, cero clases Tailwind tocadas),
  `--radius-corner-accent` (solo `artesanal` lo usa con un valor distinto — la asimetría de esquina),
  una escala `--space-xs..xl` NOMBRADA (nueva, NO retroactiva — ver limitación abajo), `--motion-duration-base`/
  `--motion-ease-base` (timing de confirmaciones/transiciones, varía por Mood) y `--font-mood-heading*`
  (familia/peso/tracking/mayúsculas — SOLO `Geist`/`Geist Mono`, nunca una fuente nueva; `artesanal`
  reutiliza `--font-geist-mono` para titulares/datos, per `16a` §4.1). `--motion-duration-hover`
  (120ms) y `--motion-duration-shake` (220ms) son Mood-INVARIANTES (`16a` §5.2: el hover es una regla
  universal, no por Mood), definidos una sola vez en `:root`.

  **BUG REAL encontrado y corregido en verificación de navegador:** `--radius-lg` (y el resto de
  `--radius-sm..4xl`, tokens derivados bajo `@theme inline`) se sustituye UNA VEZ en `:root` y todo
  descendiente hereda esa cadena ya resuelta — redeclarar `--radius` bajo `[data-mood="..."]` NO
  cambia retroactivamente lo que `--radius-lg` resuelve para un descendiente. La utilidad `rounded-lg`
  de Tailwind no cae en esta trampa (compila directamente a `border-radius: var(--radius)`, verificado
  con `getComputedStyle` real) — SOLO el CSS/estilo inline escrito a mano que referenciaba
  `var(--radius-lg)` (la celda Bento "hero" con esquina asimétrica, el preview del selector de Mood)
  se congelaba. Corregido: ambos usan `var(--radius)` directamente. Regla para código futuro: **para
  cualquier custom property nueva que dependa del Mood activo, usa siempre `var(--radius)` (el token
  base), nunca `var(--radius-lg)`/`--radius-sm`/etc.**

- **Persistencia (`configJson`, sin migración):** `PATCH /api/tenants/:id/branding` (mismo endpoint
  del Hito 7/17, extensión — ver `apps/api/CLAUDE.md`) gana `mood` (`z.enum`, `apps/api/src/schemas/tenant.schema.ts`).
  `tenant.service.ts#updateTenantBranding` es el ÚNICO sitio que escribe `configJson.mood`: lee el
  `configJson` ACTUAL del tenant y hace spread (`{ ...actual, mood }`), nunca lo reemplaza entero —
  así cualquier otra clave que una futura feature guarde ahí sobrevive. `apps/web/lib/mood.ts#parseMood`
  (puro, testeado, `mood.test.ts`) narrows el `unknown` de `TenantBrandingDto.configJson`/
  `TenantBrandingInfo.configJson` (Prisma `Json`) a un `Mood` real, default `"contemporaneo"` ante
  cualquier valor ausente/malformado — nunca un `as Mood` sin verificar, mismo patrón que
  `lib/calendar-range.ts#parseBusinessHours`.

- **UI (`/settings`):** selector de Mood (`role="radiogroup"`, 3 `role="radio"`) con vista previa EN
  VIVO — cada opción tiene su propio `data-mood={value}` en una caja pequeña que re-dispara el motor
  de tokens real (no una maqueta), teñida con el color de marca REAL del tenant (misma
  `getAccessibleBrandColors` que la vista previa de color ya usaba). Copy (`lib/mood.ts#MOOD_LABELS`)
  deliberadamente agnóstico de nicho — el mapeo sector→Mood de `16a` NUNCA se expone aquí (`16` §5).
  Campo `coverImageUrl` (URL, mismo patrón que `logoUrl`) cableado por primera vez — el backend ya lo
  aceptaba desde el Hito 17 (migración previa), solo faltaba la UI.

- **Bento Box, decisiones por pantalla (documentadas también en `17b`):**
  - **`/` (panel principal):** los 3 `KpiCard` dejaron de ser 3 rectángulos iguales — "Pendientes" es
    la celda HERO (2×2, tipografía del Mood, `data-tone="hero"`), "Reservas"/"Ingresos" son celdas
    secundarias. Es la ÚNICA celda con la esquina asimétrica de `artesanal` en producción (regla CSS
    pura `[data-mood="artesanal"] [data-tone="hero"]`, cero JS Mood-aware en el componente).
  - **`/resources`:** `DataTable` → grid de tarjetas Bento (`InitialsAvatar` con color determinista
    por nombre, nunca de la marca). Decisión: `Resource` es de baja cardinalidad y una sola columna de
    texto — exactamente el caso que `16a` §3.2 señala como NO necesitando tabla. Estado vacío = celda
    de pleno derecho con CTA. Límite de rendimiento: >40 tarjetas visibles desactiva la animación de
    hover (`MAX_ANIMATED_CARDS`, `16c` §3.2).
  - **`/services`:** `DataTable` se MANTIENE — decisión opuesta, razonada: `durationMin`/`price` son
    cifras reales que se benefician de alineación tabular (`16a` §3.4), convertirlas a prosa por
    tarjeta sería una regresión. `DataTable` ya usa `rounded-lg` (Tailwind), así que ya re-skinea por
    Mood sin cambios.
  - **Sidebar:** enlace nuevo "Finanzas" → `/finanzas` (ruta construida en paralelo por el otro agente
    de este hito, `hito17-finanzas-panel`; `proxy.ts`/`RESERVED_TENANT_SLUGS` ya la registran). Colapso
    y hover del nav ahora usan los tokens de movimiento del Mood en vez de `duration-150` fijo.

- **Capa táctil:** `.tactile-success`/`.tactile-error-shake` (nuevas, `app/globals.css`) — SOLO
  `transform`/`opacity`, `prefers-reduced-motion` las desactiva sin excepción (verificado: bajo
  `reducedMotion: "reduce"` de Playwright, `transitionDuration` de la celda hero cae a `0s`). Hover de
  KPIs/tarjetas de Recursos: `transform: translateY`, nunca `width`/`height`/`padding`. El foco sigue
  DOS patrones legítimos y preexistentes: `components/ui/button.tsx` usa `outline` nativo (Hito 12
  M5), el sidebar y el nuevo selector de Mood usan `focus-visible:ring-2` (box-shadow) — ambos
  verificados visibles con teclado real en los 3 Moods.

- **Limitación declarada (`16c` §1.2, NO resuelta aquí):** la escala `--space-*` es NUEVA y NOMBRADA
  pero solo alimenta las superficies Bento construidas en este hito (KPIs, tarjetas de Recursos,
  selector de Mood) — NO se retroactivó a cada `p-4`/`gap-3` existente en la app (sería tocar
  virtualmente cada componente visual, proyecto aparte per `16c` Fase 6).

- **NO verificado (declarado):** Safari/Firefox (solo Chromium vía Playwright), móvil real, lector de
  pantalla. Ver `docs/hitos/17b_moods_engine_dashboard.md` para la salida completa de la verificación.

## Tipografías reales por Mood, autohospedadas (Hito 18b, `docs/hitos/18a_fonts_selection.md`, `docs/hitos/18b_fonts_selfhost.md`)

Cierra la Fase 2 que `17a`/`16c` §1.3 dejaron pendiente: sustituye el placeholder de Geist de
Editorial/Artesanal por las 2 familias reales que `18a` seleccionó y cierra, vía `next/font/local`
(nunca `next/font/google` — esa restricción de `16c` §1.3 sigue en pie: no admite carga dinámica por
tenant). Contemporáneo NO cambia (`18a` §1.1: Geist ya ES su carácter real, no una aproximación).
Cero dependencias nuevas (`next/font/local` viene con Next.js), cero migración, cero endpoint nuevo.

- **Qué familia por Mood:** Editorial → **Fraunces** Roman Variable (1 archivo, ejes `wght` 100-900 +
  `opsz`/`SOFT`/`WONK` en la misma instancia), SOLO titulares (`--font-mood-heading`) — cuerpo/datos
  siguen en Geist Sans, sin cambio. Artesanal → **Space Mono** Bold (1 archivo estático, ÚNICO peso
  que este Mood usa), titulares Y datos (`--font-mood-heading`) — cuerpo sigue en Geist Sans. Ambas
  SIL OFL 1.1 (Google Fonts), descargadas como subset `latin` desde `fonts.gstatic.com` (mismo binario
  que serviría `next/font/google`, solo fijado localmente).
- **Dónde viven los archivos:** `apps/web/app/fonts/fraunces/Fraunces-Roman-Variable.woff2` +
  `OFL.txt`, `apps/web/app/fonts/space-mono/SpaceMono-Bold.woff2` + `OFL.txt` — el `OFL.txt` de cada
  carpeta es el texto real de licencia de esa familia (copyright/año/proyecto correctos, verificados
  contra `github.com/google/fonts`, no un texto genérico), cumpliendo el único requisito real de la
  OFL (conservar el aviso junto al archivo — nunca atribución visible en la UI).
- **DÓNDE se declaran (decisión deliberada, no arbitraria): `app/(dashboard)/layout.tsx`, NO
  `app/layout.tsx`.** `[data-mood="..."]` (y por tanto `--font-mood-heading`) solo existe en el shell
  `<div>` de `(dashboard)/layout.tsx` — nunca en `<html>` (regla de `17a`, ver el comentario de ese
  archivo: "así el Portal público queda intacto"). `next/font/local` descarga un archivo cuando ese
  archivo se usa realmente para pintar texto en la página cargada — declarar `frauncesRoman`/
  `spaceMonoBold` en el layout RAÍZ (donde vive `Geist`, usado en TODA la app incluido `/login` y el
  portal público) los habría convertido en peso muerto para esas 2 superficies, que nunca renderizan
  un solo carácter con ellos. **Bug real encontrado durante la verificación en navegador de este mismo
  hito** (no solo capturas: medición real de red con Playwright, 2 veces — `next dev` y `next start`):
  con los 2 fonts declarados en `app/layout.tsx` (primer intento), `/login` y `/{slug}` (portal
  público, superficie móvil/anónima) descargaban igualmente los ~138 KB de Fraunces+Space Mono aunque
  nunca los usan — corregido moviendo ambas declaraciones a `(dashboard)/layout.tsx` y aplicando
  `.variable` al MISMO `<div data-mood>` que ya lleva el `style` de marca (nunca a `<html>`).
  Reverificado tras la corrección: `/login` y el portal público vuelven a descargar solo lo que ya
  descargaban antes de este hito (Geist Sans + Geist Mono, ~51 KB); ninguna de las 2 fuentes nuevas
  aparece en su red — confirmado en `next dev` Y en un `next start` real sobre el build de producción.
- **Corrección de peso (el riesgo que `18a` §4.1 pedía corregir antes de cablear):** `globals.css`
  `[data-mood="artesanal"]` fijaba `--font-mood-heading-weight: 600` — un peso que Space Mono NO
  tiene (solo 400/700). Corregido a `700` en el MISMO cambio que conecta la fuente real, para que el
  navegador nunca caiga en negrita sintética. Verificado con `getComputedStyle` real: `font-weight:
  700` en el elemento hero de Artesanal, glifo de trazo real (no faux-bold).
- **Peso medido por Mood** (red real, Playwright, `next start` de producción — no una estimación):
  Contemporáneo **51.2 KB** (Geist Sans + Geist Mono, sin cambio respecto a antes de este hito),
  Editorial **169.3 KB** (+118.1 KB de Fraunces Roman Variable), Artesanal **67.5 KB** (+16.3 KB de
  Space Mono Bold). Los 4 archivos de fuente posibles nunca se descargan juntos en una misma carga:
  solo el Mood activo del tenant añade su propio extra sobre la base Geist compartida.
- **Verificación honesta en navegador real** (Chromium/Playwright, sesión real con login —
  `tenantSlug=h18-fonts-verify`, `POST /api/tenants` + `npm run seed:operator` contra Postgres real,
  nunca datos inventados): `getComputedStyle(...).fontFamily` del valor de la celda hero confirma
  `"Geist, ..."` en Contemporáneo, `"frauncesRoman, ..."` en Editorial, `"spaceMonoBold, ..."` en
  Artesanal — 3 pilas de fuente realmente distintas, no el mismo Geist con otro peso. El selector de
  Mood de `/settings` (las 3 vistas previas en vivo, una captura) hace la diferencia visualmente
  evidente sin necesidad de cambiar de tenant. Contraste de marca probado con 2 colores extremos
  (`#000000` y `#FFF3A8`, los mismos casos límite de `lib/contrast.test.ts`) en los 3 Moods vía
  `PATCH /api/tenants/:id/branding` real + recarga: `--brand-primary`/`--brand-on-primary` resuelven
  IDÉNTICOS en los 3 Moods para el mismo color de entrada (`#000000` → sin corrección, blanco sobre
  negro; `#FFF3A8` → corregido a `#a89100` con texto negro) — confirma que el eje de Mood y el eje de
  color de marca siguen siendo independientes, sin regresión del mecanismo de `lib/contrast.ts`.
- **NO verificado (declarado):** Safari/Firefox (solo Chromium), lector de pantalla, dispositivo móvil
  real, `prefers-reduced-motion` (fuera de alcance de este hito, ya cubierto por `17b`), itálica de
  Fraunces (diferida desde `18a` §3, no descargada — no hay ningún uso en producción hoy que la
  necesite). Ver `docs/hitos/18b_fonts_selfhost.md` para la salida completa de cada comando y captura.

## Portal público — split-screen de escritorio ancho (Hito 18c, `docs/hitos/16a_design_blueprint.md`
§2, `docs/hitos/16b_marketing_cro_review.md`, `docs/hitos/18c_portal_splitscreen.md`)

Evoluciona la Dirección 1 "Recibo" (`10a`/`12d`, intacta) en escritorio MUY ancho, sin tocar su
lógica, su copy firmado ni el honeypot. Cero dependencias, endpoints ni migraciones nuevas.

- **Dónde vive:** `components/public/portal-cover-panel.tsx` (nuevo) + un wrapper añadido en
  `app/(public)/[slug]/page.tsx`. Nada de `components/dashboard/**`/`app/(dashboard)/**` tocado.
- **Breakpoint: `min-[1440px]:`, no `≥1280px`.** `16a` §2.1 citó "≥1280px" como ejemplo; `16b` §1.2/§4
  midió que un split 50/50 a ese ancho deja la columna del formulario en ~640px, muy por debajo de los
  960px que `10a` §3.3 ya usa como contenedor real de escritorio, y pidió explícitamente O un mínimo
  duro para esa columna O subir el breakpoint por encima de 1280px. Esta implementación hace ambas
  cosas a la vez, por construcción: la columna del formulario (`<main>`) se fija a EXACTAMENTE 960px
  (`min-[1440px]:w-[960px] min-[1440px]:shrink-0`, nunca un porcentaje), y el breakpoint es 1440 porque
  1440 − 960 = 480px, el mínimo elegido para que el panel de imagen nunca sea una astilla. Por debajo
  de 1440px — incluido TODO el rango de escritorio 1024-1439px que ya existía — el layout es
  BYTE-A-BYTE el mismo de antes de este hito (diff de píxeles a 375/360px: `0` diferencias).
- **`PortalCoverPanel`** (mitad izquierda, `aria-hidden="true"` — el nombre del tenant SIEMPRE es
  accesible como texto real vía la cabecera y el H1, sin cambios; este panel es ambiente, nunca la
  única vía de leer nada, extendiendo a la tipografía la misma regla que `16a` §2.3 ya daba para una
  foto): 3 variantes, nunca un degradado genérico ni un monograma inventado — foto real
  (`Tenant.coverImageUrl`) con velo de marca (`color-mix` con `--brand-primary`, nunca negro) si carga;
  si no, logo (si existe) sobre una composición tipográfica del nombre; si tampoco hay logo, solo la
  composición tipográfica. Techo de peso visual (`16b` §1.3/§4): `aria-hidden`, peso 500 (vs. `700` del
  H1), `text-ink/75` — medido con 9+ combinaciones de color extremo en navegador real, contraste
  6,98:1-7,83:1 en los casos más extremos probados (`#FFF3A8`, `#0A0F2C`), nunca el elemento de mayor
  peso de la composición. Regla de nombres de 60+ caracteres (`10a`/`10b` §8.5, extendida por `16b`
  §1.3 a esta superficie): `line-clamp` + `break-words`, verificado con un nombre real de 75 caracteres
  sin desbordar ni producir scroll horizontal. Logo nunca escalado por encima de su resolución nativa
  (`16a` §2.3): CSS puro (`max-width`/`max-height` sin `width`/`height` explícitos, cero JavaScript de
  medición) — verificado con un logo de 48×48px (queda en 48×48) y uno de 900×900px (baja a 220×220).
- **BLOQUEO declarado y ya CERRADO** (tarea de cierre `hito18-expose-cover-image`):
  `apps/api/src/controllers/public-tenant.controller.ts#getPublicTenant` (`GET
  /api/public/tenants/:slug`, el ÚNICO endpoint que alimenta el portal) al principio de esta fase NO
  exponía `coverImageUrl`, confirmado leyendo el archivo. Se extendió con el mismo patrón que el ya
  público `logoUrl`, y `types/public.ts#PublicTenantDto` pasó de `coverImageUrl?: string | null`
  (tipo, no dato) a `coverImageUrl: string | null` obligatorio, coincidiendo byte a byte con lo que
  el backend real devuelve. Verificado contra Postgres real: con la URL fijada aparece en la
  respuesta; con `null` aparece explícito, nunca omitido. Hoy cualquier tenant real que fije
  `coverImageUrl` desde `/settings` puede mostrar su foto real en el portal — el camino ya no
  depende de la inyección SSR descrita abajo, que fue el método de verificación mientras el bloqueo
  estaba abierto.
- **Verificación en navegador real** (Chromium/Playwright, 7 `Tenant`s reales vía `POST /api/tenants` +
  `seed:operator` + `PATCH`/servicio real, Postgres real — nunca datos inventados; capturas y salida
  completa en `18c`): split visible solo a partir de 1440px, columna del formulario medida en 960px
  reales exactos en 1440/1600px; móvil (`375`/`360px`) con diff de píxeles `0` contra un build del
  commit previo a este hito (mismo checkout, mismo build, comparado antes/después); nombre de 75
  caracteres sin overflow; logo nativo 48×48 sin escalar, logo 900×900 capado a 220×220; contraste
  tipográfico verificado con 2 colores de marca extremos; foco de teclado y honeypot del Paso 3
  intactos. La foto real (`coverImageUrl`) se verificó inyectando el campo en el payload RSC ya
  servido por SSR antes de que llegue al navegador (el DTO real no lo envía — ver BLOQUEO arriba):
  carga a pantalla completa, se recorta correctamente al panel, y una imagen que falla en cargar
  (`data:` URI corrupta) cae al fallback tipográfico en vivo (mismo patrón `onError` que
  `portal-header.tsx#TenantLogo`).
- **NO verificado (declarado):** Safari/Firefox (solo Chromium), lector de pantalla, dispositivo móvil
  real (`coverImageUrl` real end-to-end contra el DTO público SÍ se verificó, ver arriba), los 3
  Moods visualmente en el portal (confirmado que NO aplica: `[data-mood]` solo existe en el
  shell de `(dashboard)/layout.tsx`, nunca en el portal — `--font-mood-heading` que
  `PortalCoverPanel` consume con `var(..., fallback)` resuelve siempre al fallback `--font-geist-sans`
  hoy, verificado).

## Moods de composición (Hito 20, `docs/hitos/20d_moods_composicion_implementacion.md`)

- **Regla:** una pieza nueva de portal o panel que deba variar por Mood se añade al contrato de
  `types/mood-components.ts` y a LOS TRES Moods (`components/public/moods/*` o
  `components/dashboard/moods/*`); el registro no compila si falta una. El estado, las peticiones y los
  errores nunca viven en una pieza de Mood: van en `hooks/use-booking-funnel.ts` (portal) o en
  `app/(dashboard)/page.tsx` (panel, `handleTransition`).
- Portal: `data-mood` y la clase de fuente en el contenedor raíz de `app/(public)/[slug]/layout.tsx`;
  `mood` llega en `PublicTenantDto` (`lib/public-api.ts` lo valida con `parseMood`). Las piezas viven en
  `components/public/moods/` por el límite de imports de ESLint del portal.
- Panel: `lib/dashboard-mood-context.tsx` (Mood + slug desde el layout). La navegación cambia por Mood
  (`DashboardSidebar` `variant="grouped" | "block"`, `DashboardTopNav` para Editorial) y por debajo de
  768 px TODOS los Moods usan `DashboardTopNav`. Ítems, rol y badge de pendientes salen de
  `useDashboardNav()` (un solo sitio).
- Vista del día: `lib/day-overview.ts` (puro, con tests). El tablero de Artesanal es UNA rejilla plana
  para que una tarjeta conserve su estado al cambiar de columna; no partirlo en tres listas.
- Fuentes: `app/fonts/mood-fonts.ts` con `preload: false` (si no, ambas se precargan en todas las páginas).
- Clases útiles: `.mood-heading` / `.mood-figure` (`globals.css`) aplican la tipografía del Mood.

## `/finanzas`, fase 1 (Hito 20c, `docs/hitos/20c_finanzas_fase1.md`)

`finanzas-insights.tsx`: previsión del mes con objetivo editable (solo `TENANT_ADMIN`, `useCan`), ocupación,
evolución de ingresos (meses/semanas), mapa de demanda y exportación CSV (enlace same-origin con `download`).
Gráficos en HTML/CSS sin librería: magnitud en `--brand-primary`, comparación en `--border-strong`, texto en
tokens de ink, `title` por marca y tabla `sr-only` por gráfico. Marcas con radio fijo de 4 px; el resto usa
`--radius` (token base, nunca los derivados). `lib/api-client.ts` gana `apiPut`; `lib/finanzas-format.ts` gana
etiquetas de mes/día sin `Intl` (sin desajuste de hidratación), `previousMonthRange` y `parseGoalInput`
("3.500,50", "12.000", "12.5"). DTOs en `types/finance.ts#FinanceInsights` (sincronizar a mano con el API).
## Landing por negocio (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md`)

- **Rutas:** `app/(public)/[slug]/page.tsx` (Server Component) pinta `components/public/landing/landing-page.tsx` si
  `tenant.landing` no es `null`; si no, `BookingFunnel`. `app/(public)/[slug]/reservar/page.tsx` siempre pinta
  `BookingFunnel` y pasa `?servicio` como `initialServiceId` (preselección en la primera carga de servicios; id
  desconocido = paso 1). El antiguo `[slug]/page.tsx` del flujo vive ahora en `components/public/booking-funnel.tsx`.
- **Datos en servidor:** `lib/public-api.ts` usa `React.cache` (`getPublicTenant`/`getPublicServices`/`getPublicResources`):
  layout, metadata y página comparten una sola petición por slug. Un fallo de red del tenant sigue siendo error (no `404`);
  servicios/equipo fallidos = la landing omite el dato con un aviso, nunca "sin servicios".
- **Secciones:** `components/public/landing/` (Server Components; `LandingImage` es el único cliente). Lógica pura en
  `lib/landing.ts` (orden, secciones vacías, horario, JSON-LD con `<` escapado), testeada. Copy en `lib/public-copy.ts`
  (`landing.*`, todas en `UNSIGNED_COPY_KEYS`: SIN FIRMA DE MARKETING).
- **Mood en el portal:** `data-mood` y la fuente del Mood los pone `[slug]/layout.tsx` (Hito 20a). La landing compone
  por Mood con `components/public/landing/mood-layout.ts#LANDING_MOOD_LAYOUTS` (Contemporáneo: cabecera a la izquierda y
  servicios en rejilla; Editorial: centrada, aireada, servicios en lista; Artesanal: bloque de marca con esquina
  asimétrica y servicios en fichas) y usa `.mood-heading`/`.mood-figure`. El flujo (`booking-funnel.tsx`) es la
  composición por Mood de Hito 20a con `useBookingFunnel(tenant, { initialServiceId })`.
- **Editor:** `app/(dashboard)/settings/landing/page.tsx` (solo `TENANT_ADMIN`; enlace "Página web" en la barra lateral,
  el elemento activo es el `href` más largo que coincide). Estado en `lib/landing-draft.ts` (borrador con strings,
  `fromDraft` → cuerpo del `PATCH`, errores `400` traducidos a etiquetas del formulario). Vista previa = el
  `LandingPage` real en modo `preview` dentro de un contenedor `inert`.
- **Verificado en navegador** (Chromium/Playwright, `next dev` contra una API simulada que usa el `landingConfigSchema`
  real, sin Postgres): landing a 375/1280 sin scroll horizontal, `data-mood`, JSON-LD, `meta description`, deep link a
  paso 2, `noindex` en `/reservar`, id desconocido, tenant sin landing, edición en vivo, `400` por URL `http://`,
  reordenar + guardar + reflejo en la página pública, despublicar. **No verificado:** API real con Postgres, Safari/Firefox,
  lector de pantalla, móvil real.

## Landing, rediseño (Hito 21d, `docs/hitos/21d_landing_rediseno.md`)

- Contenido nuevo en `LandingConfig`: `highlights`, `serviceDescriptions` (por `Service.id`), `teamProfiles` (por
  `Resource.id`) y `testimonials`; secciones `highlights` y `testimonials`. El borrador del editor guarda
  descripciones y perfiles como mapas por id y conserva los de entidades inactivas al guardar.
- Composición por Mood en `components/public/landing/mood-layout.ts` (`hero`, `services`, `testimonials` eligen
  variante; el resto son clases). Contenedor de la landing: `LANDING_CONTAINER` (1120 px), más ancho que el del flujo.
- Estado «Abierto ahora» con `lib/landing.ts#getOpenStatus` (reloj del negocio; `null` con zona inválida). La página
  es dinámica, así que se calcula en cada petición.
- Vista previa del editor: `inert` va en un envoltorio interior, nunca en el contenedor con scroll (lo bloquea).

## Fichas públicas de la landing (Hito 23b, `docs/hitos/23b_landing_fichas.md`)

- Rutas `app/(public)/[slug]/{servicios,equipo,productos}/[id]/page.tsx` (Server Components, `404` sin landing
  publicada o con id desconocido). Componentes en `components/public/landing/landing-detail.tsx`; marco común
  (navegación, pie, barra móvil) en `landing-chrome.tsx`.
- Sección `products` y `lib/public-api.ts#getPublicProducts`. La descripción de un servicio es
  `lib/landing.ts#serviceDescriptionOf` (la propia del servicio gana a la del editor de la landing).

## `/clients` y `/clients/[id]` — CRM (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`)

- `/clients` lee `GET /api/crm/users` (no `/api/users`): chips de segmento con recuento, búsqueda con debounce de
  300 ms (`hooks/use-crm-users.ts`), selector de orden y paginación de 25. El nombre enlaza a la ficha.
- `/clients/[id]` lee `GET /api/crm/users/:id`: cabecera con segmento y su explicación, 8 KPIs, historial de
  reservas, "Editar" (`ClientFormDialog`, ahora acepta `Pick<UserDto, "id"|"name"|"phoneNumber">`) y "Nueva
  reserva" (`BookingFormDialog` con `defaultUserId`; recursos y servicios se piden al abrir el diálogo).
- Parte B: etiquetas en la cabecera de la ficha (`clients/[id]/client-tags.tsx`; "Gestionar etiquetas" abre
  `tag-catalog-dialog.tsx`, solo admin), notas internas (`client-notes.tsx`, "Borrar" solo autor o admin), filtro por
  etiqueta y enlace "Exportar CSV" (solo admin, `crmExportUrl`) en el listado. Colores de etiqueta en
  `CRM_TAG_TONE` (tokens de tema).
- Copy y colores de segmento en `lib/crm-format.ts` (solo tokens de tema; copy sin firma de Marketing). Tipos a
  mano en `types/crm.ts`, sincronizados con `apps/api/src/services/crm.service.ts`.
- Fase 2A (Hito 20f, `docs/hitos/20e_crm_fase2_propuesta.md`):
  - `BookingStatus` gana `NO_SHOW` (aquí y en `@core-reservas/types`), con etiqueta "No presentado" y token fijo
    `--status-no-show` en `globals.css`. `getValidNextStatuses(status, startTime)` solo ofrece `NO_SHOW` si la
    reserva ya empezó (igual que `canMarkNoShow` en la API).
  - Ficha: aviso "Poco fiable", KPI "No presentado", `client-communications.tsx` y `client-privacy.tsx`
    (consentimiento: solo retirar; supresión: solo admin, diálogo con "ELIMINAR" escrito). Una ficha suprimida es
    de solo lectura. `getSelectableUsers` (en `lib/booking-lookups.ts`) quita a los clientes suprimidos de "Nueva
    reserva"; `getBookingContact` no muestra su teléfono de relleno.
  - Portal, paso 3: casilla opcional y desmarcada de consentimiento (`step3.marketingConsent`, borrador aprobado por
    Juan, pendiente de revisión legal), visible solo si hay email; se envía `marketingConsent: true` solo si se marca.
  - Finanzas: línea "No realizado por clientes no presentados" bajo la proyección.

## Shell, paletas y tipografías por Mood (Hito 21a, `docs/hitos/21a_rediseno_shell_implementacion.md`)

Sustituye lo que las secciones de Hito 17a/18b dicen sobre fuentes (Geist/Fraunces/Space Mono) y sobre "el color no
cambia por Mood": el color de MARCA sigue sin cambiar, pero la paleta NEUTRA ahora es del Mood.

- **Tokens:** `:root` = grafito (Contemporáneo y `/login`). `[data-mood="editorial"|"artesanal"]` redefinen
  `--background`, `--card`, `--foreground`, `--muted*`, `--border*`, `--sidebar*`, etc. **Regla:** al añadir un token
  neutro que dependa de otro (`--surface: var(--background)`), redeclararlo también en cada bloque de Mood; un alias
  se resuelve en `:root` y no sigue al Mood. `--primary` lo sobrescribe la marca en línea: los tokens de Mood nunca
  deben referenciarlo para texto (usar `--foreground`).
- **Fuentes:** `--font-app-sans` (Instrument Sans, `app/layout.tsx`) y, por Mood, `--font-mood-heading` +
  `--font-mood-body` (`app/fonts/mood-fonts.ts`: Newsreader, Bricolage Grotesque; `allMoodFontsClassName` para el
  selector de `/settings`). La regla base `[data-mood]` pinta fondo, color y fuente del cuerpo.
- **Barra lateral:** solo nombre, iconos (`components/dashboard/nav-icons.tsx`, SVG a mano, sin dependencia) y la fila
  "Cuenta" (popover con `PortalLink`, rol y `LogoutButton`). Artesanal (`variant="block"`) usa `--sidebar` del Mood.
  Contador de pendientes: punto ámbar + cifra (`SidebarPendingBadge`, opción A).
- **Portada del Panel:** `components/dashboard/panel-cover.tsx` (datos por `lib/dashboard-mood-context.tsx`, que gana
  `tenantName`/`logoUrl`/`coverImageUrl`; helpers puros en `lib/panel-cover.ts`). Es el `<h1>` de `/`.
- **Patrón generado:** `.mood-pattern` (`globals.css`), un motivo por Mood en `--brand-primary`; `data-shape="tall"`
  para el panel vertical del portal.
- **Portal:** `PortalCoverPanel` (`variant="side"` ≥1440 px, `variant="strip"` por debajo, solo paso 1) con
  `lib/portal-images.ts` (portada + galería publicada, máx. 3). El flujo es una columna `min-h-svh` para que el panel
  llegue al final de la pantalla.

- Hito 20g (`docs/hitos/20g_ficha_cliente_analitica_propuesta.md`): la ficha va en 4 pestañas por `?tab=`
  (`page.tsx` + `client-summary-tab.tsx`, `client-analysis-tab.tsx`, `client-history-tab.tsx` con filtro por estado;
  "Notas y privacidad" reúne notas, comunicaciones y privacidad). Datos en `profile.insights` (`types/crm.ts`), copy
  en `lib/crm-format.ts` (`describeExpectedVisit`, `describeSpendPercentile`, `describeTicketDifference`,
  `describePreferredSlot`, `formatLeadDays`, `formatNoticeHours`, `formatDecimal`).

## Piezas compartidas del panel (Hito 21a §6) y gráficos

- `components/dashboard/primitives/`: `PageHeader`, `EntityHeader` (monograma neutro, `children` opcional para una
  fila extra), `StatTile`/`StatRow` (2 columnas en móvil, fila con divisores desde `md`; solo regla inferior porque
  suele ir bajo un `Section`), `Section` (título con regla, sin tarjeta), `TabNav` (enlaces; activa la que coincide
  con ruta + query, o la primera). Contratos en `types/ui-primitives.ts`. Solo tokens: el rediseño las reestiliza en
  estos mismos archivos.
- `components/dashboard/charts/`: `TrendBars` y `WeekHourHeatmap`, sacados de Finanzas sin cambio visual. La tabla
  para lectores de pantalla va dentro de un `div.sr-only` (en la propia `<table>` el `caption` ensanchaba la página
  en móvil). Las celdas vacías del mapa usan `--surface`: colócalo sobre `bg-card`.


## `/resources/[id]` — ficha de recurso (Hito 21b, `docs/hitos/21b_ficha_recursos.md`)

- `app/(dashboard)/resources/[id]/page.tsx` (carga y cifras) + `resource-sheet-sections.tsx` (agenda, huecos, ocupación por
  día, servicios, clientes, historial). Lee `lib/resource-insights-api.ts`; tipos en `types/resource.ts` (sincronizar a mano
  con `apps/api/src/services/resource-insights.service.ts`). Horas siempre en la zona del negocio (`lib/resource-format.ts`).
- Usa las piezas compartidas de Hito 21a §6 (`components/dashboard/primitives/`, las mismas que el CRM, importadas
  desde su `index.ts`). `delta` de `StatTile` es texto: `lib/resource-format.ts#rateDelta/amountDelta`.
- `/resources` enlaza cada tarjeta a su ficha y pinta ocupación, ingresos y próxima reserva (`GET /api/resources/insights`);
  si esa llamada falla, las tarjetas salen sin cifras. `proxy.ts` ya cubría `/resources/:path*`.

## Disponibilidad por recurso y ficha de plantilla (Hito 21c, `docs/hitos/21c_recursos_fase2.md`)

- `/resources/[id]`: `resource-availability.tsx` (horario, servicios, ausencias), `resource-schedule-dialog.tsx`,
  `time-off-dialog.tsx`; métricas en `resource-metrics.tsx`, reutilizado por `/team/[id]`.
- `/team`: plantilla unificada (nombre visible, agenda, «Personas sin cuenta»). `/team/[id]`: ficha de la persona
  (`staff-profile-form.tsx` edita `displayName` y `resourceId`). Solo administradores.
- Helpers puros con tests: `lib/weekly-hours.ts` (resumen y editor de horarios), `lib/time-off.ts` (fechas en la zona
  del negocio), `lib/public-resources.ts` (portal: recursos por servicio y su horario).
- Portal: el embudo solo ofrece recursos que prestan el servicio; la rejilla usa `resource.workingHours ?? businessHours`.
  `RESOURCE_UNAVAILABLE` vuelve al paso 2; `SERVICE_NOT_OFFERED` recarga los recursos y vuelve al paso 2.

## Aviso de privacidad del portal (Hito 22a, `docs/hitos/22a_sellado_mvp_propuesta.md` §1)

- Primera capa (RGPD art. 13) en el paso 3 (`step3.privacy.basic` + enlace) y página completa `/{slug}/privacidad`
  (Server Component, `noindex`). Enlace también en el pie de la landing.
- Texto en `lib/privacy-policy.ts` (`getPrivacyController`, `buildPrivacySections`, con tests): PLANTILLA PENDIENTE DE
  REVISIÓN LEGAL. El negocio es el responsable; la plataforma nunca se nombra (marca blanca). Datos: `PublicTenantDto.legal`
  (`Tenant.configJson.legal`); si faltan, nombre comercial y contacto de la landing publicada.
- Edición: tarjeta "Datos legales" de `/settings` (`settings/legal-section.tsx`, solo admin, `GET`/`PATCH /api/tenants/:id/legal`).
- Copy nuevo en `UNSIGNED_COPY_KEYS` (sin firma de Marketing ni revisión legal). `{{controller}}` va a mitad de frase:
  una razón social suele acabar en "S.L.".

## Enlace para ver y cancelar la reserva (Hito 22a)

- Paso 4 enseña "Ver o cancelar tu solicitud" (`manageToken` de la respuesta de creación, `lib/booking-manage.ts#bookingManagePath`).
  Es un enlace de texto, no un CTA: el paso 4 sigue sin acción principal. Sin email, es la única forma de volver.
- Página `app/(public)/[slug]/reserva/[token]/page.tsx` (Server Component, `noindex`, `referrer: no-referrer` para que
  el token no viaje en `Referer`). Lee `lib/public-api.ts#getManagedBooking`; si falla o el `tenant.slug` del DTO no es el
  de la URL, muestra "Este enlace no funciona" (nunca revela otro negocio).
- `components/public/manage-booking-panel.tsx` (cliente): estado con colores fijos de estado, cancelación en dos pasos
  sin modal, plazo en la zona del negocio (`getManagedWhenParts`), y pasado el plazo el teléfono de la landing (`telHref`).
- Copy nuevo (`step4.manage.*`, `manage.*`) en `UNSIGNED_COPY_KEYS`.

## Disponibilidad real en el paso 2 (Hito 22a, B6)

- `hooks/use-resource-availability.ts` pide los intervalos ocupados del recurso y día elegidos
  (`lib/business-hours.ts#targetDateString`); resultados por clave, sin `setState` síncrono en el efecto.
- `components/public/step2-schedule.tsx`: esqueleto mientras carga, `lib/slot-availability.ts#removeBusySlots` quita las
  horas solapadas (misma comparación estricta que el servidor) y, si no queda ninguna, `step2.empty.full.*`. Si la
  petición falla, la rejilla vuelve a la de horario. La fila de recursos depende del horario, no de las horas libres, para
  poder cambiar de recurso cuando uno está lleno.

## Página de reservas en Contemporáneo y Artesanal (Hito 21e, `docs/hitos/21e_reservas_moods_propuesta.md`, `docs/hitos/21e_reservas_moods_implementacion.md`)

- `PortalMoodComponents.layout` decide la composición del embudo: `classic` (Editorial, la de Hito 18c/21a), `column`
  (Contemporáneo: desde 1440 px fotos a toda altura y cabecera en la columna del formulario) y `rail` (Artesanal: desde
  1440 px una columna de tinta con nombre, fotos y pasos que hace de resumen). `booking-funnel.tsx` es el único sitio que
  compone; el estado sigue en `use-booking-funnel.ts`.
- Pasos con nombre (`components/public/funnel-steps.ts`), semana de 7 días paginada (`lib/portal-day-pages.ts`) y logo
  compartido (`components/public/tenant-logo.tsx`). El recibo monoespaciado de Hito 12 (`ticket-summary.tsx`) se retiró.
- Sin tokens, fuentes, dependencias ni endpoints nuevos.

## Dos Moods y colores de fondo (Hito 21f, `docs/hitos/21f_fondos_y_moods.md`)

- Sustituye lo dicho arriba sobre Artesanal: quedan Contemporáneo y Editorial. Un `configJson.mood = "artesanal"` guardado
  se lee como Contemporáneo (sin migración). Ya no existen la composición `rail` ni la barra `block`.
- Fondos: `configJson.theme.{dashboardBackground,siteBackground}` vía `PATCH /api/tenants/:id/branding`; el DTO público
  expone solo `siteBackground`. `lib/surface-palette.ts` deriva la paleta neutra entera desde un color con contraste
  comprobado en tests; `lib/tenant-theme.ts#buildThemedRootStyle` la aplica en el contenedor `[data-mood]` y re-evalúa el
  color de marca contra ese fondo. **Regla:** un token neutro nuevo que deba seguir al fondo se añade también a
  `buildSurfacePalette`.
- Ajustes (2026-10-03): sin «Color secundario» (no se usaba; la columna `Tenant.secondaryColor` sigue en la base de datos y
  el `PATCH` ya no la envía) ni la vista previa de botón e insignia (las tarjetas de Mood ya muestran el color). Bajo el
  color primario solo queda el aviso cuando el contraste obliga a ajustarlo.

## Web del negocio, Fase 1a (Hito 24a, `docs/hitos/24a_web_negocio_fase1a.md`)

- Textos propios en `LandingConfig.wording` (botón principal y título por sección). **Regla:** cualquier texto general
  de la landing que el negocio pueda renombrar se resuelve en `lib/landing-wording.ts` (`sectionTitle`, `navLabel`,
  `bookLabel`), nunca con `copy("landing.x.title")` suelto en un componente.
- WhatsApp público en `contact.whatsapp` (`lib/landing.ts#whatsappHref`); nunca `Tenant.whatsappNumber`.
- Pie completo y `/{slug}/aviso-legal` (`lib/legal-notice.ts`, plantilla pendiente de revisión legal).
- Favicon por negocio (`lib/tenant-icon.ts`). El de la plataforma vive en `public/favicon.ico` y se declara en
  `app/layout.tsx`; no volver a ponerlo en `app/favicon.ico` o saldrá también en las webs de los negocios.
- Canónicas, `metadataBase` y migas usan `lib/site-url.ts` (`PORTAL_BASE_URL`); sin esa variable se omiten.


## Web del negocio, Fase 1b diseño (Hito 24b, `docs/hitos/24b_web_negocio_fase1b_diseno.md`)

- `LandingConfig.design` (pareja tipográfica, primera pantalla, servicios, equipo, fondo por sección). Componer siempre
  con `resolveLandingLayout(mood, design)`, nunca con `LANDING_MOOD_LAYOUTS[mood]` directo en la landing o sus fichas.
- Centrar según `layout.align === "center"`, no según el tipo de cabecera.
- Una pareja nueva se añade en `app/fonts/pair-fonts.ts` (variables `--font-mood-*`) y en `LANDING_FONT_PAIRS`.

## Web del negocio, Fase 1b funcionalidad (Hito 24c, `docs/hitos/24c_web_negocio_fase1b_funcionalidad.md`)

- `LandingConfig.announcement`, `heroActions` y `pages`. Lógica pura en `lib/landing-extras.ts` (aviso activo en la
  zona del negocio, botones con sus caídas, texto de páginas a bloques, imagen al compartir, sitemap), con tests.
- Rutas públicas nuevas: `/{slug}/p/[pagina]`, `/{slug}/imagen-compartir` (PNG, `next/og`) y `/{slug}/sitemap.xml`.
  **Regla:** la imagen generada nunca descarga una URL del negocio; solo usa el DTO público.
- La galería es `gallery-grid.tsx` (cliente, `<dialog>` nativo). Un enlace nuevo en el menú cuenta para `navFrom`
  en `landing-chrome.tsx#LandingNav`.

## Cierres del negocio (Hito 25a)

- `lib/closures.ts` (puro, tests en `closures.test.ts`): `closureOn`, `isClosureDay`, `closureNotice` (texto automático
  de la barra de aviso: cierre en curso o el próximo en `CLOSURE_NOTICE_DAYS` = 21 días; cierres contiguos se anuncian
  juntos), `parseClosures` (panel, desde `configJson`) y `closureAtInstant`.
- Portal: `getDayOptions` marca los días cerrados, `step2-schedule.tsx` muestra el estado vacío de día cerrado sin pedir
  disponibilidad, y el paso 1 trata hoy como cerrado. Web: `AnnouncementBar` usa el aviso propio y, si no hay, el de
  cierres; `getOpenStatus` y «Hoy» de la franja de datos saltan los días cerrados.
- Ajustes: tarjeta «Cierres del negocio» (`settings/closures-section.tsx`, solo admin). `CLOSURE_LIMITS` se mantiene
  a mano igual que en la API.
- Panel: `TenantScheduleDto.closures` (del layout); `booking-form-dialog.tsx` avisa «Ese día el negocio está cerrado»
  antes de crear, con «Crear de todas formas».

## Próxima hora para reservar en la cabecera (Hito 25b, F6 versión A)

- Opción del editor (Cabecera): `landing.heroActions.showNextSlot` (por defecto `false`; las webs guardadas antes no
  cambian). Sin endpoint nuevo: el navegador del visitante usa `GET /api/public/tenants/:slug/availability`.
- `lib/next-slot.ts` (puro, tests en `next-slot.test.ts`): planifica hasta `NEXT_SLOT_MAX_DAYS` = 4 días con horario
  dentro de la ventana de reserva, con hasta `NEXT_SLOT_MAX_RESOURCES` = 3 recursos y el servicio más corto de cada uno;
  días cerrados o sin hueco teórico no cuestan petición. `components/public/landing/next-slot-line.tsx` pregunta día a
  día, para en el primer hueco, para si todas las peticiones de un día fallan (p. ej. `429`) y guarda el resultado 10
  min en `sessionStorage`. Coste típico: 1 petición por recurso; máximo 12.
- Texto «Próxima hora para reservar: ...» (no «libre»: el test de honestidad del copy solo admite «libre» en las dos
  frases firmadas). La vista previa del editor muestra una línea de ejemplo.
- Ojo: comparte el límite por IP del endpoint de disponibilidad (120/10 min) con el paso 2 del portal. Con `TRUST_PROXY`
  sin definir en producción ese cupo es global; ver `apps/api/CLAUDE.md`.

## Subir imágenes (Hito 25c)

`components/dashboard/image-upload-button.tsx` («Subir imagen», comprueba tipo y 5 MB antes de subir) +
`lib/api-client.ts#apiUploadImage`. Montado en Ajustes (logo, portada), editor de la web (`UrlField upload`: Sobre
nosotros, equipo, galería) y fichas de servicio y producto. Rellena el campo; se guarda con el botón de siempre.

## Avisos por WhatsApp (WhatsApp fase 1, PR 3)

- Ajustes: tarjeta «Avisos por WhatsApp» (`settings/whatsapp-section.tsx`, solo admin): casilla para encender (deshabilitada
  sin número conectado), prefijo del país y avisos si falta número o la plataforma no tiene token. Errores en español fijo,
  nunca el mensaje del backend.
- CRM: bloque «Avisos por WhatsApp» en `clients/[id]/client-privacy.tsx` con «Dar de baja de WhatsApp»
  (`lib/crm-api.ts#revokeCrmWhatsAppConsent`). La lista de comunicaciones muestra el canal (`CRM_COMMUNICATION_CHANNEL_LABELS`).
- Página de la reserva (`components/public/manage-booking-panel.tsx`): si `booking.whatsappNotices`, bloque con «Dejar de recibir
  avisos por WhatsApp» → `POST /api/public/bookings/:token/whatsapp-opt-out`. Copy `manage.whatsapp.*` en `UNSIGNED_COPY_KEYS`.

## Cambiar la hora de una reserva (Hito 26d)

- Panel: botón «Cambiar hora» en las tarjetas activas de la Agenda (`lib/booking-reschedule.ts#canRescheduleBooking`) →
  `page.tsx` monta `booking-reschedule-dialog.tsx` (solo mientras está abierto) → `PATCH /api/bookings/:id/time` con
  `expectedStartTime` = la hora que la tarjeta mostraba. Errores por `error.code` (`rescheduleErrorMessage`), nunca el
  mensaje del backend. El Calendario no tiene el botón (su HoverCard es solo ratón).
- Portal: `components/public/reschedule-booking.tsx` reutiliza `Step2Schedule` con un solo recurso; `ownBooking` quita el
  hueco de la propia reserva de los ocupados (`lib/slot-availability.ts#withoutOwnBooking`) y `onChangeService` es
  opcional. Abre en el día de la reserva (`lib/booking-manage.ts#initialRescheduleDaysAhead`). La página
  `reserva/[token]` lee servicios y recursos públicos para el selector; si no encuentra alguno, no ofrece la opción.
  Tras el cambio, `window.history.replaceState` pone el token nuevo en la URL sin remontar el panel.
- Copy nuevo `manage.reschedule.*` en `UNSIGNED_COPY_KEYS`; `manage.cancel.deadline` dice ahora «cambiarla o cancelarla».
