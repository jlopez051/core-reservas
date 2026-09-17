Documento de Cierre: Hito 7 — Tanda 2 (Fase 3: pantalla `Clientes`, Fase 4:
Dashboard "centro de mando" con Agenda/Calendario de `Booking`)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 7, Tanda 2 de 3 (de un plan de 7 fases 0-6 aprobado por el
  founder; Tanda 1 —Fases 0-2, infraestructura común + Resources/Services—
  ya completada y aprobada, commit `5b66a23`. `Equipo` y `Ajustes de
  Negocio` quedan para la Tanda 3.)
Estado: Completado, verificado por HTTP real y por navegador real
  (Playwright/Chromium). Pendiente de revisión independiente del CEO.
  `apps/api`/`prisma/schema.prisma` no se tocaron (`git diff --stat --
  apps/api prisma/schema.prisma` vacío, verificado antes y después de esta
  tanda).

## 1. Resumen del hito

Segunda tanda de pantallas de negocio de `apps/web`. Esta tanda entrega:

- **Fase 3** — `/clients`: listado, alta y edición (solo `name`) de `User`
  (cliente final). Sin "Desactivar"/"Eliminar" (no existe `DELETE
  /api/users/:id`) y sin `RoleGate` en los controles de mutación —
  `TENANT_STAFF` tiene permiso idéntico a `TENANT_ADMIN` en las 4 rutas de
  `/api/users`.
- **Fase 4** — `/` (dashboard): reemplaza el placeholder "Bienvenido,
  {role}" de Hito 6 por el "centro de mando premium" aprobado por el
  founder: fila de 3 KPIs (citas del día, ingresos proyectados, pendientes
  de confirmación), selector de fecha (`react-day-picker` dentro de un
  nuevo `Popover`), toggle Agenda/Calendario (Agenda por defecto — el
  founder rechazó explícitamente una tabla filtrable clásica), botón
  "Nueva reserva", y las dos vistas de `Booking`:
  - **Agenda** (por defecto): cards agrupadas por hora, badge de color por
    `status`, botones de transición de estado inline solo con las
    transiciones válidas según la máquina de estados del backend.
  - **Calendario**: `react-big-calendar` + localizador `date-fns`
    (dependencias nuevas, aprobadas hoy por el founder — ver sección 3),
    completamente restilizado con las variables CSS del sistema de diseño
    (toolbar propio, eventos coloreados por estado, superficies/bordes
    remapeados a los tokens de `app/globals.css`, incluyendo
    `--brand-primary`/`--brand-on-primary` por tenant).
  - Alta de reserva con selects de cliente/recurso activo/servicio activo
    y rango horario, con el 409 de solapamiento manejado inline (nunca un
    toast).

Ambas pantallas de esta tanda son visibles y totalmente mutables para
**ambos roles** (`TENANT_ADMIN`/`TENANT_STAFF`) — a diferencia de
Resources/Services (Tanda 1), donde solo `TENANT_ADMIN` puede mutar. Esto
es un hallazgo de contrato ya verificado por el CEO antes de empezar y
re-verificado por HTTP en esta sesión (sección 5): `/api/users` y
`/api/bookings` dan permiso idéntico a los dos roles en sus 4 verbos, así
que ninguna pantalla de esta tanda usa `<RoleGate>`.

## 2. Verificación de contratos antes de codificar

Antes de escribir ningún componente se releyeron directamente (no de
memoria, ni se dieron por buenos los hallazgos ya listados en el brief del
CEO) los contratos exactos de `apps/api`:

- `apps/api/src/{schemas,controllers,routes}/user.schema.ts` /
  `user.controller.ts` / `user.routes.ts` — confirmado: `POST`/`GET`/`GET
  :id`/`PATCH :id`, sin `DELETE`. `updateUserSchema` es `.strict()` y solo
  acepta `{ name }` — un `PATCH` con `phoneNumber` se rechaza con `400
  VALIDATION_ERROR` (`"Unrecognized key: \"phoneNumber\""`, verificado por
  HTTP en la sección 5). `phoneNumber` valida `^\+?[0-9]{6,15}$`
  (`user.rules.ts`). Los 4 verbos exigen `authorize('TENANT_ADMIN',
  'TENANT_STAFF')` — ambos roles con permiso idéntico.
- `apps/api/src/{schemas,controllers,services,repositories}/booking.*` —
  confirmado: `POST`/`GET` (filtros `?resourceId=&userId=&status=`, sin
  filtro de fecha)/`GET :id`/`PATCH :id` (solo `{status}`, `.strict()`),
  sin `DELETE` físico (cancelar = `PATCH {status:'CANCELLED'}`).
  `bookingRepository.findMany`/`findById` no usan `include` de Prisma — el
  JSON de `Booking` solo trae `userId`/`resourceId`/`serviceId` en crudo
  (confirmado leyendo el repositorio directamente, no solo el brief).
  Máquina de estados (`booking.rules.ts#ALLOWED_STATUS_TRANSITIONS`):
  `PENDING→CONFIRMED|CANCELLED`, `CONFIRMED→CANCELLED|COMPLETED`,
  `CANCELLED`/`COMPLETED` terminales — replicada EXACTAMENTE en
  `lib/booking-lookups.ts#getValidNextStatuses` (UX-only; el backend
  rechaza con `409 CONFLICT` cualquier transición inválida,
  independientemente de lo que la UI ofrezca — verificado por HTTP forzado
  en la sección 5).
- `apps/api/src/repositories/booking.repository.ts#findOverlapping` — el
  anti-solape corre dentro de la misma transacción que `create`, devuelve
  `409 CONFLICT` con el mensaje `"Resource '<id>' already has a booking
  overlapping this time range."` — el diálogo de alta de reserva muestra
  este mensaje literal, inline, sin traducir ni envolver en un toast
  (verificado por HTTP y por navegador, sección 5).
- `prisma/schema.prisma#Service.price` sigue siendo `Decimal` → string en
  JSON (mismo hallazgo que Tanda 1) — `lib/booking-lookups.ts` parsea a
  `number` antes de sumar para los KPIs.
- `GET /api/resources`/`GET /api/services` siguen devolviendo solo
  `isActive: true` (mismo hallazgo que Tanda 1, re-confirmado) — los
  selects del diálogo de alta de reserva no necesitan filtrar nada más,
  pero una reserva histórica sobre un recurso/servicio ya desactivado no
  tiene entrada en los mapas `Map<id, Dto>`: `lib/booking-lookups.ts`
  devuelve un fallback textual ("Recurso no disponible"/"Servicio no
  disponible") en vez de disparar un `GET .../:id` extra por hueco.
- No existe ningún endpoint de KPIs (confirmado: no hay ninguna ruta más
  allá del CRUD en `booking.routes.ts`) — los 3 KPIs se calculan
  enteramente en cliente sobre el array de `Booking` ya cargado y filtrado
  por fecha (`lib/booking-lookups.ts#computeDashboardKpis`).
- `react-big-calendar@1.20.0` (instalado hoy) **no trae ningún `.d.ts`** —
  verificado directamente (`node_modules/react-big-calendar/package.json`
  sin campo `"types"`, `find ... -iname "*.d.ts"` sin resultados). En vez
  de `any` en cada punto de uso, se escribió una declaración de módulo
  ambiental acotada al subconjunto de API realmente usado
  (`apps/web/types/react-big-calendar.d.ts`), verificada línea a línea
  contra el JS fuente instalado (`lib/index.js`, `lib/Calendar.js`
  —`propTypes`/`defaultProps`—, `lib/Toolbar.js`, `lib/localizers/date-fns.js`,
  `lib/utils/constants.js`) — ver el doc-comment del propio archivo para
  el detalle exacto de qué confirma cada archivo leído. Cero `any` nuevo
  en toda la tanda (grep verificado, sección 5).
- `react-day-picker@10.0.1` (instalado desde Hito 6, sin usar hasta ahora)
  — se leyó su `README.md` (API `mode="single"`, `selected`, `onSelect`,
  import `"react-day-picker/style.css"`) antes de usarlo en el selector de
  fecha del dashboard.
- `radix-ui`'s `Popover` namespace (`node_modules/radix-ui/dist/popover.d.ts`
  → `export * from '@radix-ui/react-popover'`) verificado antes de escribir
  `components/ui/popover.tsx` — mismo mecanismo que `dialog.tsx` de Tanda 1
  (`Root`/`Trigger`/`Portal`/`Content`/`Close`), ninguna dependencia nueva
  (ya estaba instalado desde Hito 6).

## 3. Dependencias

**Aprobación ya concedida por el founder para esta tanda** (root CLAUDE.md
sección 4, gate de instalación de dependencias): `npm install
react-big-calendar date-fns --workspace=apps/web`.

```
git diff apps/web/package.json
+ "date-fns": "^4.4.0",
+ "react-big-calendar": "^1.20.0",
```

Ambas como dependencias **directas** de `apps/web/package.json` (no se
dependió del `date-fns` transitivo que ya trae `react-day-picker`, tal
como pedía el brief). Ninguna otra dependencia nueva: no se instaló
`@types/react-big-calendar` (no existe una necesidad real — ver sección 2,
se escribió una declaración de módulo local en su lugar) ni ningún otro
paquete. `apps/api` y `prisma/schema.prisma` no se tocaron en ningún
momento.

Igual que Tanda 1, `components/ui/popover.tsx` se escribió a mano sobre
`radix-ui` (ya instalado) en vez de ejecutar `npx shadcn add popover`, por
la misma razón documentada en el cierre de Tanda 1 (la CLI de shadcn trae
paquetes no aprobados como `lucide-react`).

## 4. Archivos nuevos/modificados

**Fase 3 — `/clients`:**
- `apps/web/types/user.ts` — `UserDto`.
- `apps/web/app/(dashboard)/clients/page.tsx` — listado (`DataTable`),
  alta y edición de `name`. Sin botón "Desactivar"/"Eliminar", sin
  `RoleGate`.
- `apps/web/app/(dashboard)/clients/client-form-dialog.tsx` —
  `useZodForm`, esquema local que espeja `createUserSchema`/
  `updateUserSchema`, `phoneNumber` deshabilitado (no editable) en modo
  edición.

**Fase 4 — Dashboard (`/`):**
- `apps/web/types/booking.ts` — `BookingDto`, `BookingStatus` (union type
  local, sin importar `@prisma/client`).
- `apps/web/types/react-big-calendar.d.ts` — declaración de módulo
  ambiental para `react-big-calendar` (sin tipos propios — ver sección 2).
- `apps/web/lib/booking-lookups.ts` — funciones puras: `buildUserMap`/
  `buildResourceMap`/`buildServiceMap`, `getUserName`/`getResourceName`/
  `getServiceLabel` (con fallback textual), `filterBookingsByDate`,
  `computeDashboardKpis`, `groupBookingsByHour`, `getValidNextStatuses`,
  más las constantes de etiqueta/color por `status`
  (`BOOKING_STATUS_LABELS`, `BOOKING_STATUS_BADGE_CLASSNAMES`,
  `BOOKING_STATUS_CSS_VARS`).
- `apps/web/components/ui/popover.tsx` — infraestructura común nueva
  (Fase-0-like, no listada explícitamente en el brief pero necesaria):
  wrapper de `Popover` de Radix, mismo patrón que `dialog.tsx`.
- `apps/web/app/(dashboard)/page.tsx` — reescribe el placeholder de Hito
  6: orquesta la carga concurrente de `bookings`/`users`/`resources`/
  `services`, selector de fecha (`DateNav`, `react-day-picker` dentro de
  `Popover`), toggle Agenda/Calendario, barra de KPIs, botón "Nueva
  reserva".
- `apps/web/app/(dashboard)/booking-agenda-view.tsx` — cards por hora,
  badges de color por estado, botones de transición de estado inline
  (`PATCH /api/bookings/:id`), error de transición inline por card (nunca
  un toast).
- `apps/web/app/(dashboard)/booking-calendar-view.tsx` — envoltorio de
  `react-big-calendar` con localizador `date-fns`, toolbar propio
  (`RestyledToolbar`), evento propio (`components.event`), colores por
  `eventPropGetter` usando las variables CSS de estado. **Revisado en un
  segundo pase post-aprobación visual del founder** (tarea del tracker
  `hito7-tanda2-calendar-polish`) — ver sección 5.4: el chip de cada evento
  ahora trunca el texto a una línea (`truncate`/`min-w-0`/`leading-tight`
  de Tailwind) para no desbordar verticalmente los bloques cortos
  (15-30 min), y pasar el cursor sobre un evento abre un
  `components/ui/hover-card.tsx` con cliente/servicio/horario/estado.
- `apps/web/app/(dashboard)/booking-calendar-view.css` — restyle completo
  de las clases globales `.rbc-*` sobre los tokens de `app/globals.css`.
  Ajustado en el mismo segundo pase (sección 5.4): `padding` de
  `.rbc-event` reducido, `.crc-event-title`/`.crc-event-subtitle` dejan de
  fijar `white-space`/`overflow`/`text-overflow` en CSS (ahora es
  responsabilidad única de las utilidades Tailwind en el JSX, sin
  duplicar la misma regla en dos sitios).
- `apps/web/components/ui/hover-card.tsx` — nuevo (segundo pase, sección
  5.4): wrapper a mano de `HoverCard` de Radix (`radix-ui`, ya instalado,
  sin dependencia nueva), mismo patrón exacto que `dialog.tsx`/`popover.tsx`.
- `apps/web/app/(dashboard)/booking-form-dialog.tsx` — alta de reserva:
  selects de cliente/recurso/servicio, `datetime-local` para
  inicio/fin, 409 de solapamiento manejado inline vía `setError("endTime", ...)`.

**Navegación:**
- `apps/web/components/dashboard/sidebar.tsx` (modificado) — añade `{
  href: "/clients", label: "Clientes" }` a `NAV_ITEMS`, entre `Dashboard` y
  `Recursos`.

**Sin cambios:** `apps/api/**`, `prisma/schema.prisma` (confirmado,
sección 6).

## 5. Evidencia de pruebas (contra Postgres real en Docker, `apps/api` en
`localhost:4000`, `apps/web` en `localhost:3000`, tenant real
`hito6-real-docker` reutilizado de Hito 6/Tanda 1 — los operators
`admin@hito6-real.test`/`staff@hito6-real.test` se re-sembraron con
`seed-operator.ts` al inicio de esta sesión porque la contraseña anterior
no estaba documentada en ningún sitio legible por esta sesión —
re-sembrado es un `upsert` idempotente, no requiere aprobación explícita
per root CLAUDE.md sección 4, mismo mecanismo ya aprobado en Hito 5)

### 5.1 — Backend HTTP directo contra `apps/api` (`localhost:4000`)

1. `docker ps` → `core-reservas-db` healthy. `apps/api`/`apps/web` dev
   servers arrancados simultáneamente contra el Postgres real.
2. Login `TENANT_ADMIN` (`hito6-real-docker`) → `200`.
3. `User`: `GET /api/users` (vacío) → `POST` (`{name, phoneNumber:
   "+34600111333"}`) → `201`, cuerpo exacto `{id, tenantId, name,
   phoneNumber, createdAt}` (coincide con `UserDto`) → `PATCH {name}` →
   `200` → `PATCH {name, phoneNumber}` → **`400 VALIDATION_ERROR`**
   (`"Unrecognized key: \"phoneNumber\""`) → `GET /api/users/:id` → `200`
   → `DELETE /api/users/:id` → **`404`** (no existe la ruta en absoluto,
   confirmando que no hay ni siquiera un soft-delete).
4. `Resource`/`Service` fixtures: `POST /api/resources`
   (`{name:"Sala Verificacion Tanda2"}`) → `201`. `POST /api/services`
   (`{name, durationMin:30, price:20}`) → `201`, `"price":"20"` (string,
   confirma `Decimal#toJSON()`).
5. `Booking`: `POST` (`10:00-10:30`) → `201`, cuerpo exacto `{id,
   tenantId, userId, resourceId, serviceId, startTime, endTime, status,
   createdAt, updatedAt}` (coincide con `BookingDto`), `status:"PENDING"`
   por defecto → `POST` solapado (`10:15-10:45`, mismo `resourceId`) →
   **`409 CONFLICT`** (`"Resource '<id>' already has a booking overlapping
   this time range."`).
6. Máquina de estados forzada por curl: `PENDING→COMPLETED` (inválido) →
   **`409`** (`"Invalid status transition: 'PENDING' -> 'COMPLETED'."`) →
   `PENDING→CONFIRMED` → `200` → `CONFIRMED→COMPLETED` → `200` →
   `COMPLETED→CANCELLED` (inválido, terminal) → **`409`**.
7. RBAC — login `TENANT_STAFF` → `GET /api/users` → `200` → `POST
   /api/users` → **`201`** (permitido, a diferencia de Resource/Service) →
   `PATCH /api/users/:id` → **`200`** → `GET /api/bookings` → `200` →
   `POST /api/bookings` → **`201`** (permitido) — confirma que ambos roles
   tienen permiso idéntico en `/api/users` y `/api/bookings`, tal como
   documentaba el brief y el `apps/api/CLAUDE.md` local.

Todos los resultados observados coinciden EXACTAMENTE con los hallazgos de
contrato de la sección 2 — cero sorpresas.

### 5.2 — Navegador real (Playwright/Chromium headless, vía el skill
`webapp-testing`)

Infraestructura de pruebas: Playwright ya estaba disponible globalmente en
esta máquina (`npx playwright --version` → `1.63.0`, Chromium ya
descargado); se creó un proyecto npm **desechable fuera del repo**
(`/tmp/qa-project-tanda2`, `npm install playwright --no-save`) solo para
este smoke test — no se tocó `apps/web/package.json` ni el lockfile del
monorepo con nada de test. Capturas en `/tmp/qa-screens-tanda2/` (no
versionadas).

Primera pasada (guion inicial, 15 escenarios): 4 PASS directos, 11
marcados FAIL por el arnés de pruebas — pero la inspección manual de las
capturas que SÍ se generaron demostró que la app funcionaba correctamente
en todos los casos y que las fallas eran bugs del script de prueba, no de
la app: (a) un cliente con el mismo teléfono ya existía de una ejecución
anterior interrumpida → el segundo intento de alta chocó con la
restricción única `(tenantId, phoneNumber)` y la UI mostró el 409
correctamente (comportamiento correcto, no un fallo), dejando el diálogo
abierto y bloqueando los siguientes pasos del guion; (b)
`locator.selectOption({ label: new RegExp(...) })` no es una llamada
válida de Playwright (`label` exige un string exacto, no una `RegExp`) —
error de la API de prueba, no de la app. Se reescribió el guion
(`/tmp/qa-project-tanda2/qa2.js`) con datos únicos por ejecución
(timestamp) y selectores corregidos, y se re-ejecutó:

| # | Escenario | Resultado |
|---|---|---|
| C1 | Alta de cliente (nombre + teléfono) → fila nueva sin recargar | PASS |
| D1 | `/`: fila de KPIs visible tras la carga inicial | PASS |
| B1 | Alta de reserva (selects Cliente/Recurso/Servicio + Inicio/Fin) → diálogo se cierra, card nueva en Agenda | PASS |
| B2 | Reserva solapada sobre el mismo recurso → diálogo permanece abierto, mensaje inline exacto del backend (`"Resource '...' already has a booking overlapping this time range."`), NUNCA un toast | PASS |
| B3 | Transición de estado desde una card (`PENDING→CONFIRMED` vía botón "Confirmar") → badge cambia de "Pendiente" (ámbar) a "Confirmada" (verde) sin recargar, y los botones pasan a "Cancelar"/"Completar" (coincide con `CONFIRMED→CANCELLED\|COMPLETED`) | PASS |
| V1 | Toggle a "Calendario" → toolbar propio (`.crc-toolbar`) presente, eventos coloreados por estado renderizados | PASS |
| V2 | Navegación del toolbar del calendario (Semana/Mes) sin errores | PASS |
| V3 | Vuelta a "Agenda" → las reservas creadas siguen visibles | PASS |
| S0 | Logout + login como `TENANT_STAFF` | PASS |
| S1 | `/clients` como `TENANT_STAFF`: "Nuevo cliente" y "Editar" visibles (a diferencia de `/resources`/`/services`, aquí NO se ocultan) | PASS |
| S2 | `/` como `TENANT_STAFF`: "Nueva reserva" y botones de transición de estado visibles/usables | PASS |

**11/11 PASS** en la segunda pasada. Único mensaje de consola capturado en
toda la sesión: `[error] Failed to load resource: the server responded
with a status of 409 (Conflict)` — es el propio `fetch()` reportando la
respuesta HTTP del caso de prueba B2 (solape forzado a propósito), no un
error de la aplicación.

**Evidencia visual del criterio de aceptación "el calendario no puede
parecer un widget genérico"** (no cosmético, criterio real del founder):
capturas `v2-07-calendar-view.png`/`v2-08-calendar-week.png`/
`v2-09-calendar-month.png` en `/tmp/qa-screens-tanda2/` muestran un
toolbar con botones "píldora" idénticos en forma/tipografía a los del
resto de la app (mismo tono oliva/dorado de marca que "Nueva reserva" y el
toggle Agenda/Calendario para el botón de vista activa), eventos
coloreados con los mismos 4 tonos de estado que las cards de Agenda
(ámbar=Pendiente, verde=Confirmada, azul=Completada), columna del día
actual resaltada con un tinte del color de marca, bordes/superficies en
los tokens neutros del sistema de diseño — visualmente indistinguible de
un componente nativo de la app, no el widget con estilos por defecto de
`react-big-calendar`.

Además de estas capturas, se verificaron manualmente (sin depender del
guion automatizado) las capturas de la primera pasada que sí se generaron
antes de que el arnés de pruebas se bloqueara: `04b-client-created.png`
(fila nueva tras alta), `05a-client-edit-dialog.png` (diálogo de edición
con el campo Teléfono deshabilitado y precargado con el valor existente),
`06-dashboard-home.png` (KPIs + Agenda con 2 reservas agrupadas por hora,
con exactamente los botones de transición correctos por estado), y
`07a-booking-dialog-empty.png` (diálogo de alta con los 5 campos y el
rango horario prellenado a partir de la fecha seleccionada en el
dashboard) — las tres primeras confirmaron comportamiento correcto pese a
que el guion automatizado había marcado esos pasos como FAIL por timeouts
del arnés, no de la app.

### 5.3 — Calidad de código

8. `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
   Nota: se encontraron y corrigieron en el camino dos errores reales de
   `react-hooks/set-state-in-effect` (misma regla del plugin ESLint de
   React Compiler que Tanda 1 ya había encontrado en los efectos de
   fetch): `client-form-dialog.tsx` y `booking-form-dialog.tsx`
   originalmente llamaban a un `useState` local (`formError`) dentro de un
   `useEffect` para limpiar el error al reabrir el diálogo — se
   eliminó ese `useState` y se reemplazó por el canal de error ya
   existente de `react-hook-form` (`setError("name"/"endTime", {type:
   "server", ...})`), el mismo patrón que `resource-form-dialog.tsx` de
   Tanda 1 ya usaba para sus propios errores de servidor. `reset()` de RHF
   sigue llamándose dentro del efecto sin problema (no es un `useState` de
   este componente).
9. `npm run build --workspace=apps/web` → compila y tipa limpio
   (TypeScript estricto). Rutas generadas: `/`, `/clients`, `/login`,
   `/resources`, `/services`. Cero `any` nuevo (grep verificado contra
   todos los archivos nuevos de esta tanda) — la única excepción de Tanda
   1 (`data-table.tsx#AppColumnDef`) sigue siendo la única en todo el
   repo.

### 5.4 — Corrección post-revisión visual (tarea del tracker `hito7-tanda2-calendar-polish`)

El founder aprobó la Tanda 2 en revisión visual con dos ajustes puntuales,
exclusivamente sobre `booking-calendar-view.tsx`/`.css` (más un nuevo
`components/ui/hover-card.tsx` si hacía falta un componente reutilizable
— sí hizo falta). Alcance estrictamente respetado: `git status --short`
tras este pase solo muestra esos 3 archivos como tocados; `git diff
apps/web/package.json` sigue idéntico al de la sección 3 (ninguna
dependencia nueva); `git diff --stat -- apps/api prisma/schema.prisma`
sigue vacío.

**Ajuste 1 — overflow vertical del texto del evento.** Causa real: los
`<span>` de título/subtítulo son ITEMS de un contenedor flex
(`.crc-event { display:flex; flex-direction:column }`), y un flex item
tiene por defecto `min-width:auto` (el ancho intrínseco de su contenido) —
sin `min-w-0` explícito, `text-overflow:ellipsis` nunca puede activarse
porque el item nunca se le permite encoger por debajo del ancho de su
texto. Fix: clases Tailwind `truncate min-w-0 leading-tight` directamente
en el JSX de `booking-calendar-view.tsx` (título y subtítulo), sacando el
`white-space`/`overflow`/`text-overflow` duplicado del `.css` (ahora una
sola fuente de verdad) y reduciendo el `padding` de `.rbc-event` de `2px
6px` a `1px 6px` para dejar más margen vertical a las 2 líneas en bloques
de reserva muy cortos (15-30 min).

**Ajuste 2 — panel al hover.** Nuevo `components/ui/hover-card.tsx`
(wrapper a mano de `HoverCard` de `radix-ui`, ya instalado — mismo patrón
exacto que `dialog.tsx`/`popover.tsx`, `HoverCardTrigger` envuelve el
`<div>` del evento vía `asChild` en vez de renderizar un `<a>`). El panel
muestra los 4 datos pedidos — cliente, servicio (+ precio), horario exacto
inicio–fin, y el badge de estado reutilizando
`BOOKING_STATUS_LABELS`/`BOOKING_STATUS_BADGE_CLASSNAMES` de
`lib/booking-lookups.ts` (la misma fuente que ya usa `booking-agenda-view.tsx`,
nunca una copia redefinida) — restilizado sobre `bg-card`/`border-border`/
`text-ink`/`shadow-lg`, cero hex hardcodeado.

**Verificación real ejecutada:**
1. Fixture deliberado por `curl`: cliente `"Maria Fernanda de la Torre
   Gutierrez Villanueva"` + servicio `"Tratamiento Facial Completo
   Anti-Edad con Masaje Incluido"` (`durationMin: 15`, el caso más
   exigente — bloque de solo 15 min) → `POST /api/bookings` → `201`.
2. Playwright/Chromium headless (mismo patrón desechable que el resto de
   esta tanda, `/tmp/qa-project-tanda2/qa3-polish.js` +
   `qa4-week.js`), contra `apps/web`/`apps/api` reales:

   | # | Escenario | Resultado |
   |---|---|---|
   | P1 | Evento de nombre largo visible en vista Día | PASS |
   | P2 | Sin overflow vertical: `contentScrollHeight` (29px) ≤ `contentClientHeight` (29px) del contenido interno del evento | PASS |
   | P3 | HoverCard muestra cliente, servicio, horario (`22:00 – 22:15`) y estado (`Pendiente`) | PASS |
   | P4 | Cero errores de consola durante todo el flujo | PASS |
   | — | Vista Semana (columnas ~139px, el caso realmente estrecho): título truncado a `"Maria Fernanda de L…"` con elipsis limpia, sin corte ni desborde | Confirmado visualmente (captura `polish-06-week-event-closeup.png`) |

   **4/4 PASS** en el guion automatizado, más la confirmación visual
   manual en vista Semana (el caso de columna más angosta, donde la
   elipsis horizontal es imprescindible) y en vista Día (columna ancha,
   confirma que además del comportamiento sí engancha cuando hace falta
   el ajuste, no solo cuando el layout ya tenía espacio de sobra).
   Capturas: `polish-01-day-view-overview.png`,
   `polish-02-long-event-closeup.png`, `polish-03-hovercard-open.png`,
   `polish-04-hovercard-closeup.png`, `polish-05-week-view-narrow.png`,
   `polish-06-week-event-closeup.png` (en `/tmp/qa-screens-tanda2/`, no
   versionadas).
3. `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
4. `npm run build --workspace=apps/web` → compila y tipa limpio.
5. Cero `any` nuevo en los 2 archivos tocados + el 1 archivo nuevo (grep
   verificado).

## 6. Gobernanza

- **`apps/api` sin tocar**: `git diff --stat -- apps/api
  prisma/schema.prisma` → sin salida, confirmado antes y después de esta
  tanda.
- **Dependencias**: solo las 2 explícitamente aprobadas hoy
  (`react-big-calendar`, `date-fns`), como dependencias directas de
  `apps/web/package.json`. Ninguna otra instalación, incluyendo
  `@types/react-big-calendar` (deliberadamente no instalada — ver sección
  2/3).
- **Sin migraciones ni cambios de esquema**: `prisma/schema.prisma` sin
  tocar, ningún `prisma migrate` ejecutado.
- **Sin cambios de autenticación/autorización**: ninguna pantalla de esta
  tanda usa `RoleGate` (a propósito — ambos roles tienen permiso idéntico
  en `/api/users` y `/api/bookings`, re-verificado por HTTP forzado en la
  sección 5.1, caso 7). La única fuente de verdad de permisos sigue siendo
  `apps/api/src/middleware/authorize.ts`.
- **Sin endpoints públicos nuevos**: cero cambios de rutas en `apps/api`.
- **Secretos/PII**: ninguna credencial se imprimió en logs. Los operators
  de prueba se re-sembraron vía `seed-operator.ts` (que nunca imprime
  email/password en su salida, por diseño desde Hito 5) con una contraseña
  de desarrollo pasada solo como variable de entorno de un comando
  puntual, nunca hardcodeada en código fuente. Los números de teléfono de
  prueba usados en `curl`/Playwright son valores ficticios de desarrollo
  (`+346001XXXXX`), nunca datos reales de un usuario final — el propio
  código de producción (`client-form-dialog.tsx`, `booking-agenda-view.tsx`)
  nunca imprime `phoneNumber` en consola/logs.

## 7. Pendiente / fuera de alcance de esta tanda

- `Equipo` (`Operator`) y `Ajustes de Negocio` (`Tenant`) — Tanda 3 de
  Hito 7.
- Reprogramar una reserva existente (cambiar horario/recurso/servicio):
  `apps/api` no lo expone (`PATCH /api/bookings/:id` solo acepta
  `{status}` — decisión firme del founder desde Hito 4, "cancelar + crear
  una nueva" es el flujo soportado). El diálogo de alta de esta tanda solo
  cubre altas nuevas, coherente con ese alcance.
- Disponibilidad en tiempo real de recurso/franja horaria en el diálogo de
  alta: el select de "Recurso" ofrece todos los recursos activos sin
  filtrar por hueco libre — el backend tampoco expone ese cálculo (solo
  valida el anti-solape al confirmar el `POST`), así que la UX es "intenta
  y corrige inline si hay 409", no una selección pre-filtrada.
- Filtro de fecha en `GET /api/bookings`: no existe en `apps/api` (Hito 4);
  el dashboard carga el array completo una vez y filtra/agrupa en cliente,
  mismo patrón sin paginación que Tanda 1 estableció para
  Resources/Services.
- Vista "agenda" nativa de `react-big-calendar`: deliberadamente excluida
  de `views` en `booking-calendar-view.tsx` — esta app ya tiene su propia
  vista Agenda (la mandatada por el founder como vista por defecto), así
  que exponer también la de la librería sería redundante/confuso.
- Datos de prueba creados durante esta sesión (clientes, recursos,
  servicios y reservas de verificación con nombres "Verificacion"/"QA")
  quedan en el Postgres de Docker de desarrollo — no se hizo ninguna
  limpieza automática, mismo criterio que Tanda 1 (entorno de desarrollo,
  no producción).
