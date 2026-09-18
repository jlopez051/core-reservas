Documento de Cierre: Hito 8, Fase 3 — Frontend del Portal Público de Reservas

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 8, Fase 3 (Developers) — implementación del frontend + 4 salvaguardas técnicas
aprobadas por el founder (2026-09-18)
Estado: Implementado y verificado contra Postgres real en Docker + navegador real (Playwright
headless). **Pendiente de revisión y commit por el CEO.** No se hizo commit.
Fuentes de verdad seguidas al milímetro: `docs/hitos/08c_fase3_marketing_strategy.md` (copy,
CMO), `docs/hitos/08d_fase3_design_spec.md` (UI/UX, Diseño),
`docs/hitos/cto-memo-hito8-fase3-frontend-location.md` (arquitectura, CTO).

---

## 1. Resumen del Hito

Dos entregas independientes:

- **Parte A — 4 salvaguardas técnicas** exigidas por el memo del CTO antes de construir nada:
  allowlist de `proxy.ts`, blocklist de slugs reservados en `apps/api`, regla de ESLint de
  límites de import, y 2 tokens CSS nuevos.
- **Parte B — Frontend completo del Portal Público**, `apps/web/app/(public)/[slug]/`: flujo de
  4 pasos sin login (servicio → horario → datos de contacto → confirmación), consumiendo
  EXCLUSIVAMENTE los 4 endpoints públicos ya existentes (Hito 8, Fases 1-2), cero endpoints
  nuevos, cero dependencias nuevas.

---

## 2. Cambios de esquema

Ninguno. No se ejecutó `npx prisma migrate dev`; `prisma/schema.prisma` no fue tocado.

## 3. Infraestructura local usada para verificar

Contenedor Docker existente `core-reservas-db` (`postgres:16`), verificado `healthy` durante toda
la verificación. `apps/api` (`npm run dev:server`, puerto 4000) y `apps/web` (`npm run
dev:client`, puerto 3000) se arrancaron ambos para las pruebas reales — ninguno estaba corriendo
al inicio de la tarea.

---

## 4. Parte A — Las 4 salvaguardas

### A.1 — `apps/web/proxy.ts`: de denylist a allowlist explícito

El `matcher` pasó de "protege todo excepto `/login`/`/api`/estáticos" (correcto solo mientras
`(dashboard)` era la única superficie) a una lista explícita de los segmentos raíz reales de
`(dashboard)/`: `/`, `/clients/:path*`, `/resources/:path*`, `/services/:path*`,
`/settings/:path*`, `/team/:path*`. Sintaxis del `matcher` verificada contra la documentación
oficial de Next.js 16.3.5 (`nextjs.org/docs/app/api-reference/file-conventions/proxy`, fetched
2026-09-18) antes de escribirla — un array de path-patterns simples (`'/about/:path*'`) es la
forma documentada, no una regex negativa obligatoria. **No se tocó** la lógica de verificación de
la cookie (`hasSessionCookie`, solo presencia, nunca firma JWT — sigue siendo correcto por diseño
de Hito 6).

**Verificación negativa real** (navegador, sin cookie): `GET /clients` → redirige a `/login`
(confirmado con Playwright, ver sección 7). `GET /resources`, `/services`, `/settings`, `/team`,
`/` comparten el mismo `hasSessionCookie` check y el mismo patrón `:path*` ya usado en producción
desde Hito 6 — no requieren una prueba diferenciada por ruta más allá de la ya realizada para
`/clients`.

**Verificación positiva** (que el portal público NO es interceptado): `GET /hito8f3-portal-verify`
(slug real) y `GET /this-slug-does-not-exist-xyz` (slug inexistente) — ninguno de los dos redirige
a `/login`; ambos llegan al route group `(public)` (confirmado: el segundo renderiza el
`not-found.tsx` del portal, no `/login`).

### A.2 — Nota en `apps/web/CLAUDE.md`

Añadida sección "Hito 8, Fase 3 — Portal Público de Reservas" con la regla exacta pedida:
*"toda ruta nueva del dashboard interno debe registrarse explícitamente en el allowlist de
`apps/web/proxy.ts`; de lo contrario quedará expuesta sin protección de sesión"* — más contexto de
las otras 3 salvaguardas y del mecanismo de resolución de marca del layout público, para que quien
toque este árbol en el futuro no tenga que releer el memo del CTO completo.

### A.3 — Blocklist de slugs reservados (`apps/api`)

`apps/api/src/validation/tenant.rules.ts`: nueva constante `RESERVED_TENANT_SLUGS` (`login`,
`clients`, `resources`, `services`, `settings`, `team`, `api`, `public`) y predicado
`isReservedSlug()`. Aplicado en **dos capas**, igual patrón que el resto de reglas de esta entidad
(`isUrlSafeSlug`, `isValidHexColor`, etc. — reutilizadas por Zod y por el servicio):

- `apps/api/src/schemas/tenant.schema.ts` — `createTenantSchema.slug` añade un segundo `.refine()`
  con mensaje propio (`"slug is reserved and cannot be used (conflicts with an existing dashboard
  route)."`), sin tocar el `.refine()` de formato ya existente. `updateTenantSchema` lo hereda vía
  `.partial()`.
- `apps/api/src/services/tenant.service.ts` — `assertValidTenantFields()` añade el mismo chequeo
  (defensa en profundidad para cualquier llamador futuro no-HTTP, mismo criterio que el resto de
  la función).

**Verificado con Postgres real** (`curl` contra `apps/api` en `localhost:4000`, header
`X-Platform-Key`):
- `POST /api/tenants` con `slug: "clients"` → `400
  {"success":false,"error":{"code":"VALIDATION_ERROR","message":"Invalid request body: slug: slug
  is reserved and cannot be used (conflicts with an existing dashboard route)."}}` — mismo formato
  400/`VALIDATION_ERROR` que el resto del API.
- `POST /api/tenants` con `slug: "hito8f3-portal-verify"` (slug normal, no reservado) → `201`, la
  fila se crea con normalidad (usada como tenant real para el resto de la verificación de esta
  Fase, ver sección 7).

### A.4 — Regla de ESLint de límites de import

`apps/web/eslint.config.mjs`: bloque nuevo `publicPortalImportRestrictions`, `no-restricted-imports`
(regla nativa de ESLint, **sin dependencia nueva** — se evaluó `eslint-plugin-boundaries` como
sugería el memo del CTO y se descartó: el `eslint.config.mjs` existente no tenía ningún plugin más
allá de `eslint-config-next`, y una sola regla direccional con un puñado de `paths`/`patterns` no
justifica una dependencia nueva ni el gate de aprobación de la sección 4.2 de `/CLAUDE.md`),
aplicada a `files: ["app/(public)/**/*.{ts,tsx}", "components/public/**/*.{ts,tsx}"]`:
- Prohíbe imports de `app/(dashboard)/**` y `components/dashboard/**`.
- Prohíbe `lib/session-context` completo, y los named exports `getCurrentOperator`/
  `getTenantBranding` de `lib/api-server` en concreto (el resto de ese archivo, si algún día
  tuviera helpers genéricos, seguiría permitido).
- Prohíbe los 3 paquetes pesados dashboard-only: `react-big-calendar`, `@tanstack/react-table`,
  `react-day-picker`.

**Verificado en vivo**: se creó un archivo temporal
`components/public/__tmp_boundary_test__/index.tsx` importando `DashboardSidebar` y `useSession`,
se corrió `npx eslint` sobre él → 2 errores `no-restricted-imports` con los mensajes exactos
configurados, y el archivo temporal se borró inmediatamente después (nunca llegó a `git status`).

### A.5 — 2 tokens CSS nuevos

`apps/web/app/globals.css`, mismo bloque `:root`/`.dark` que el resto del sistema (nunca un
archivo de estilos local del portal): `--error-surface` (`oklch(0.96 0.02 27)`, fondo de banner de
error/fricción) y `--status-pending-ring` (`color-mix(in oklch, var(--status-pending-foreground)
25%, transparent)`, refuerzo de borde del badge "Pendiente de confirmación"), con sus variantes
`.dark` correspondientes. Ambos añadidos también a `@theme inline` (`--color-error-surface`,
`--color-status-pending-ring`) para estar disponibles como utilidades Tailwind, igual que el resto
de tokens de rol. `--error-ink` **no** es un token nuevo — el spec (`08d` §2.2) especifica
reutilizar `--destructive` tal cual, y así se hizo (`components/public/error-banner.tsx` usa
`text-destructive` directamente).

---

## 5. Parte B — Frontend del Portal Público (`apps/web/app/(public)/[slug]/`)

### 5.1 Estructura de archivos

```
apps/web/
├── app/(public)/
│   ├── [slug]/
│   │   ├── layout.tsx       # Server Component: resuelve tenant (DTO público),
│   │   │                    #   inyecta --brand-primary/--brand-on-primary
│   │   │                    #   (misma lib/contrast.ts que el dashboard)
│   │   └── page.tsx         # Client Component: máquina de estados de 4 pasos
│   └── not-found.tsx        # Ver nota de desviación 6.1
├── components/public/
│   ├── portal-header.tsx    # Cabecera + barra de confianza + línea de progreso
│   ├── service-card.tsx     # Paso 1
│   ├── resource-chip.tsx    # Paso 2
│   ├── time-slot-grid.tsx   # Paso 2
│   ├── step1-service.tsx / step2-schedule.tsx / step3-contact.tsx / step4-confirmation.tsx
│   ├── honeypot-field.tsx
│   ├── status-badge.tsx     # Badge "Pendiente de confirmación"
│   ├── error-banner.tsx     # Los 7 casos de error/fricción
│   └── primary-button.tsx   # CTA de marca (envuelve components/ui/button.tsx)
├── lib/
│   ├── public-api.ts        # Server-only: GET /api/public/tenants/:slug
│   ├── public-tenant-context.tsx  # Contexto cliente (paralelo a session-context.tsx)
│   ├── business-hours.ts    # Cálculo puro del grid de horas (businessHours + duración)
│   └── booking-error-copy.ts  # Mapeo error.code → copy curado (nunca error.message crudo)
└── types/public.ts          # DTOs de los 4 endpoints públicos
```

### 5.2 Decisiones técnicas tomadas

1. **`page.tsx` es un único Client Component con máquina de estados**, en vez de 4 rutas/páginas
   separadas. `08d` describe la cabecera+progreso como "layout compartido de los 4 pasos" — con
   una sola ruta (`(public)/[slug]/`, sin sub-rutas por paso) esa persistencia se logra de forma
   más simple manteniendo `<PortalHeader>` montado una vez en `page.tsx` y solo intercambiando el
   contenido del paso activo, sin necesidad de rutas anidadas ni de un segundo nivel de `layout.tsx`
   por paso. Ningún requisito de `08c`/`08d` exige URLs distintas por paso.
2. **Reutilización real de `components/ui/button.tsx`** (shadcn) para el CTA, siguiendo la
   recomendación explícita del CTO memo ("components/ui — reutilizable por ambas superficies"):
   `app/(public)/[slug]/layout.tsx` sobreescribe `--primary`/`--primary-foreground` con los mismos
   colores de marca WCAG-corregidos, igual mecanismo que `app/(dashboard)/layout.tsx` — el `Button`
   genérico se re-skinea sin tocar `button.tsx`. Verificado con `getComputedStyle` en un navegador
   real: `background-color: rgb(37, 99, 235)` (`#2563eb`, el `primaryColor` real del tenant de
   prueba) en el botón habilitado.
3. **`selectedResourceId` como override explícito, no como estado sincronizado por `useEffect`**:
   el ESLint de este proyecto (regla `react-hooks/set-state-in-effect`, parte de
   `eslint-config-next`) rechaza `setState` síncrono dentro del cuerpo de un efecto. El recurso por
   defecto (el primero de la lista, o el único si `resources.length === 1`) se calcula en cada
   render (`effectiveResourceId = selectedResourceId ?? resources?.[0]?.id ?? null`) en vez de
   sincronizarse vía efecto — cero estado derivado redundante, cero warning de lint.
4. **Grid de horarios 100% client-side**, `lib/business-hours.ts`: no existe endpoint de
   disponibilidad en tiempo real (restricción dura documentada en `08c` sección 0), así que el
   grid se computa contra `tenant.businessHours` + `service.durationMin`, siempre para "hoy" (no
   hay selector de fecha en este spec — `08c`, "Fast-follow: copy del grid vacío"). Slots cada 30
   min, excluye los que ya pasaron con el mismo margen de tolerancia de reloj que usa el backend
   (5 min, `apps/api/.../public-booking.rules.ts#CLOCK_TOLERANCE_MS`) para no ofrecer nunca un
   horario que el backend rechazaría de inmediato.
5. **Mapeo de errores estrictamente por `error.code`**, nunca por `error.message`
   (`lib/booking-error-copy.ts`) — regla no negociable de `08c` sección 3 (al menos un mensaje real
   del backend está en inglés y expone un `resourceId` interno).
6. **Datos de contacto (`name`/`phoneNumber`/`website`) elevados a estado de `page.tsx`**, no
   locales a `Step3Contact`: necesario para que, tras un `409 CONFLICT` (que devuelve al usuario al
   Paso 2), los datos ya escritos sobrevivan si vuelve a llegar al Paso 3 — cumple la nota de `08c`
   sección 3 ("no se ha perdido nada de lo demás").
7. **Botón "Enviar solicitud de reserva" deshabilitado mientras el formulario esté incompleto**
   (además de los mensajes de validación inline al intentar enviar) — más estricto que lo que pide
   el spec literal, pero coherente con su regla de "CTA deshabilitado, neutro, nunca color de
   marca" (`08d` sección 8.4).
8. **Edge case no cubierto por `08c`/`08d`**: un tenant con servicios pero **cero** `Resource`
   activos no puede recibir ninguna reserva (`resourceId` es obligatorio en el contrato público).
   Se añadió un estado adicional en `Step2Schedule` (mismo tratamiento calmado que el resto de
   estados vacíos) en vez de dejar que el envío fallara en silencio.

### 5.3 Desviaciones declaradas

1. **`app/(public)/not-found.tsx` vive UN NIVEL POR ENCIMA de `[slug]/`**, no junto a él. Hallazgo
   real durante la verificación (no documentado en `08c`/`08d`, que no cubren este detalle de
   Next.js): `notFound()` se llama dentro de `app/(public)/[slug]/layout.tsx` (un *layout*, no una
   página). Verificado contra la documentación oficial
   (`nextjs.org/docs/app/api-reference/functions/not-found`, fetched 2026-09-18): cuando el layout
   de un segmento lanza el 404, ese layout nunca termina de renderizar, así que no puede a su vez
   renderizar un `not-found.tsx` que sería uno de sus propios `children` — Next.js sube al
   `not-found` boundary del segmento PADRE. Se colocó `not-found.tsx` originalmente en
   `[slug]/not-found.tsx` (siguiendo la intuición obvia) y se confirmó con Playwright que
   **nunca se usaba** (renderizaba el 404 genérico de Next.js); se movió a `app/(public)/not-found.tsx`
   y se re-verificó — ahora sí renderiza el copy propio del portal.
2. **No se implementó instrumentación de analítica** (`08c` sección 5: `portal_view`,
   `service_selected`, etc.). No existe ningún destino aprobado (ni dependencia de analítica en
   `package.json`, ni endpoint) — instrumentar estos 6 eventos requeriría o bien una dependencia
   nueva o bien un endpoint nuevo, ambos sujetos a approval gates de `/CLAUDE.md` sección 4 que
   esta tarea no cubre. `08c` sección 5 la describe explícitamente como trabajo "para cuando haya
   tráfico real", no como un requisito de esta entrega.
3. **Cálculo del grid de horarios usa la hora local del navegador**, no `tenant.timezone`
   (presente en el DTO pero no usado para aritmética de fechas). Conversión de zona horaria
   correcta requeriría lógica adicional (`Intl.DateTimeFormat` con `timeZone` + recomposición de
   fecha) no exigida explícitamente por `08c`/`08d` y con superficie de bugs no trivial para el
   alcance de esta tarea — documentado aquí como simplificación consciente, no como omisión
   silenciosa.
4. **Formato de precio asume EUR** (`Intl.NumberFormat('es-ES', ...)` + `" €"` literal) — todo el
   copy aprobado en `08c`/`08d` usa `€` en sus ejemplos y el dominio del negocio (España) lo
   confirma; el DTO público no incluye un código de moneda.

---

## 6. Restricciones estrictas — cumplimiento

- **Cero endpoints públicos nuevos**: el frontend consume EXCLUSIVAMENTE `GET
  /api/public/tenants/:slug`, `.../resources`, `.../services`, `POST .../bookings` — confirmado
  por `grep -rn "api/public" apps/web/lib apps/web/app/(public) apps/web/components/public` (solo
  aparecen esas 4 rutas, ninguna otra).
- **Cero dependencias nuevas en ningún `package.json`** — `git diff apps/web/package.json
  apps/api/package.json package.json` está vacío. Playwright (usado solo para QA/verificación) se
  instaló de forma completamente aislada en el directorio scratchpad de la sesión, con su propio
  `package.json` ahí — nunca tocó ningún `package.json` del repo.
- **Cero cambios en `booking.service.ts`, `tenant.service.ts` (lógica de negocio ya aceptada),
  `booking.rules.ts`** — confirmado por `git diff --stat` (sección 8): `tenant.service.ts` SÍ
  aparece modificado, pero exclusivamente por la salvaguarda A.3 (2 líneas añadidas a
  `assertValidTenantFields`, ninguna lógica de negocio existente tocada) — explícitamente dentro
  del alcance aprobado de esta tarea, no una desviación.
- **Cero cambios en JWT/cookie/lógica de autenticación** más allá del `matcher` de `proxy.ts`
  (A.1) — `hasSessionCookie`, `authenticate.ts`, `jwt.ts`, `cookies.ts` no fueron tocados.
- **TypeScript estricto, sin `any`** — verificado (sección 7).
- **Nunca se loguean números de teléfono completos** — el frontend no loguea nada del cliente en
  ningún punto (no hay `console.log`/`console.warn`/`console.error` de datos de formulario en
  ningún archivo nuevo); el único logging de teléfono en todo este cambio sigue viviendo en
  `apps/api/src/services/public-booking.service.ts` (ya existente, ya usa `maskPhoneNumber`, no
  tocado por esta tarea).

---

## 7. Evidencia de pruebas (contra Postgres real en Docker + navegador real)

### 7.1 Comandos de calidad (salida exacta)

```
$ npx tsc --noEmit -p apps/web/tsconfig.json
(sin salida — 0 errores)

$ npm run lint:client
> web@0.1.0 lint
> eslint
(sin salida — 0 errores, 0 warnings)

$ npm run lint:server
> api@0.1.0 lint
> eslint src
(sin salida — 0 errores)

$ npm run build:server
> api@0.1.0 build
> tsc -p tsconfig.json
(sin salida — 0 errores)

$ npm run build:client
> web@0.1.0 build
> next build
✓ Compiled successfully in 471ms
✓ Generating static pages using 9 workers (10/10)
Route (app): / (ƒ), /_not-found (○), /[slug] (ƒ), /clients (ƒ), /login (○),
             /resources (ƒ), /services (ƒ), /settings (ƒ), /team (ƒ)
ƒ Proxy (Middleware)
```

### 7.2 Datos de prueba reales creados (Postgres en Docker, `core-reservas-db`)

- Tenant `hito8f3-portal-verify` (`POST /api/tenants` real, vía `X-Platform-Key`), nombre
  deliberadamente largo ("Peluqueria Canina Los Alpes S.L. y Centro de Estetica"),
  `businessHours` abierto 00:00-23:59 los 7 días (para garantizar grid no-vacío en la prueba
  principal), `primaryColor: "#2563eb"`.
  - 1 `Resource` ("Marta (peluq.)").
  - 2 `Service`: uno con nombre deliberadamente largo — **"Tratamiento Facial Completo Anti-Edad
    con Masaje Incluido"**, el ejemplo real dado en la tarea — y "Bano express" (20 min).
  - Operador sembrado vía `npm run seed:operator --workspace=apps/api`
    (`hito8f3-verify@example.test`, credencial sintética, nunca impresa).
- Tenant `hito8f3-empty-catalog` (`businessHours: {}`, 0 servicios) — para el estado vacío del
  Paso 1.
- Reutilizado tenant preexistente `hito6-real-docker` (`businessHours` con los 7 días en `null` —
  cerrado siempre) — para el estado vacío del grid del Paso 2, y porque tiene 2 `Resource`
  activos, para probar la fila de chips de recurso.
- Ningún dato de prueba fue limpiado tras la verificación (mismo criterio que Fases 1/2 de este
  hito) — ninguno afecta datos de negocio reales.

### 7.3 Flujo completo E2E (Playwright headless/Chromium, viewport 375×812)

Instalado de forma aislada fuera del repo (scratchpad de la sesión, `npm init` + `npm i -D
@playwright/test` en un directorio ajeno a cualquier `package.json` del proyecto — cero
dependencias nuevas en el repo).

| # | Escenario | Resultado | Evidencia |
|---|---|---|---|
| 1 | Paso 1 — H1, barra de confianza, 2 tarjetas de servicio (una con nombre de 60+ caracteres), sin overflow horizontal a 375px | PASS | `bodyOverflow: false` |
| 2 | Paso 2 — clic en servicio avanza, progressbar `aria-label="Paso 2 de 4"`, grid de 27 slots (30 min c/u, 00:00-23:59), fila de recurso NO visible (1 solo recurso, regla `08d` §7.1) | PASS | `resourceRowVisible: false`, `slotCount: 27` |
| 3 | Paso 3 — clic en slot avanza, input teléfono `type="tel"` `inputmode="tel"` | PASS | `phoneType: "tel"`, `phoneInputMode: "tel"` |
| 4 | Envío bloqueado con campos vacíos (botón deshabilitado, nunca llega a disparar el submit) | PASS | `disabledWhenEmpty: true`, `stillOnStep3AfterEmptySubmit: true` |
| 5 | Botón se habilita tras rellenar ambos campos, color de marca real (`#2563eb`) confirmado vía `getComputedStyle` | PASS | `enabledAfterFill: true`, `bg: "rgb(37, 99, 235)"` |
| 6 | Envío real (`POST /api/public/tenants/.../bookings` contra Postgres real) → Paso 4, "¡Solicitud enviada!", badge "Pendiente de confirmación", teléfono `+34600900001` echoed | PASS | `step4.png` |
| 7 | Cero errores/warnings de consola, cero requests fallidas (network) durante todo el flujo | PASS | `consoleMessages: []`, `failedRequests: []` |
| 8 | `409 CONFLICT` real (dos "clientes" en navegadores separados reservan el mismo slot) → el segundo vuelve al Paso 2 con el banner "Justo se han adelantado." (copy exacto de `08c`) | PASS | `conflict-banner.png` |
| 9 | Grid de horarios vacío (tenant `hito6-real-docker`, `businessHours` cerrado siempre) → copy exacto aprobado, fila de recursos SÍ visible (2 recursos) | PASS | `empty-grid.png` |
| 10 | Catálogo de servicios vacío (tenant `hito8f3-empty-catalog`) → copy exacto de `08c` | PASS | `empty-catalog.png` |
| 11 | Slug inexistente → `not-found.tsx` propio del portal (tras la corrección de ubicación, sección 6.1) | PASS | `not-found-2.png` |
| 12 | `GET /clients` sin cookie → redirige a `/login` (proxy allowlist protege el dashboard tras el cambio a A.1) | PASS | `FINAL_URL: http://localhost:3000/login` |

Comando para reproducir (tras `cd` al directorio scratchpad donde se instaló Playwright,
`apps/api`/`apps/web` corriendo): `npx playwright test --reporter=line`.

**Nota sobre una re-ejecución posterior del mismo script**: al volver a correr la Tanda 1 completa
una segunda vez con el mismo número de teléfono y el mismo slot "primero disponible" (ambos
deterministas), el paso 6 recibió un `409 CONFLICT` real del backend — no un fallo del frontend,
sino el sistema anti-doble-reserva funcionando correctamente contra un `Booking` real ya creado en
la primera ejecución para ese mismo `(resourceId, slot)`. Confirma, de forma no planeada, el mismo
comportamiento ya probado explícitamente en el escenario 8.

---

## 8. `git status` / `git diff --stat` — alcance exacto tocado

```
$ git status --porcelain
 M apps/api/src/schemas/tenant.schema.ts
 M apps/api/src/services/tenant.service.ts
 M apps/api/src/validation/tenant.rules.ts
 M apps/web/CLAUDE.md
 M apps/web/app/globals.css
 M apps/web/eslint.config.mjs
 M apps/web/proxy.ts
?? apps/web/app/(public)/
?? apps/web/components/public/
?? apps/web/lib/booking-error-copy.ts
?? apps/web/lib/business-hours.ts
?? apps/web/lib/public-api.ts
?? apps/web/lib/public-tenant-context.tsx
?? apps/web/types/public.ts
?? docs/hitos/08e_fase3_frontend_implementation.md

$ git diff --stat
 apps/api/src/schemas/tenant.schema.ts   |  7 +++-
 apps/api/src/services/tenant.service.ts |  5 ++-
 apps/api/src/validation/tenant.rules.ts | 34 ++++++++++++++++
 apps/web/CLAUDE.md                      | 50 +++++++++++++++++++++++
 apps/web/app/globals.css                | 29 ++++++++++++++
 apps/web/eslint.config.mjs              | 71 +++++++++++++++++++++++++++++++++
 apps/web/proxy.ts                       | 37 ++++++++++++++---
 7 files changed, 224 insertions(+), 9 deletions(-)
```

14 archivos nuevos bajo `apps/web/app/(public)/`, `apps/web/components/public/`, `apps/web/lib/`,
`apps/web/types/` (1541 líneas en total) — ver árbol completo en sección 5.1. Cero archivos
tocados fuera de `apps/api/src/{schemas,services,validation}/tenant.*` y `apps/web/**` — ningún
cambio en `prisma/`, `packages/types/`, ni ningún `package.json`.

---

## 9. Gobernanza (cumplimiento de `/CLAUDE.md`)

- **Approval gates de la sección 4**: A.1 (allowlist de `proxy.ts`) y A.3 (blocklist de slugs)
  tocan enrutamiento/validación adyacentes a seguridad — el CTO memo ya señaló que su alcance no
  parece requerir el "Aprobado" explícito de la sección 4 (ni son migraciones, ni dependencias
  nuevas, ni tocan auth/encriptación, ni exponen endpoints nuevos), pero lo dejó explícitamente
  para que el founder/CEO lo confirmara antes de implementar. Esta implementación se hizo bajo el
  mandato explícito de la tarea (`hito8-fase3-portal-frontend`), que cita las 4 salvaguardas como
  "aprobadas explícitamente por el founder el 2026-09-18" — se registra aquí igualmente para que
  quede trazado en el documento de cierre, tal como pedía el memo.
- **Ningún endpoint público nuevo expuesto** (sección 4.4) — los 4 ya existentes, sin cambios.
- **Ninguna dependencia nueva** (sección 4.2) en ningún `package.json` del repo.
- **PII**: ningún número de teléfono completo se registró en ningún log de esta sesión de
  verificación (los `curl`/scripts de prueba usaron variables de shell y no imprimieron
  `PLATFORM_API_KEY` ni credenciales en ninguna salida capturada en este documento).
