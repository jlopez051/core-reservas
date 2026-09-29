# Hito 17b — Panel "Finanzas" (Developers, Fase 1b)

Tarea del tracker `hito17-finanzas-panel`, ejecutada en paralelo con
`hito17-moods-engine-dashboard` (otro agente, mismo repo, sin solape de
archivos por diseño — ver "Coordinación" abajo). HEAD de partida `450b7ea`,
con la migración `add_tenant_cover_and_currency` (`Tenant.coverImageUrl`/
`currencyCode`) ya aplicada en el working tree sin commitear. Ningún commit
se ha creado en esta tarea.

## 1. Resumen

Implementa las 4 métricas de `docs/hitos/16d_finanzas_analytics_spec.md`
(memo del CFO) en un endpoint autenticado nuevo y una vista `/finanzas` en
el Dashboard, siguiendo el espíritu Bento de
`docs/hitos/16a_design_blueprint.md` §3. Usa `Tenant.currencyCode` (Hito 17a)
para formatear cualquier cifra monetaria — antes de esta pieza, la única
cifra monetaria del dashboard (`app/(dashboard)/page.tsx`, "Ingresos
proyectados hoy") se pintaba con un `toFixed(2)` desnudo, sin símbolo de
moneda. **El número en sí (`Service.price`) ya existía desde mucho antes**
(es `Decimal` no-nullable desde el Hito 3); lo que faltaba y ahora existe es
CÓMO mostrarlo con el símbolo y formato correctos.

## 2. Decisión de diseño del endpoint

**Un único endpoint, `GET /api/analytics/finance`, con las 4 secciones**, en
vez de 4 endpoints separados. Razones:

1. Las 4 métricas comparten exactamente la misma fuente de datos (todo
   `Booking`/`User`/`Service` activo del tenant, ver
   `repositories/finance-analytics.repository.ts`) y el mismo auth/RBAC —
   separarlas habría significado, o bien 4 round trips desde `/finanzas` en
   cada carga, o 4 rutas duplicando el mismo fetch de repositorio.
2. `currencyCode` solo necesita resolverse una vez; con 4 endpoints habría
   que repetirlo en cada uno o forzar al frontend a combinar una quinta
   petición a `/api/tenants/:id`.
3. La vista `/finanzas` siempre necesita las 4 secciones a la vez (es un
   panel, no 4 pantallas independientes) — no hay ningún caso de uso real
   hoy donde el cliente quisiera solo una métrica.

**Contrapartida aceptada, declarada:** si en el futuro una métrica necesita
sondeo (`polling`) independiente de las demás (p.ej. las alertas de churn
refrescándose cada minuto sin recalcular la proyección de ingresos), este
endpoint tendría que partirse. No es el caso hoy.

**Capas, mismo Clean Architecture del resto del repo** (routes → controller
→ service → repository, más una capa PURA nueva):

```
routes/finance-analytics.routes.ts        (authenticate + authorize, mismo gate que /api/bookings)
  → controllers/finance-analytics.controller.ts   (tenantId SIEMPRE de req.auth)
    → services/finance-analytics.service.ts       (valida ?recurrenceWindowDays=, añade currencyCode)
      → repositories/finance-analytics.repository.ts  (único módulo con @prisma/client para esto)
      → validation/finance-analytics.rules.ts          (PURA, sin Prisma/HTTP, testeada con node:test)
```

`finance-analytics.rules.ts` es la pieza nueva de arquitectura: ningún otro
`*.rules.ts` de este repo hace cálculo agregado (todos son predicados
booleanos o parseo). Sigue el mismo principio ("regla pura + test",
`booking.rules.ts`) pero para agregación: recibe arrays ya cargados por el
repositorio + un `now: Date` inyectado por el llamador, y calcula las 4
métricas con matemática JS plana — cero Prisma, cero HTTP, 100% testeable
con fixtures en memoria.

**No se trajeron `Booking`s crudos al cliente**: el repositorio SÍ trae
todo el `Booking` del tenant al PROCESO DE NODE (sin filtro de fecha, mismo
precedente de "sin paginación en ningún sitio del monorepo" que
`booking.repository.ts#findMany`/`GET /api/bookings`), pero el cálculo
ocurre ahí mismo, en el backend; el frontend solo recibe el resumen ya
agregado.

### Las 4 fórmulas, constantes nombradas (nunca números mágicos sueltos)

| Métrica | Constante | Valor por defecto |
|---|---|---|
| 1. Proyección | `REVENUE_PROJECTION_NEAR_DAYS` / `_MID_DAYS` | 7 / 30 |
| 1b. Realizado | `REALIZED_REVENUE_TRAILING_DAYS` | 30 |
| 2. Matriz de servicio | `SERVICE_MATRIX_WINDOW_DAYS` | 90 (= ventana de recurrencia) |
| 3. Recurrencia | `DEFAULT_RECURRENCE_WINDOW_DAYS` | 90, **configurable** vía `?recurrenceWindowDays=1..365` |
| 4a. Churn de cliente | `CHURN_YELLOW_WINDOW_MULTIPLIER` / `_RED_` | 2x / 3x la ventana de recurrencia |
| 4b. Churn de negocio (semana) | `TENANT_ACTIVITY_WEEK_ALERT_PCT` | -25% |
| 4b. Churn de negocio (mes) | `TENANT_ACTIVITY_MONTH_ALERT_PCT` | -40% |
| 4b. Umbral "datos insuficientes" | `TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED` | 5 reservas `COMPLETED` en el periodo anterior |

**Tratamiento honesto de "datos insuficientes" (obligatorio por `16d`,
verificado en cada rama):**
- Recurrencia: `status: "insufficient_data"` (nunca `0%`) si nadie tiene
  ningún `COMPLETED` en la ventana.
- Matriz de servicio: tier `"sin_datos"` (nunca "bajo" por comparación
  vacía) con menos de 2 servicios activos.
- Churn de negocio: `status: "insufficient_data"` (nunca un `%` calculado,
  cierra explícitamente la trampa "0→1 se lee +∞%") si el periodo ANTERIOR
  tiene menos de 5 `COMPLETED`.
- Churn de cliente: un cliente nuevo sin reservas nunca genera una alerta
  falsa — su ancla es `User.createdAt`, así que "pocos días desde el alta"
  simplemente no cruza el umbral.

**Nombrado exacto de la métrica 2**, por mandato explícito de `16d` §2: el
campo se llama `incomeGenerated` ("ingreso generado"), JAMÁS
`profit`/`margin`/"rentabilidad" — el esquema no tiene ningún campo de
coste a ningún nivel (`Service`/`Resource`/`Booking`). Un test dedicado
(`finance-analytics.rules.test.ts`, "names the income column...") verifica
que la forma del objeto nunca incluye esas claves.

## 3. Verificación

### 3.1 Tests unitarios (`node:test`, sin Postgres)

`apps/api/src/validation/finance-analytics.rules.test.ts` — 24 casos,
cubriendo exactamente los 3 edge cases exigidos por el encargo más varios
adicionales:

- **Un `Tenant` nuevo sin reservas** → proyección en cero (no error),
  recurrencia `insufficient_data`, churn de negocio `insufficient_data`.
- **Un `Tenant` con reservas antiguas fuera de la ventana de recurrencia**
  → sigue leyendo `insufficient_data` (no confunde "hay datos" con "hay
  datos EN LA VENTANA").
- **Un `Service` sin ninguna reserva `COMPLETED`** → entrada con
  `completedCount: 0`/`incomeGenerated: 0`, NUNCA omitida de la matriz.
- Además: umbrales de churn exactos (2x/3x), el caso "0→1 no debe leerse
  como +∞%", clasificación por mediana propia (nunca un umbral absoluto),
  recurrencia con 2 fechas de calendario distintas vs. mismo día, "cliente
  nuevo" basado en el PRIMER `COMPLETED` de toda la historia.

Salida real:

```
$ npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/validation/finance-analytics.rules.test.ts
ℹ tests 24
ℹ pass 24
ℹ fail 0
```

`apps/web/lib/finanzas-format.test.ts` — 12 casos (formato de moneda EUR
vs. USD, fallback ante un código bien formado pero no reconocido por
`Intl`, signo de variaciones, singular/plural de "días").

### 3.2 Prueba real contra Postgres, con cálculo manual de comparación

Postgres real (`core-reservas-db`, el contenedor ya en marcha — nunca
detenido ni reiniciado). Se sembraron 2 tenants de prueba vía un script
Prisma directo, throwaway (`apps/api/scripts/_tmp-finance-verify.ts`,
borrado tras el uso — no forma parte del entregable):

- `hito17b-fin-eur` (EUR, dataset variado: 1 recurso, 3 servicios —uno
  desactivado, debe quedar fuera de la matriz—, 4 clientes cubriendo
  "cliente fiel/recurrente", "cliente nuevo", "cliente con churn por última
  reserva antigua" y "cliente sin ninguna reserva jamás", más ruido
  `PENDING`/`CANCELLED` que nunca debe contar).
- `hito17b-fin-usd` (USD, dataset mínimo: 1 reserva `CONFIRMED`, solo para
  probar que la moneda se ve distinta).

Para el tenant EUR, se calculó cada métrica A MANO con consultas Prisma
directas equivalentes a SQL (no reutilizando `finance-analytics.rules.ts`)
y se comparó campo a campo contra la respuesta real de
`GET /api/analytics/finance` tras iniciar sesión real (`POST
/api/auth/login`) contra el servidor real (`npm run dev:server`):

| Métrica | Cálculo manual (SQL-equivalente) | Respuesta real del endpoint | Coincide |
|---|---|---|---|
| Próximos 7 días | amount=100, count=2 | amount=100, count=2 | Sí |
| Próximos 30 días | amount=120, count=3 | amount=120, count=3 | Sí |
| Realizado 30 días | amount=100, count=2 | amount=100, count=2 | Sí |
| Servicio Popular (90d) | completedCount=4, income=200 | completedCount=4, incomeGenerated=200, tier alto/alto | Sí |
| Servicio Sin Demanda (90d) | completedCount=0, income=0 | completedCount=0, incomeGenerated=0, tier bajo/bajo | Sí |
| Recurrencia | customersWithActivity=2, recurring=1, rate=0.5 | igual, más `newCustomers: 1` (no calculado a mano, verificado por lectura del código) | Sí |
| Churn cliente | Cliente Perdido 300d → RED, Cliente Sin Reservas 300d → RED | igual, `redCount: 2`, `yellowCount: 0` | Sí |

Además, verificado en vivo:

- **Tenant USD**: `currencyCode: "USD"`, `confirmedNext7Days.amount: 75`
  (coincide con el único `Booking CONFIRMED` sembrado, precio 75).
- **Sin sesión** (`GET /api/analytics/finance` sin cookie) → `401`
  (confirma que NO es un endpoint público — el mismo gate que protege
  `/api/bookings`).
- **`?recurrenceWindowDays=abc`** → `400 VALIDATION_ERROR`
  ("must be a valid number") — el manejo de errores estándar del proyecto.
- **`?recurrenceWindowDays=30`** (override real, ventana reducida) →
  `recurringCustomers` pasa de 1 a 0 (las 2 reservas COMPLETED que hacían
  recurrente a "Cliente Fiel" a 40/80 días quedan fuera de una ventana de
  30 días) — confirma que el parámetro configurable de `16d` §3
  ("debe ser configurable") realmente cambia el resultado, no es solo un
  campo decorativo en la respuesta.

### 3.3 `/finanzas` en navegador real

Chromium vía Playwright (instalado en un scratch fuera del repo,
`/tmp/pw-scratch`, `--no-save`; **no se añadió ninguna dependencia al
`package.json` del proyecto**), contra `next dev` real (`npm run
dev:client`, bajo el cerrojo de Next) + `apps/api` real + Postgres real.
Login real (`/login`, formulario `tenantSlug`/`email`/`password`) con los 2
Operators de prueba sembrados arriba.

- **Tenant EUR**: `/finanzas` muestra "100,00 €" / "120,00 €" / "100,00 €"
  en Proyección de ingresos, matriz de servicio con "200.00 — Alto" para
  Servicio Popular y "0.00 — Bajo" para Servicio Sin Demanda, "50.0%" de
  recurrencia con el desglose "1 de 2 clientes", "1 clientes nuevos en la
  ventana", actividad del negocio en "Datos insuficientes" (honesto: el
  dataset de prueba no llega a 5 `COMPLETED` en el periodo anterior), y 2
  alertas rojas de churn ("Cliente Perdido"/"Cliente Sin Reservas", "hace
  300 días"). Sin banner de error de carga.
- **Tenant USD**: mismas 4 secciones, "75,00 US$" (formato `es-ES` para
  USD, visiblemente distinto de "€" — confirma que
  `Intl.NumberFormat("es-ES", { currency })` realmente cambia de símbolo
  por tenant, no un formato fijo), matriz con "Datos insuficientes" en los
  tiers (solo 1 servicio activo, insuficiente para comparar), recurrencia
  "Datos insuficientes", sin alertas de churn (dataset mínimo). Sin banner
  de error de carga.

Capturas de pantalla completas tomadas durante la sesión (no adjuntas a
este repo, revisadas visualmente antes de cerrar la tarea).

### 3.4 Checks del monorepo

Todos ejecutados desde la raíz, bajo el cerrojo de Next donde correspondía
(`until mkdir /tmp/alpha-web.lock ...` / `rmdir` con `trap`):

```
$ npm run lint:server            # limpio, sin salida
$ npm run verify                 # typecheck (api+web) + lint:server + lint:client + npm test + build:server + build:client
  ...
  ℹ tests 335
  ℹ pass 335
  ℹ fail 0
  ...
  Route (app)
  ...
  ƒ /finanzas
  ...
```

`npm test` pasó de 290 (línea base declarada en el encargo) a 335 — mis
tests nuevos (24 de `finance-analytics.rules.test.ts` + 12 de
`finanzas-format.test.ts` = 36) más 9 de `apps/api/src/validation/tenant.rules.test.ts`,
que ya eran parte del working tree al empezar esta tarea (no son míos).

`npm run verify` se ejecutó completo y en verde ANTES de que la tarea
paralela (`hito17-moods-engine-dashboard`) terminara de aplicar sus propios
cambios concurrentes a varios archivos compartidos (`app/globals.css`,
`components/dashboard/sidebar.tsx`, `app/(dashboard)/layout.tsx`, etc. —
ver "Coordinación" abajo). Mis propios archivos son autocontenidos y no
dependen de ese trabajo, pero **el `verify` final, con AMBAS tareas
integradas, no se ha vuelto a ejecutar por mí** — es responsabilidad
conjunta de cierre de hito, no de esta tarea aislada.

## 4. Archivos tocados/creados

**Nuevos (míos):**
- `apps/api/src/repositories/finance-analytics.repository.ts`
- `apps/api/src/validation/finance-analytics.rules.ts`
- `apps/api/src/validation/finance-analytics.rules.test.ts`
- `apps/api/src/services/finance-analytics.service.ts`
- `apps/api/src/controllers/finance-analytics.controller.ts`
- `apps/api/src/routes/finance-analytics.routes.ts`
- `apps/web/types/finance.ts`
- `apps/web/lib/finanzas-api.ts`
- `apps/web/lib/finanzas-format.ts`
- `apps/web/lib/finanzas-format.test.ts`
- `apps/web/app/(dashboard)/finanzas/page.tsx`
- `apps/web/app/(dashboard)/finanzas/finanzas-cards.tsx`
- `docs/hitos/17c_finanzas_panel.md` (este documento)

**Editados (míos, incrementalmente con `Edit`, releídos justo antes):**
- `apps/api/src/app.ts` — 2 líneas (import + `app.use`), wiring del router nuevo.
- `apps/api/src/validation/tenant.rules.ts` — 1 línea, añade `"finanzas"` a
  `RESERVED_TENANT_SLUGS` (evita que un `Tenant.slug` futuro colisione con
  la ruta estática nueva del dashboard — regla obligatoria de
  `apps/web/CLAUDE.md`, mismo mecanismo que ya protege `clients`/
  `resources`/etc.). El resto del diff de este archivo (`isValidCurrencyCode`,
  `MOOD_VALUES`/`isValidMood`) es trabajo previo del Hito 17a y de la tarea
  paralela, no mío.
- `apps/web/proxy.ts` — 1 línea, añade `/finanzas/:path*` al allowlist
  (regla obligatoria del mismo archivo).
- `apps/api/CLAUDE.md` — sección nueva al final.
- `apps/web/CLAUDE.md` — sección nueva al final.
- `docs/architecture.md` — sección nueva al final.

`git diff --stat` de los archivos editados (excluye los nuevos, que no
tienen diff):

```
 apps/api/CLAUDE.md                      | 87 +++++++++++++++++++++++++++++++++
 apps/api/src/app.ts                     |  2 +
 apps/api/src/validation/tenant.rules.ts | 29 +++++++++++  (1 línea mía; 28 son de 17a + Moods, ver arriba)
 apps/web/CLAUDE.md                      | 54 ++++++++++++++++++++
 apps/web/proxy.ts                       |  1 +
 docs/architecture.md                    | 39 +++++++++++++++
 6 files changed, 212 insertions(+)
```

Sin `git add`, sin commit — según instrucción explícita del encargo.

## 5. Desviaciones declaradas frente al encargo

- **Ventana de la matriz de servicio (métrica 2) no es independientemente
  configurable** — reutiliza `SERVICE_MATRIX_WINDOW_DAYS` (= el valor por
  defecto de la ventana de recurrencia, 90 días) en vez de aceptar su
  propio `?serviceMatrixWindowDays=`. `16d` solo exige configurabilidad
  explícita para la ventana de RECURRENCIA (métrica 3); extenderlo a la
  matriz es una mejora razonable no pedida, dejada pendiente.
- **Fechas en aritmética UTC**, no en el reloj local del `Tenant.timezone`
  (a diferencia de `business-hours.rules.ts`/`zoned-time.ts`). Declarado
  como aproximación aceptada en `apps/api/CLAUDE.md` y en los comentarios
  del propio código: una ventana de "N días atrás" no tiene el mismo riesgo
  que "¿está esto dentro del horario de apertura de HOY?", donde un error
  de zona horaria rechazaría una reserva válida.
- **`price` es el precio ACTUAL del `Service`**, no un snapshot histórico
  del momento de cada reserva — el schema no guarda ese histórico en
  ningún sitio, así que esta es la misma aproximación que `16d` §1 ya
  declara para la propia ausencia de campo de coste/moneda histórica.
- **Alertas de churn de cliente, capadas a 50** (`CUSTOMER_CHURN_ALERTS_MAX_RESULTS`)
  por tamaño de payload — los contadores (`yellowCount`/`redCount`) son
  siempre exactos, solo la lista se recorta.

## 6. Pendientes / no verificado (declarado explícitamente)

- **`npm run verify` conjunto, con el trabajo de la tarea paralela de Moods
  ya integrado, no se ha re-ejecutado.** Mi propio `verify` pasó en verde
  contra un snapshot del repo que aún no incluía todos los cambios
  concurrentes de `hito17-moods-engine-dashboard` (confirmado por
  `git status` al cerrar: `app/globals.css`, `sidebar.tsx`,
  `app/(dashboard)/layout.tsx`, `mood.ts`, etc. seguían modificándose
  después de mi última corrida). Ningún archivo mío depende de ese
  trabajo, pero el cierre conjunto del Hito 17 debería correr `verify` una
  vez más con ambas tareas fusionadas.
- **El enlace de navegación a `/finanzas` no existe todavía** en
  `components/dashboard/sidebar.tsx` (por diseño — lo añade la tarea
  paralela). Hoy la ruta solo es alcanzable escribiendo la URL a mano; la
  protección real (`app/(dashboard)/layout.tsx#getCurrentOperator()` +
  `proxy.ts`) ya está activa de todas formas.
- **No se probó** en Safari/Firefox (solo Chromium), en un lector de
  pantalla, ni en un dispositivo móvil real — mismo patrón de "no
  verificado" que hitos anteriores del portal público.
- **No se instaló ninguna librería de gráficos.** La matriz de servicio y
  las alertas se muestran como listas/tarjetas con cifras tabulares, sin
  ningún sparkline ni gráfico. Si en el futuro se quisiera una
  visualización real (p.ej. una serie temporal de ingresos), haría falta
  una librería nueva — decisión de dependencia que requiere aprobación
  aparte bajo el gate de la constitución raíz, no tomada aquí.
- **Los 2 tenants de prueba (`hito17b-fin-eur`/`hito17b-fin-usd`) quedan
  en la base de datos de desarrollo** (`core-reservas-db`), mismo patrón
  que otros tenants de prueba ya documentados en `apps/web/CLAUDE.md`
  (`hito5-tenant-a`, `h13m6-12270`) — no se borraron, sirven como evidencia
  reproducible.
- **La variación de actividad semana/mes (métrica 4b) no se pudo ejercitar
  con `status: "ok"` en la prueba de Postgres real** (el dataset sembrado
  no alcanza el mínimo de 5 `COMPLETED` en el periodo anterior) — sí está
  cubierta con `status: "ok"` en los tests unitarios
  (`finance-analytics.rules.test.ts`, casos de "flags a >= 25% weekly
  drop..." y "mild drop..."), pero no se vio un `%` real renderizado en
  pantalla contra datos de Postgres.

## 7. Coordinación con la tarea paralela

Ningún archivo de propiedad exclusiva de `hito17-moods-engine-dashboard`
fue tocado (`components/dashboard/sidebar.tsx`, `app/globals.css`,
`components/public/**`). Los 3 archivos compartidos que sí se editaron
(`apps/api/CLAUDE.md`, `apps/web/CLAUDE.md`, `docs/architecture.md`) se
releyeron justo antes de cada `Edit`, y en los 3 casos el contenido
coincidía con la última versión conocida (sin cambios concurrentes de la
otra tarea en esas secciones concretas en el momento de editar). El
cerrojo de Next (`/tmp/alpha-web.lock`) se mantuvo únicamente durante cada
uso concreto (`verify`, y el arranque/parada de `next dev` para la prueba
de navegador) y se liberó inmediatamente después en ambos casos.
