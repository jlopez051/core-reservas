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
