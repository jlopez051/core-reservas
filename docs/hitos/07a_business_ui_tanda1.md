Documento de Cierre: Hito 7 — Tanda 1 (Fase 0: infraestructura común de UI,
Fase 1: pantalla `Resources`, Fase 2: pantalla `Services`)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 7, Tanda 1 de 3 (de un plan de 7 fases 0-6 aprobado por el
  founder; Clientes, Reservas/dashboard híbrido, Equipo y Ajustes de
  Negocio quedan para las Tandas 2 y 3)
Estado: Completado y Aprobado (revisado y verificado independientemente por
  el CEO — ver commit de este hito). `apps/api` no se tocó (`git diff
  --stat -- apps/api` vacío) y no se instaló ninguna dependencia nueva de
  npm.

## 1. Resumen del hito

Primera pantalla de negocio real de `apps/web` (Hito 6 solo dejó el shell
y el login, sin pantallas de negocio). Esta tanda entrega:

- **Fase 0** — la infraestructura común que las pantallas de negocio de
  esta y las próximas dos tandas van a reusar: un cliente HTTP para
  Client Components (`lib/api-client.ts`), un patrón de tabla reutilizable
  sobre `@tanstack/react-table` (`components/ui/data-table.tsx`), un
  patrón de formulario reutilizable sobre `react-hook-form` + `zod`
  (`hooks/use-zod-form.ts`), un helper de control de acceso en UI
  (`hooks/use-can.ts` + `components/auth/role-gate.tsx`), y un componente
  `Dialog` de shadcn/ui (`components/ui/dialog.tsx`).
- **Fase 1** — `/resources`: listado, alta, edición y "Desactivar" de
  `Resource`.
- **Fase 2** — `/services`: mismo patrón exacto, con los campos
  adicionales `durationMin`/`price`.

Ambas pantallas son visibles para `TENANT_ADMIN` y `TENANT_STAFF`; solo
los controles de mutación (crear/editar/desactivar) están ocultos para
`TENANT_STAFF` — puramente cosmético, el backend sigue rechazando con
`403` a cualquier intento forzado (verificado en la sección 5).

## 2. Verificación de contratos antes de codificar

Antes de escribir ningún componente se releyeron directamente (no de
memoria) los contratos exactos de `apps/api`:

- `apps/api/src/schemas/{resource,service}.schema.ts` y
  `src/validation/{resource,service}.rules.ts` — reglas de forma
  (`name` no vacío, `durationMin` entero positivo, `price` >= 0) que los
  formularios del cliente replican para UX (sección 4).
- `apps/api/src/controllers/{resource,service}.controller.ts` y
  `src/routes/{resource,service}.routes.ts` — confirmando que
  `POST`/`PATCH`/`DELETE` exigen `authorize('TENANT_ADMIN')` y ambos `GET`
  aceptan `authorize('TENANT_ADMIN', 'TENANT_STAFF')`, y que `tenantId`
  nunca se envía desde el cliente (siempre `req.auth.tenantId`).
- **`apps/api/src/repositories/{resource,service}.repository.ts`** —
  hallazgo importante que cambió el diseño de la UI: `findMany()` filtra
  `isActive: true` por defecto (`includeInactive` por defecto es
  `false`), y ni `resource.service.ts#listResources` ni
  `service.service.ts#listServices` lo sobreescriben. Es decir, **`GET
  /api/resources` / `GET /api/services` NUNCA devuelven entidades
  desactivadas.** Verificado por HTTP directamente (sección 5, caso 3):
  tras un `DELETE` (soft-delete), el elemento desaparece del siguiente
  `GET`, no queda listado con `isActive: false`. Por eso ambas pantallas,
  tras un "Desactivar" exitoso, **eliminan la fila localmente** en vez de
  actualizarla in-place con `isActive: false` — lo contrario habría
  mostrado una fila que una recarga de página jamás mostraría. Este es
  exactamente "el filtro esperado" al que se refería el criterio de
  verificación del brief.
- `prisma/schema.prisma#Service.price` es `Decimal`. Confirmado por HTTP
  (sección 5, caso 4): el JSON de respuesta serializa `price` como
  **string** (`"15.5"`, nunca `15.5` numérico) — `Prisma.Decimal#toJSON()`
  devuelve un string. `apps/web/types/service.ts#ServiceDto.price` está
  tipado como `string` por esto, con el formulario parseándolo a `number`
  para editar y devolviendo un `number` en el submit (lo que
  `createServiceSchema`/`updateServiceSchema` esperan).
- `@tanstack/react-table` instalado es **v9.2.4** (no v8, que es lo que
  la mayoría de ejemplos/memoria entrenada asume). v9 es una reescritura
  con ruptura de API: `useReactTable` → `useTable`, `getCoreRowModel()`
  desaparece (el core row model es automático), features opcionales se
  registran vía `tableFeatures({...})`, y el render usa
  `<table.FlexRender cell={cell} />` en vez de `flexRender(...)`
  standalone. Verificado leyendo directamente
  `node_modules/@tanstack/react-table/skills/{getting-started,migrate-v8-to-v9}/SKILL.md`
  y los `.d.ts` instalados (`dist/index.d.ts`, `dist/useTable.d.ts`,
  `dist/FlexRender.d.ts`, `@tanstack/table-core/dist/helpers/columnHelper.d.ts`)
  antes de escribir `components/ui/data-table.tsx` — no se asumió la API
  v8 de memoria, siguiendo la regla de "sin APIs inventadas" (root
  CLAUDE.md sección 5 / criterio de verificación de la firma).
- `@hookform/resolvers` **no está instalado** (no en la lista aprobada de
  Hito 6). `hooks/use-zod-form.ts` implementa el puente
  `react-hook-form` + `zod` a mano (misma idea que
  `app/(auth)/login/page.tsx` ya hacía manualmente con `safeParse`, solo
  generalizada) en vez de instalar la dependencia — ver desviaciones,
  sección 3.

## 3. Dependencias — ninguna nueva instalada

`git diff apps/web/package.json` → sin cambios. No se ejecutó
`npm install` en ningún momento. Todo lo usado en esta tanda
(`@tanstack/react-table`, `react-hook-form`, `zod`, `radix-ui`,
`class-variance-authority`, `clsx`, `tailwind-merge`) ya estaba instalado
desde Hito 6.

`npx shadcn add table`/`dialog`/`form` **no se ejecutaron**: dado que
Hito 6 ya dejó documentado que la CLI de shadcn trae paquetes no
aprobados (`lucide-react`, `tw-animate-css`), y que replicar el patrón a
mano sobre las dependencias ya aprobadas era más simple y no introducía
nada nuevo, se escribieron `components/ui/data-table.tsx` y
`components/ui/dialog.tsx` a mano siguiendo el estilo/convenciones ya
usadas por `components/ui/button.tsx` (mismo patrón de
`data-slot`/`cva`/`cn()`, mismo namespace `radix-ui` para primitivas). Es
la misma filosofía de desviación que Hito 6 ya estableció, aplicada
proactivamente para no repetir el mismo hallazgo.

**Desviación explícita — `Dialog` sin animación de apertura/cierre:**
`components/ui/dialog.tsx` no usa las clases `animate-in`/`fade-in-0`/etc.
porque esas utilidades pertenecen al plugin `tailwindcss-animate` /
`tw-animate-css`, que Hito 6 desinstaló explícitamente por no estar
aprobado. El diálogo se muestra/oculta sin transición CSS — una
simplificación deliberada y documentada en el propio archivo, no un
error.

**Desviación explícita — un único `any` documentado:**
`components/ui/data-table.tsx#AppColumnDef` usa `any` como parámetro
`TValue` de `ColumnDef`, con un comentario y un
`eslint-disable-next-line` justificándolo: un array de columnas
heterogéneo (texto, número, booleano, una columna `display` sin valor)
no puede fijar un único `TValue` concreto, y `@tanstack/react-table`
resuelve exactamente el mismo problema con `any` en la firma pública de
`ColumnHelper.columns()` (verificado en
`node_modules/@tanstack/table-core/dist/helpers/columnHelper.d.ts`). Es
la única excepción a "prohibido `any`" (root CLAUDE.md sección 5) en toda
la tanda, y replica el contrato público de la librería en vez de
inventar un workaround menos honesto.

## 4. Archivos nuevos/modificados

**Fase 0 — infraestructura común:**
- `apps/web/lib/api-client.ts` — `apiGet`/`apiPost`/`apiPatch`/`apiDelete`
  genéricos, parsean el envelope `ApiResponse<T>` una sola vez, lanzan
  `ApiRequestError` (status + code + message) en cualquier error;
  `isApiRequestError()` como type guard.
- `apps/web/components/ui/data-table.tsx` — `DataTable<TData>`,
  `createAppColumnHelper<TData>()`, tipos `AppTableFeatures`/`AppColumnDef`
  compartidos (ver sección 2 sobre la v9 de `@tanstack/react-table`).
- `apps/web/hooks/use-zod-form.ts` — `useZodForm(schema, formProps)`,
  envuelve `useForm` de `react-hook-form` y expone
  `handleValidatedSubmit(onValid)` que corre `schema.safeParse` y mapea
  errores de Zod a `setError` de RHF, sin `@hookform/resolvers`.
- `apps/web/hooks/use-can.ts` — `useCan(...allowedRoles)`, UX-only.
- `apps/web/components/auth/role-gate.tsx` — `<RoleGate allow={[...]}>`,
  envoltorio declarativo de `useCan`.
- `apps/web/components/ui/dialog.tsx` — `Dialog`/`DialogTrigger`/
  `DialogContent`/`DialogHeader`/`DialogFooter`/`DialogTitle`/
  `DialogDescription` sobre `radix-ui`'s `Dialog` namespace.
- `apps/web/types/resource.ts`, `apps/web/types/service.ts` — DTOs
  manuales (mismo patrón que `lib/api-server.ts#TenantBrandingInfo` de
  Hito 6: nunca se importa `@prisma/client` en `apps/web`).

**Fase 1 — `/resources`:**
- `apps/web/app/(dashboard)/resources/page.tsx`
- `apps/web/app/(dashboard)/resources/resource-form-dialog.tsx`

**Fase 2 — `/services`:**
- `apps/web/app/(dashboard)/services/page.tsx`
- `apps/web/app/(dashboard)/services/service-form-dialog.tsx`

**Navegación:**
- `apps/web/components/dashboard/sidebar.tsx` (modificado) — nuevo array
  `NAV_ITEMS` (`Dashboard`/`Recursos`/`Servicios`), resaltado del item
  activo vía `usePathname()`. Ambos ítems visibles para los dos roles —
  la restricción de mutación vive dentro de cada pantalla, no a nivel de
  visibilidad del ítem de navegación.

**Sin cambios:** `apps/api/**` (confirmado, sección 6),
`apps/web/package.json`/`package-lock.json` raíz (sin nuevas
dependencias).

## 5. Evidencia de pruebas (contra Postgres real en Docker, `apps/api` en
`localhost:4000`, `apps/web` en `localhost:3000`, tenant real
`hito6-real-docker` reusado de Hito 6 — los fixtures `hito5-tenant-a`/`b`
de Hito 5 ya no existen en este volumen de Docker, confirmado por
consulta directa a Postgres antes de sembrar operators nuevos)

Fixtures para esta tanda (creados/reseteados vía el script idempotente
`seed-operator.ts` ya aprobado en Hito 5 — un `upsert`, no una migración,
no requiere aprobación explícita per root CLAUDE.md sección 4):
- `TENANT_ADMIN`: `admin@hito6-real.test` (tenant `hito6-real-docker`).
- `TENANT_STAFF`: `staff@hito6-real.test` (mismo tenant).

### 5.1 — Backend HTTP, vía el rewrite same-origin de `apps/web` (`localhost:3000/api/...`) y directo (`localhost:4000/api/...`)

1. `docker ps` → `core-reservas-db` healthy. `apps/api`/`apps/web` dev
   servers corriendo simultáneamente contra el Postgres real.
2. Login `TENANT_ADMIN` (`POST /api/auth/login`, `tenantSlug:
   hito6-real-docker`) → `200`, cookie de sesión.
3. `Resource`: `GET /api/resources` (vacío) → `POST` (`{name: "Sala
   Verificacion"}`) → `201` → `PATCH` (`{name: "Sala Verificacion
   (editada)"}`) → `200` → `DELETE` → `200` (`isActive: false` en la
   respuesta) → `GET /api/resources` de nuevo → el recurso **ya no
   aparece** (confirma el hallazgo de la sección 2: el listado filtra
   inactivos).
4. `Service`: `POST` (`{name: "Corte", durationMin: 30, price: 15.5}`) →
   `201`, respuesta con `"price":"15.5"` (**string**, confirmando el
   `Decimal#toJSON()` de la sección 2) → `PATCH` (`{price: 18.75}`) →
   `200` → `POST` con `durationMin: 0` → `400 VALIDATION_ERROR`
   (`"durationMin must be a positive integer (minutes)"`) → `POST` con
   `price: -5` → `400 VALIDATION_ERROR` (`"price must be >= 0"`) →
   `DELETE` → `200` → `GET /api/services` → vacío (mismo filtro que
   `Resource`).
5. RBAC — login `TENANT_STAFF` → `GET /api/resources` / `GET
   /api/services` → `200` (lectura permitida a ambos roles) → `POST`,
   `PATCH`, `DELETE /api/resources` **forzados por curl** (nunca desde la
   UI) → los tres devuelven `403 FORBIDDEN`
   (`"You do not have permission to perform this action."`), tanto por el
   rewrite (`:3000`) como directo contra `apps/api` (`:4000`) — la UI es
   cosmética, la seguridad real es del backend, exactamente como pide el
   criterio de verificación.

### 5.2 — Navegador real (Playwright/Chromium headless, 15 escenarios, todos `PASS`, cero errores de consola)

Usando el skill `webapp-testing` (QA Engineer): login real por formulario
HTML, clics reales sobre roles/texto (`getByRole`, `getByText`, nunca
selectores CSS frágiles), capturas de pantalla en `/tmp/qa-screens/`.

| # | Escenario | Resultado |
|---|---|---|
| 1 | Login como `TENANT_ADMIN` | PASS |
| 2 | Sidebar muestra Dashboard/Recursos/Servicios | PASS |
| 3 | `/resources`: tabla + botón "Nuevo recurso" visibles | PASS |
| 4 | Crear recurso vía diálogo → fila nueva sin recargar página | PASS |
| 5 | Editar recurso (diálogo precargado) → fila actualizada in-place | PASS |
| 6 | Desactivar recurso → fila desaparece de la tabla | PASS |
| 7 | `/services`: tabla + botón "Nuevo servicio" visibles | PASS |
| 8 | Crear servicio (`durationMin: 30`, `price: 15.5`) → fila con "30 min" / "15.50" | PASS |
| 9 | `durationMin: 0` → error inline, **sin** petición `POST` (bloqueado en cliente) | PASS |
| 10 | `price: -5` → error inline, **sin** petición `POST` | PASS |
| 11 | Desactivar servicio → fila desaparece de la tabla | PASS |
| 12 | Logout + login como `TENANT_STAFF` | PASS |
| 13 | `/resources` como `TENANT_STAFF`: sin botones "Nuevo recurso"/"Editar"/"Desactivar" | PASS |
| 14 | `/services` como `TENANT_STAFF`: sin botón "Nuevo servicio" (ni Editar/Desactivar) | PASS |
| 15 | Sidebar de `TENANT_STAFF` sigue mostrando Recursos/Servicios (solo se oculta la mutación, no la navegación) | PASS |

Resultado: **15/15 PASS**, consola del navegador sin errores en ningún
paso. Capturas relevantes: `01-admin-dashboard.png`,
`02-resources-list.png`, `03-resource-create-dialog.png`,
`04-resources-after-deactivate.png`, `05-services-list.png`,
`06-service-invalid-duration.png`, `07-service-invalid-price.png`,
`08-staff-resources.png`, `09-staff-services.png` (en
`/tmp/qa-screens/`, no versionadas — evidencia de esta sesión, no
artefacto del repo).

Nota de infraestructura de pruebas: Playwright + Chromium se instalaron
en un proyecto npm **desechable fuera del repo** (`/tmp/qa-project`, `npm
install playwright --no-save`) solo para este smoke test manual — no se
tocó `apps/web/package.json` ni el lockfile del monorepo. No queda
ninguna dependencia de test nueva en el repo tras esta tanda.

### 5.3 — Calidad de código

6. `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
   Nota: se encontró y corrigió en el camino un error real de
   `react-hooks/set-state-in-effect` (regla del plugin ESLint de React
   Compiler que trae la versión de `eslint-config-next` instalada,
   nueva desde la última vez que se tocó `apps/web`): el patrón inicial
   (`useCallback` que llama `setState` como primera línea + `useEffect`
   que lo invoca) quedó reescrito como el patrón de fetch-en-efecto
   documentado por React (función `async` inline, sin `setState` síncrono
   antes de un `await`, flag `cancelled` para el cleanup) en ambas
   pantallas.
7. `npm run build --workspace=apps/web` → compila y tipa limpio
   (TypeScript estricto, sin `any` salvo la única excepción documentada
   de la sección 3), genera `/`, `/login`, `/resources`, `/services`.

## 6. Gobernanza

- **`apps/api` sin tocar**: `git diff --stat -- apps/api` → sin salida
  (vacío), confirmado antes y después de esta tanda.
- **Sin dependencias nuevas**: `apps/web/package.json` sin diff; no se
  ejecutó `npm install` contra el monorepo en ningún momento de esta
  tanda.
- **Sin migraciones ni cambios de esquema**: no se tocó
  `prisma/schema.prisma` ni se ejecutó `prisma migrate`.
- **Sin cambios de autenticación/autorización**: `useCan`/`RoleGate` son
  explícitamente cosméticos (UX), documentados como tales en el propio
  código; la única fuente de verdad de permisos sigue siendo
  `apps/api/src/middleware/authorize.ts` (verificado en la sección 5.1,
  caso 5, con `curl` forzado).
- **Sin endpoints públicos nuevos**: cero cambios de rutas en `apps/api`.
- **Secretos/PII**: ninguna credencial ni token se imprimió en logs
  durante esta sesión; los passwords de los operators de prueba se
  pasaron solo como variables de entorno de un comando puntual
  (`seed-operator.ts`, que además nunca imprime email/password en su
  salida, por diseño desde Hito 5), nunca hardcodeados en código fuente
  ni en este documento más allá de la referencia explícita a un valor de
  desarrollo desechable.

## 7. Pendiente / fuera de alcance de esta tanda

- `Clientes` (`User`), `Reservas`/dashboard híbrido (`Booking` + KPIs +
  calendario), `Equipo` (`Operator`) y `Ajustes de Negocio` (`Tenant`) —
  Tandas 2 y 3 del Hito 7.
- Reactivar un `Resource`/`Service` desactivado: el backend no expone esa
  operación en este hito (`updateResourceSchema`/`updateServiceSchema`
  no aceptan `isActive`) — coherente con el alcance de Hito 3, no es un
  vacío de esta tanda.
- Paginación/orden/filtro en `DataTable`: no registrados en
  `tableFeatures({...})` porque los listados de esta tanda son pequeños y
  sin paginación en el backend; se puede añadir sin romper el patrón
  cuando una pantalla futura lo necesite (registrar el feature slot
  correspondiente).
