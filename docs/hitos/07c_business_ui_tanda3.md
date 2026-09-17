Documento de Cierre: Hito 7 — Tanda 3 (Fase 5: pantalla `Equipo`, Fase 6
backend: `PATCH /api/tenants/:id/branding`, Fase 6 frontend: `/settings`)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 7, Tanda 3 de 3 — ÚLTIMA tanda del Hito 7 (Tandas 1 y 2 ya
  completadas y commiteadas, commits `5b66a23` y `56d3970`)
Estado: Fase 5 completada y verificada. Fase 6 backend completada,
  verificada, y ACEPTADA por el CEO tras revisión independiente. Fase 6
  frontend (`/settings`) completada y verificada. **Hito 7 completo
  (fases 0-6)**, pendiente de la revisión visual final del founder.

## Fase 5 — `/team` (CRUD de `Operator`)

### 1. Resumen

Backend ya existía desde Hito 5 (`apps/api` no se tocó en esta fase — `git
diff --stat -- apps/api prisma/schema.prisma` vacío, confirmado antes y
después). Esta fase entrega la pantalla `/team`: listado, alta, edición, y
un toggle Activar/Desactivar (en ambas direcciones) de `Operator`.

### 2. Verificación de contratos antes de codificar

Releídos directamente (no de memoria) antes de escribir ningún componente:

- `apps/api/src/schemas/operator.schema.ts` — `createOperatorSchema`:
  `email` + `password` (mín. 8 caracteres, `isValidPassword`) + `role`
  (`z.enum(["TENANT_ADMIN","TENANT_STAFF"], ...)`). `updateOperatorSchema`:
  `.partial().strict()` sobre `email`/`password`/`role`/`isActive` —
  cualquier subconjunto es válido.
- `apps/api/src/controllers/operator.controller.ts` — nunca devuelve
  `passwordHash` (usa `SafeOperator = Omit<Operator, "passwordHash">`,
  confirmado leyendo `operator.service.ts#toSafeOperator`, que
  explícitamente destructura y descarta `passwordHash` antes de que
  cualquier valor llegue al controller). `types/operator.ts#OperatorDto`
  no tiene ese campo.
- `apps/api/src/routes/operator.routes.ts` — **HALLAZGO IMPORTANTE, más
  estricto de lo que el patrón de Resource/Service/User/Booking sugería**:
  los 4 verbos (`POST`/`GET`/`GET :id`/`PATCH :id`) requieren
  `authorize('TENANT_ADMIN')` **ÚNICAMENTE** — a diferencia de
  `Resource`/`Service` (Tanda 1, donde ambos `GET` son compartidos por los
  2 roles) y muy a diferencia de `User`/`Booking` (Tanda 2, permiso
  idéntico en los 4 verbos para ambos roles). Aquí ni siquiera el `GET`
  (listar/leer) está disponible para `TENANT_STAFF` — verificado por
  `curl` forzado, sección 5. Esto cambió el diseño de la pantalla respecto
  al patrón que siguieron `/resources`/`/services`/`/clients`: ver sección
  4.
- Sin `DELETE /api/operators/:id` (mismo criterio que `User`, Hito 4).
  `apps/api/src/repositories/operator.repository.ts#findMany` **no**
  filtra por `isActive` (a diferencia de `resource.repository.ts`/
  `service.repository.ts`) — todo operador, activo o no, aparece siempre
  en `GET /api/operators`. `updateOperatorSchema` acepta `isActive` en
  ambas direcciones (`true`↔`false`), así que "desactivar" y "reactivar"
  son ambos un simple `PATCH`.
- `apps/api/src/services/operator.service.ts#updateOperator` — si se
  cambia `email`, re-verifica unicidad `(tenantId, email)` y lanza `409
  CONFLICT` si ya existe otro operador con ese email en el tenant (mismo
  patrón de pre-check que `create`).
- `packages/types/src/index.ts` — `OperatorRole` ya existe como tipo
  compartido (`"TENANT_ADMIN" | "TENANT_STAFF"`), reutilizado en
  `types/operator.ts#OperatorDto.role` en vez de redeclarar un union local
  (es el mismo tipo que `hooks/use-can.ts`/`components/auth/role-gate.tsx`
  ya consumen para el rol de la sesión activa).

### 3. Dependencias

Ninguna nueva. `git diff apps/web/package.json` de esta fase → sin
cambios.

### 4. Decisión de diseño derivada del hallazgo de la sección 2

Como `GET /api/operators` (ambos, list y by-id) también exige
`TENANT_ADMIN`, no existe una vista de solo lectura que ofrecer a
`TENANT_STAFF` — a diferencia de `/resources`/`/services` (Tanda 1), donde
`TENANT_STAFF` sí ve la tabla completa y solo pierde los botones de
mutación. Decisiones tomadas en consecuencia:

1. **`components/dashboard/sidebar.tsx`**: el ítem "Equipo" se oculta por
   completo para `TENANT_STAFF` (`adminOnly: true` en `NAV_ITEMS`, filtrado
   con `useCan("TENANT_ADMIN")`) — mostrar un enlace a una página que
   siempre va a fallar habría sido peor UX que directamente no mostrarlo.
   Los demás ítems (`Dashboard`/`Clientes`/`Recursos`/`Servicios`) siguen
   visibles para ambos roles, sin cambios.
2. **`app/(dashboard)/team/page.tsx`**: el `useEffect` de carga inicial NO
   se ejecuta en absoluto si `useCan("TENANT_ADMIN")` es `false` — nunca
   dispara un `GET /api/operators` condenado a devolver `403`. Un
   `TENANT_STAFF` que navegue a `/team` directamente por URL (bypaseando
   el sidebar) ve un mensaje explícito "No tienes permiso para ver esta
   sección." en vez de un error de carga genérico o una tabla vacía
   confusa.
3. Dentro de la pantalla (visible solo para `TENANT_ADMIN`), los controles
   de mutación ("Nuevo operador", "Editar", "Activar"/"Desactivar") además
   siguen envueltos en `<RoleGate allow={["TENANT_ADMIN"]}>`, por
   consistencia con el resto de la app y como defensa en profundidad —
   aunque en la práctica, para cuando se renderiza esta pantalla, el rol ya
   es `TENANT_ADMIN` por el punto 2.

Ninguna de estas 3 decisiones es una medida de seguridad real —
`apps/api`'s `authorize()` sigue siendo la única, exactamente como en
todas las pantallas anteriores; son puramente UX para no ofrecer una
navegación que el backend rechazaría de inmediato.

### 5. Archivos nuevos/modificados

- `apps/web/types/operator.ts` — `OperatorDto` (reutiliza `OperatorRole`
  de `@core-reservas/types`).
- `apps/web/app/(dashboard)/team/page.tsx` — listado (`DataTable`), alta,
  edición, toggle Activar/Desactivar (upsert-by-id siempre, nunca remueve
  filas — ver hallazgo de `findMany` en la sección 2), y el mensaje de
  "sin permiso" para `TENANT_STAFF` navegando directo por URL.
- `apps/web/app/(dashboard)/team/operator-form-dialog.tsx` — alta
  (email+password+role) y edición (email/role siempre; password opcional
  — en blanco significa "no cambiar", nunca se envía una cadena vacía en
  el `PATCH`).
- `apps/web/components/dashboard/sidebar.tsx` (modificado) — añade
  `{ href: "/team", label: "Equipo", adminOnly: true }`, filtrado por
  `useCan("TENANT_ADMIN")`.

**Sin cambios:** `apps/api/**`, `prisma/schema.prisma`.

### 6. Evidencia de pruebas (contra Postgres real en Docker, tenant
`hito6-real-docker`, operators `admin@hito6-real.test`/
`staff@hito6-real.test` reutilizados de Tanda 2)

**6.1 — Backend HTTP directo (`localhost:4000`)**

1. Login `TENANT_ADMIN` → `200`.
2. `GET /api/operators` → `200`, lista de operadores existentes (incluye
   operadores creados por el CEO en su propia verificación de Tanda 2,
   confirmando que el listado es real, no un fixture aislado).
3. `POST /api/operators` (`{email, password:"testpass123", role:
   "TENANT_STAFF"}`) → `201`, cuerpo exacto `{id, tenantId, email, role,
   isActive, createdAt}` (coincide con `OperatorDto`) — **sin
   `passwordHash`** (`grep` verificado, ausente).
4. `PATCH {isActive:false}` → `200`, `isActive:false`. `PATCH
   {isActive:true}` (reactivar) → `200`, `isActive:true` — **ambas
   direcciones funcionan**, a diferencia de Resource/Service.
5. `PATCH {role:"TENANT_ADMIN"}` (solo ese campo) → `200`, confirma
   `.partial()`.
6. `POST` con `password:"short"` (5 caracteres) → **`400
   VALIDATION_ERROR`** (`"password must be at least 8 characters"`).
7. `DELETE /api/operators/:id` → **`404`** (ruta inexistente en absoluto,
   ni siquiera un soft-delete).
8. RBAC — login `TENANT_STAFF` → forzado por `curl` en los 4 verbos:
   - `GET /api/operators` → **`403 FORBIDDEN`**.
   - `GET /api/operators/:id` → **`403 FORBIDDEN`**.
   - `POST /api/operators` → **`403 FORBIDDEN`**.
   - `PATCH /api/operators/:id` → **`403 FORBIDDEN`**.
   Los 4 verificados también vía el rewrite same-origin (`localhost:3000/api/...`),
   mismo resultado. Este es el hallazgo de la sección 2/4: `TENANT_STAFF`
   no tiene NINGÚN acceso a `/api/operators`, ni siquiera de lectura.

**6.2 — Navegador real (Playwright/Chromium headless)**, proyecto
desechable (`/tmp/qa-project-tanda2/qa5-team.js`), capturas en
`/tmp/qa-screens-tanda3/` (no versionadas):

| # | Escenario | Resultado |
|---|---|---|
| 1 | Sidebar muestra "Equipo" para `TENANT_ADMIN` | PASS |
| 2 | `/team`: tabla + botón "Nuevo operador" visibles para admin | PASS |
| 3 | Alta de operador vía diálogo → fila nueva sin recargar | PASS |
| 4 | Toggle "Desactivar" → badge "Inactivo", botón cambia a "Activar" | PASS |
| 5 | Toggle "Activar" (reactivar) → badge vuelve a "Activo" | PASS |
| 6 | Editar operador (cambiar rol) → columna "Rol" actualizada in-place | PASS |
| 7 | Sidebar OCULTA "Equipo" para `TENANT_STAFF` | PASS |
| 8 | Navegación directa a `/team` por URL como `TENANT_STAFF` → mensaje "No tienes permiso para ver esta sección.", sin error de carga genérico ni crash | PASS |
| 9 | Cero errores de consola en todo el flujo | PASS |

**9/9 PASS.** Capturas relevantes: `team-01-sidebar-admin.png`,
`team-02-list.png`, `team-04-created.png`, `team-05-deactivated.png`,
`team-06-reactivated.png`, `team-08-edited.png`,
`team-09-sidebar-staff.png`, `team-10-staff-direct-nav.png`.

**6.3 — Calidad de código**

10. `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
11. `npm run build --workspace=apps/web` → compila y tipa limpio. Rutas
    generadas: `/`, `/clients`, `/login`, `/resources`, `/services`,
    `/team`.
12. Cero `any` nuevo (grep verificado en los archivos de esta fase).
13. `git diff --stat -- apps/api prisma/schema.prisma` → vacío.

### 7. Gobernanza (Fase 5)

- **`apps/api` sin tocar**, sin dependencias nuevas, sin migraciones.
- **Sin cambios de autenticación/autorización reales**: `useCan`/`RoleGate`
  siguen siendo puramente UX; `apps/api`'s `authorize()` sigue siendo la
  única fuente de verdad, re-verificada por `curl` forzado en los 4 verbos
  (sección 6.1, caso 8).
- **Secretos/PII**: ninguna contraseña de operador se imprimió en logs.
  Las contraseñas de prueba se pasaron solo dentro del cuerpo JSON de
  peticiones `curl` puntuales, nunca hardcodeadas en código fuente.

---

## Fase 6 backend — `PATCH /api/tenants/:id/branding`

### 1. Resumen

Diseño exacto aprobado por el founder (tarea `hito7-tanda3-branding-backend`),
implementado sin ninguna desviación: una ruta nueva y separada que deja a
un `TENANT_ADMIN` auto-editar el branding visual (`logoUrl`/
`primaryColor`/`secondaryColor`) de su propio tenant, sin tocar en
absoluto la ruta de gestión de plataforma existente (`PATCH
/api/tenants/:id`, `platformAuth`).

### 2. Verificación de contratos antes de codificar

Releídos directamente (no de memoria) antes de escribir el nuevo schema:

- `apps/api/src/validation/tenant.rules.ts` — `isValidHexColor` (patrón
  `#fff`/`#1a2b3c`, 3 o 6 dígitos hex). El nuevo
  `updateTenantBrandingSchema` reutiliza esta misma función, no reimplementa
  el patrón.
- `apps/api/src/schemas/tenant.schema.ts#createTenantSchema` — mismos
  campos/validadores para `logoUrl`/`primaryColor`/`secondaryColor` que el
  nuevo schema copia field-por-field (`logoUrl: z.string().url(...).nullable()`,
  etc.).
- `apps/api/src/controllers/tenant.controller.ts#getTenantById` — patrón
  exacto de "`:id` debe coincidir con `req.auth.tenantId`, si no `404`
  (nunca `403`, para no filtrar si el tenant ajeno existe)" — replicado
  tal cual en `updateTenantBranding`.
- `apps/api/src/routes/tenant.routes.ts` — confirmado que `PATCH
  /api/tenants/:id` (la ruta de plataforma) usa `platformAuth`, un
  mecanismo totalmente distinto (`X-Platform-Key` vs JWT de `Operator`) —
  la nueva ruta usa `authenticate` + `authorize('TENANT_ADMIN')`, nunca
  `platformAuth`.

### 3. Archivos modificados (exactamente los 4 aprobados, ninguno más)

- `apps/api/src/schemas/tenant.schema.ts` — nuevo
  `updateTenantBrandingSchema = z.object({logoUrl, primaryColor,
  secondaryColor}).partial().strict()`, reutilizando los validadores de
  `createTenantSchema`. Nuevo tipo `UpdateTenantBrandingInput`.
- `apps/api/src/routes/tenant.routes.ts` — nueva ruta
  `tenantRouter.patch("/api/tenants/:id/branding", authenticate,
  authorize("TENANT_ADMIN"), validateBody(updateTenantBrandingSchema),
  updateTenantBranding)`. La ruta `PATCH /api/tenants/:id` existente NO se
  modificó (mismo middleware chain, mismo comportamiento — ver regresión
  en sección 4).
- `apps/api/src/controllers/tenant.controller.ts` — nuevo handler
  `updateTenantBranding`: saca `tenantId` de `getAuth(req)`, compara
  contra `:id` del path, `404 NotFoundError` si no coincide (mismo patrón
  que `getTenantById`), delegación al service, `200`.
- `apps/api/src/services/tenant.service.ts` — nuevo método
  `updateTenantBranding(id, input)`: re-valida `primaryColor`/
  `secondaryColor` con `isValidHexColor` (defensa en profundidad, mismo
  patrón que `assertValidTenantFields`), persiste solo los 3 campos
  presentes vía `tenantRepository.update` (repositorio existente, sin
  cambios — `TenantUpdateData` ya aceptaba estos 3 campos).

**Sin cambios:** `prisma/schema.prisma` (no hizo falta migración — los 3
campos ya existían en el modelo `Tenant` desde Hito 2).

```
git diff --stat -- apps/api
 apps/api/src/controllers/tenant.controller.ts | 27 ++++++++++++++++++++-
 apps/api/src/routes/tenant.routes.ts          | 20 ++++++++++++++-
 apps/api/src/schemas/tenant.schema.ts         | 24 ++++++++++++++++++
 apps/api/src/services/tenant.service.ts       | 35 ++++++++++++++++++++++++++-
 4 files changed, 103 insertions(+), 3 deletions(-)
```

Exactamente los 4 archivos aprobados, ninguno más.

### 4. Evidencia de pruebas (HTTP real contra Postgres Docker, tenant
`hito6-real-docker`, `admin@hito6-real.test`/`staff@hito6-real.test`)

1. Login `TENANT_ADMIN` → `200`.
2. `GET /api/tenants/:id` (baseline) → `200`, branding original capturado
   (`primaryColor:"#F0EAD6"`, `secondaryColor:"#222222"`, `logoUrl:null`).
3. `PATCH /api/tenants/:id/branding` (`{primaryColor:"#123456",
   secondaryColor:"#abcdef", logoUrl:"https://example.com/logo.png"}`) →
   **`200`**, los 3 campos actualizados en la respuesta, el resto del
   `Tenant` (name/slug/timezone/businessHours/whatsappNumber) intacto.
4. Branding restaurado a los valores originales inmediatamente después
   (mismo endpoint) → `200` — el tenant real del entorno de desarrollo
   queda como estaba antes de la verificación.
5. `PATCH /api/tenants/<uuid-inexistente>/branding` (simula un tenant
   ajeno) → **`404 NOT_FOUND`** (`"Tenant '...' not found."`) — nunca
   `403`, coincide con el patrón exacto pedido.
6. Body con campo extra (`{primaryColor:"#123456", slug:"hacked-slug"}`)
   → **`400 VALIDATION_ERROR`** (`"Unrecognized key: \"slug\""`) —
   `.strict()` confirmado.
7. Body con hex inválido (`{primaryColor:"not-a-color"}`) → **`400
   VALIDATION_ERROR`** (mensaje `isValidHexColor` exacto).
8. Login `TENANT_STAFF` → `PATCH /api/tenants/:id/branding` → **`403
   FORBIDDEN`**, verificado tanto directo (`:4000`) como vía el rewrite
   same-origin (`:3000`).
9. Sin cookie de sesión en absoluto → **`401 UNAUTHORIZED`**
   (`"Authentication required."`).
10. **Regresión** — `PATCH /api/tenants/:id` (la ruta original, sin
    `/branding`) con `X-Platform-Key` correcto → sigue devolviendo
    **`200`**, comportamiento idéntico a antes de este cambio. La misma
    ruta sin `X-Platform-Key` → sigue devolviendo `401`
    (`"Invalid or missing platform API key."`) exactamente como antes. La
    misma ruta con una cookie de sesión de `Operator` válida pero SIN
    `X-Platform-Key` → también `401` (`platformAuth` no acepta sesiones de
    `Operator`, mecanismo completamente separado, confirmado que no se
    mezclaron por accidente).

Los 3 casos de regresión (10) fueron ejecutados explícitamente, no
asumidos, tal como pedía la verificación.

### 5. Calidad de código

11. `npm run lint:server` (`eslint src` en `apps/api`) → limpio (0
    errores, 0 warnings).
12. `npm run build:server` (`tsc -p apps/api/tsconfig.json`) → compila
    limpio, sin errores de tipos.
13. `git diff --stat -- prisma/schema.prisma` → vacío.

### 6. Gobernanza

- **Cambio de autorización real** (a diferencia de las fases de frontend
  anteriores): esta fase SÍ añade una nueva forma de autenticar/autorizar
  una mutación de `Tenant`. Por eso la verificación fue exhaustiva (10
  casos, incluida la regresión explícita de la ruta preexistente) en vez
  del smoke test habitual — tal como pidió el CEO.
- **Ningún endpoint público nuevo**: la nueva ruta exige `authenticate` +
  `authorize('TENANT_ADMIN')`, igual de protegida que el resto de rutas
  `Operator`-scoped de la app.
- **Sin migraciones**: los 3 campos (`logoUrl`/`primaryColor`/
  `secondaryColor`) ya existían en `prisma/schema.prisma#Tenant` desde
  Hito 2 — esta fase solo añade una vía de escritura nueva y más
  restringida sobre columnas ya existentes.
- **Diseño respetado al pie de la letra**: los 4 archivos, los nombres de
  función, la validación reutilizada, y el patrón 404-nunca-403 son
  exactamente los que el founder/CEO especificaron — ninguna desviación,
  ninguna pregunta pendiente.

### 7. Pendiente (al cierre de la sección de backend)

- Fase 6 frontend (`/settings`) — completada, ver sección siguiente.
- No se hizo `git commit` de ninguno de los cambios de esta fase.

---

## Fase 6 frontend — `/settings` (Ajustes de Negocio)

### 1. Resumen

Última pieza del Hito 7. Pantalla de auto-servicio de marca: un
`TENANT_ADMIN` edita `logoUrl`/`primaryColor`/`secondaryColor` de su
propio tenant contra `PATCH /api/tenants/:id/branding` (Fase 6 backend,
ya aceptada por el CEO), con una vista previa en vivo de los colores
aplicados a componentes reales (`Button`, una insignia) antes de guardar.

### 2. Decisión de diseño documentada (pedida explícitamente por el brief)

A diferencia de `/team` (Fase 5, donde `TENANT_STAFF` no tiene NINGÚN
acceso a `/api/operators`, ni de lectura, y la pantalla se oculta del todo
para ese rol), aquí `GET /api/tenants/:id` SÍ es legible por ambos roles
(`authenticate` sin `authorize` adicional — verificado en
`apps/api/src/routes/tenant.routes.ts`); solo `PATCH
/api/tenants/:id/branding` exige `TENANT_ADMIN`. Decisión tomada: la
pantalla se muestra COMPLETA para `TENANT_STAFF` — carga y ve los valores
reales de marca del tenant (incluida la vista previa, etiquetada "(valores
actuales)") — pero con cada campo `disabled` y sin botón "Guardar
cambios" (reemplazado por una nota explicando por qué). Es la misma
filosofía "lectura compartida, mutación con gate" que `/resources`/
`/services` ya establecieron en Tanda 1, aplicada aquí por primera vez
desde `/team` porque es la primera pantalla de Tanda 2/3 donde de verdad
aplica (a diferencia de `/clients`/`/bookings`, donde ambos roles pueden
mutar por igual, y de `/team`, donde ninguno de los dos puede ni leer
salvo admin). El ítem "Ajustes" del sidebar, en consecuencia, es visible
para ambos roles (`adminOnly: false`), a diferencia de "Equipo".

### 3. Verificación de contratos antes de codificar

- `apps/api/src/routes/tenant.routes.ts` — releído para confirmar el
  hallazgo de la sección 2 (`GET /api/tenants/:id`: solo `authenticate`;
  `PATCH .../branding`: `authenticate` + `authorize('TENANT_ADMIN')`).
- `apps/web/lib/api-server.ts#getTenantBranding`/`TenantBrandingInfo` —
  confirmado que es un helper SOLO de servidor (`next/headers#cookies()`),
  no invocable desde este Client Component — de ahí el fetch propio contra
  `lib/api-client.ts#apiGet` (mismo patrón que toda pantalla de negocio
  desde Tanda 1), documentado explícitamente en el doc-comment del archivo
  para que quede claro que no es una duplicación real sino dos capas
  distintas (SSR del layout para el theming de toda la sesión, vs. el
  fetch de este formulario).
- `apps/web/lib/contrast.ts#getAccessibleBrandColors` — reutilizada tal
  cual (misma función que `app/(dashboard)/layout.tsx` ya usa) para que la
  vista previa sea honesta sobre el ajuste WCAG real, no solo el color
  crudo introducido.
- `apps/web/app/globals.css` — confirmado que `secondaryColor` no
  alimenta ninguna variable CSS consumida hoy en la app (solo
  `primaryColor` → `--brand-primary`, vía `layout.tsx`) — grep verificado
  antes de decidir que el campo `secondaryColor` no tiene vista previa en
  vivo propia (solo se persiste), con una nota honesta en la propia
  pantalla ("Aún no se usa en ningún elemento visual de la app").

### 4. Archivos nuevos/modificados

- `apps/web/types/tenant.ts` — `TenantBrandingDto` (hand-picked, sin
  importar `@prisma/client`, mismo patrón que el resto de `types/*.ts`).
- `apps/web/app/(dashboard)/settings/page.tsx` — formulario
  (`useZodForm`, esquema local que espeja `updateTenantBrandingSchema`),
  precarga desde `GET /api/tenants/:id`, `PATCH
  /api/tenants/:id/branding` al guardar, vista previa en vivo
  (`getAccessibleBrandColors` + variables CSS `--brand-primary`/
  `--brand-on-primary`/`--primary`/`--primary-foreground` escopadas
  localmente al contenedor de la vista previa — nunca al resto de la
  página, hasta el submit real), modo solo-lectura completo para
  `TENANT_STAFF`.
- `apps/web/components/dashboard/sidebar.tsx` (modificado) — añade
  `{ href: "/settings", label: "Ajustes", adminOnly: false }`.

**Sin cambios:** `apps/api/**`, `prisma/schema.prisma` (esta fase es
frontend puro, sobre el backend ya aceptado).

### 5. Evidencia de pruebas (Playwright/Chromium headless real, contra
`apps/web`/`apps/api` reales, tenant `hito6-real-docker`)

Proyecto desechable (`/tmp/qa-project-tanda2/qa6-settings.js`), capturas
en `/tmp/qa-screens-tanda3/`:

| # | Escenario | Resultado |
|---|---|---|
| 1 | Sidebar muestra "Ajustes" para `TENANT_ADMIN` | PASS |
| 2 | `/settings` como admin: formulario editable + botón "Guardar cambios" | PASS |
| 3 | Vista previa en vivo: cambiar el color primario actualiza al instante el `Button`/insignia de ejemplo (`computedBg` del botón de vista previa confirmado con el nuevo color, `rgb(34, 85, 238)` para `#2255ee`) — sin afectar el resto de la página (el propio botón "Guardar cambios" mantiene el color de marca real hasta el submit, confirmado visualmente) | PASS |
| 4 | Guardar → confirmación "Cambios guardados." visible | PASS |
| 5 | **Recargar la página** tras guardar → el campo de color primario persiste el nuevo valor (`#2255ee`), y un `Button` real de la página (`data-slot="button"][data-variant="default"]`) tiene ahora `background-color: rgb(34, 85, 238)` — confirma que el theming real end-to-end (SSR del layout + `getAccessibleBrandColors`) recoge el cambio guardado, no solo el estado local del formulario | PASS |
| 6 | Tenant de desarrollo restaurado a sus valores originales (`#F0EAD6`/`#222222`/`logoUrl:null`) al terminar — verificado también por `curl` independiente después de la sesión de Playwright | PASS |
| 7 | Sidebar TAMBIÉN muestra "Ajustes" para `TENANT_STAFF` (a diferencia de "Equipo") | PASS |
| 8 | `/settings` como `TENANT_STAFF`: campos deshabilitados, sin botón "Guardar cambios", nota explicativa visible | PASS |
| 9 | Cero errores de consola en todo el flujo | PASS |

**9/9 PASS.** Capturas relevantes: `settings-01-admin-loaded.png`,
`settings-02-preview-updated.png` (vista previa en azul mientras el resto
de la UI —sidebar activo, botón "Guardar"— sigue en el color de marca real
sin cambiar, evidencia visual de que el preview es local y no persiste
nada), `settings-03-saved.png`, `settings-04-after-reload.png`,
`settings-05-staff-readonly.png` (confirma el modo solo-lectura completo,
incluida la nota de ajuste WCAG activa sobre el color pálido original del
tenant — prueba honesta de que el cálculo de contraste corre de verdad,
no solo se muestra un texto estático).

Nota de proceso: el primer guion de prueba falló por una ambigüedad de mi
propio selector (`getByLabel("Color primario")` resolvía tanto el input
`type="color"` —con `aria-label="Selector de color primario"`— como el
input de texto asociado a la misma etiqueta visible, por matching de texto
no-exacto de Playwright) — corregido apuntando el selector al `id`
específico del input de texto; no era un defecto de la pantalla, ambos
inputs coexisten intencionalmente (selector de color nativo + entrada de
hex manual, ambos escritos al mismo campo del formulario vía
`setValue`/`register`).

### 6. Calidad de código

10. `npm run lint --workspace=apps/web` → limpio (0 errores, 0
    warnings). Nota: se encontró y corrigió un `eslint-disable-next-line`
    mal posicionado (el comentario explicativo de dos líneas separaba la
    directiva de la línea que debía cubrir — la regla de ESLint solo
    exime la línea INMEDIATAMENTE siguiente a la propia directiva) — se
    consolidó en un comentario de una sola línea justo antes de la
    directiva.
11. `npm run build --workspace=apps/web` → compila y tipa limpio. Rutas
    generadas: `/`, `/clients`, `/login`, `/resources`, `/services`,
    `/settings`, `/team`.
12. `git diff --stat -- apps/api prisma/schema.prisma` → vacío (fase
    frontend pura).
13. Cero `any` nuevo (grep verificado).

### 7. Gobernanza

- **`apps/api` sin tocar en esta fase** (ya se tocó y aceptó en la
  sección de Fase 6 backend, arriba — nada nuevo aquí).
- **Sin dependencias nuevas.**
- **Sin cambios de autenticación/autorización reales**: `useCan` aquí es
  puramente UX (decide si deshabilitar el formulario), la única
  enforcement real es `apps/api`'s `authorize('TENANT_ADMIN')` en
  `PATCH .../branding`, ya verificada exhaustivamente en la sección de
  Fase 6 backend.
- **Datos del tenant de desarrollo intactos**: el color usado para probar
  el guardado (`#2255ee`) se restauró a los valores originales del tenant
  al terminar la sesión de pruebas, verificado independientemente por
  `curl` después de cerrar Playwright.

## Corrección final post-revisión visual del founder (cierre 100% del Hito 7)

El founder revisó visualmente `/team` y `/settings` (las pantallas de esta
Tanda 3) contra los servidores de desarrollo reales y aprobó todo salvo
dos correcciones puntuales, ambas de UI pura, sin dependencias nuevas y
sin tocar `apps/api`/`prisma/schema.prisma`.

### 1. Fix overflow en TimeGrid (vistas Semana/Día del Calendario)

El fix de truncado de la Fase 4 (`min-w-0`/`truncate`/`leading-tight` en
`.crc-event-title`/`.crc-event-subtitle`, ver comentario en
`booking-calendar-view.tsx`) solo cubría la vista Mes. En Semana/Día
(`react-big-calendar`'s TimeGrid, clases `.rbc-time-view`/`.rbc-day-slot`),
una reserva corta (15-30 min) seguía pintando texto fuera de la caja de
fondo coloreada del evento.

**Diagnóstico real** (verificado leyendo directamente
`node_modules/react-big-calendar/lib/css/react-big-calendar.css`, no de
memoria): `.rbc-day-slot .rbc-event` YA trae `overflow:hidden` y
`max-height:100%`/`min-height:20px` de fábrica, y `.rbc-event-content` es
un **ítem flex** de ese contenedor (`display:flex; flex-direction:column`)
con `height:100%`. El problema es que los ítems flex, por defecto, tienen
un tamaño mínimo automático (`min-height:auto`) basado en su contenido —
NO en `0` — salvo que su propio `overflow` sea distinto de `visible`.
Como `.crc-event` (nuestro contenido custom, también
`display:flex;flex-direction:column`) no tenía altura explícita propia,
crecía para caber sus dos líneas de texto sin importar cuán bajo fuera el
bloque de la reserva, arrastrando a `.rbc-event-content` más allá del
borde de la caja de altura fija — pintando el sobrante en vez de
recortarlo. Es la misma familia de bug que el `min-w-0` ya documentado en
`booking-calendar-view.tsx`, pero en el eje vertical.

**Fix aplicado** (`booking-calendar-view.css`, exclusivamente escopado
bajo `.rbc-time-view` para no tocar Mes ya aceptado):

```css
.core-reservas-calendar .rbc-time-view .rbc-event {
  overflow: hidden;
}
.core-reservas-calendar .rbc-time-view .rbc-event-content {
  min-height: 0;
  overflow: hidden;
}
.core-reservas-calendar .rbc-time-view .crc-event {
  height: 100%;
  min-height: 0;
}
```

`min-height:0` neutraliza el tamaño mínimo automático del ítem flex
(análogo vertical de `min-w-0`), y `height:100%` en `.crc-event` obliga a
que la caja del contenido custom respete el espacio real disponible, para
que las clases `truncate` ya existentes tengan una altura real contra la
que recortar. Cero cambios en `booking-calendar-view.tsx` (el fix fue
puramente CSS) y cero cambios en Mes/Agenda.

### 2. Render del logo del tenant en el Sidebar

`app/(dashboard)/layout.tsx` ya resolvía `tenant` vía `getTenantBranding()`
(`lib/api-server.ts#TenantBrandingInfo`, incluye `logoUrl: string | null`)
pero nunca se lo pasaba a `DashboardSidebar` — solo `tenant?.name`.

**Fix aplicado:**
- `layout.tsx`: ahora pasa también `logoUrl={tenant?.logoUrl ?? null}`.
- `sidebar.tsx`: `DashboardSidebar` acepta el nuevo prop opcional
  `logoUrl?: string | null`. En la cabecera del menú (mismo contenedor
  donde antes solo iba `tenantName`), si `logoUrl` está configurado
  renderiza `<img src={logoUrl} alt={tenantName} className="h-8 w-auto
  object-contain" />` (nativo, no `next/image` — evita tener que tocar
  `next.config.ts#images.remotePatterns`, fuera de alcance de esta
  corrección: la URL es dato arbitrario por-tenant que el operador
  configura en `/settings`). Si `logoUrl` es `null`/vacío, sigue
  mostrando el nombre de texto de siempre — sin regresión. El
  comportamiento colapsado/expandido del sidebar es idéntico al que ya
  tenía el texto (oculto cuando `collapsed === true`).

### 3. Verificación (Playwright/Chromium headless real, contra `apps/web`
`localhost:3000`/`apps/api` `localhost:4000` reales, Postgres real en
Docker, tenant `hito6-real-docker`, operator `admin@hito6-real.test`)

Script desechable `qa-tanda3-polish.mjs` (no comiteado), capturas en
`qa-screens/` (directorio de trabajo temporal de la sesión):

| # | Escenario | Resultado |
|---|---|---|
| a | Vista Día (reserva de 15 min, jue 17 sept 20:00–20:15, y reservas de 30 min a las 12:00/16:00): texto del evento no se pinta fuera de la caja coloreada (medido en DOM: `maxTextBottom - eventBottom <= 0`) | PASS |
| b | Vista Semana (reserva de 30 min, dom 20 sept 12:00–12:30): mismo chequeo | PASS |
| c | Vista Mes: sin regresión visual — chips de evento truncados a una línea, `+N más` intacto | PASS |
| — | HoverCard (cliente/servicio/hora/estado) sigue abriendo al hacer hover sobre un evento en Día | PASS |
| d | Sidebar expandido muestra el `<img>` del logo del tenant en vez del nombre (el tenant `hito6-real-docker` ya tenía `logoUrl` configurado como dato real de una sesión anterior del founder: `https://i.pinimg.com/.../9499c5f5d00acd847d019fca234ff832.jpg`) | PASS |
| — | Sidebar colapsado con logo: no rompe el layout (ancho 64px, header sin overflow) | PASS |
| e | `logoUrl` vaciado vía `/settings` → Sidebar cae a texto del tenant (`Hito6 Real Docker`), sin imagen rota, sin regresión | PASS |
| f | `logoUrl` restaurado vía `/settings` a su valor original → Sidebar vuelve a mostrar el logo; verificado además por `curl` independiente tras cerrar Playwright que `logoUrl`/`primaryColor` (`#3c0ee1`)/`secondaryColor` (`#ab1fad`) del tenant quedaron exactamente como al empezar | PASS |
| g | Cero errores de consola en toda la sesión | PASS |

**9/9 PASS.**

Nota de proceso: a diferencia de tandas anteriores donde `logoUrl` del
tenant de desarrollo era `null`, esta vez el tenant `hito6-real-docker` ya
tenía un `logoUrl` real configurado (dejado así por el founder durante su
propia revisión visual manual) — se usó ese valor real como estado
"original" a restaurar en vez de asumir `null`, confirmado antes de tocar
nada con un `GET /api/tenants/:id` inicial.

### 4. Calidad de código

- `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
- `npm run build --workspace=apps/web` → compila y tipa limpio, mismas 8
  rutas de siempre.
- `git diff --stat` acotado exclusivamente a
  `booking-calendar-view.css`, `layout.tsx` y `sidebar.tsx` (más este
  documento) — `booking-calendar-view.tsx` no requirió cambios, el fix
  fue puramente CSS.
- Cero dependencias nuevas, cero cambios en `apps/api`/`prisma/schema.prisma`.

## Segunda ronda de corrección post-revisión visual del founder (`hito7-tanda3-polish-round2`)

El founder revisó visualmente el commit de cierre de la corrección anterior
(`7f6f553`, fix de overflow del TimeGrid + logo del tenant en el Sidebar) y
pidió dos ajustes puntuales adicionales antes de dar el Hito 7 por cerrado
al 100%. Ambos son UI pura, sin dependencias nuevas y sin tocar
`apps/api`/`prisma/schema.prisma`.

### 1. Evento de calendario en Día/Semana — solo nombre del cliente

El evento renderer de `booking-calendar-view.tsx` pintaba siempre 2 líneas
(`crc-event-title` + `crc-event-subtitle`) en las 3 vistas. El founder pidió
que Día/Semana muestren ÚNICAMENTE el nombre del cliente — el
`crc-event-subtitle` no debe existir en el DOM en absoluto en esas dos
vistas (no basta con ocultarlo por CSS), mientras que Mes conserva las 2
líneas intactas (ya aceptado, sin overflow ahí).

**Fix aplicado** (`booking-calendar-view.tsx`, dentro de
`components.event`): el componente ya trackeaba `const [view, setView] =
useState<CalendarView>("week")` desde la Fase 4 — se usó directamente esa
variable para condicionar el `crc-event-subtitle` a un render JSX
condicional (`{view === "month" && (...)}`), no a una clase CSS de
ocultamiento. Cuando `view` es `"day"` o `"week"`, la expresión es `false`
y React ni siquiera crea el nodo del DOM; cuando es `"month"`, se comporta
exactamente igual que antes. El `crc-event-title` (nombre del cliente) se
renderiza siempre, sin cambios, en las 3 vistas. El `HoverCard` (que ya
mostraba cliente/servicio/recurso/horario/estado) no se tocó — sigue siendo
la vía completa para ver el detalle en Día/Semana.

El fix CSS de overflow de la ronda anterior (bloque bajo `.rbc-time-view`
en `booking-calendar-view.css`, `overflow:hidden`/`min-height:0`) se dejó
tal cual — sigue siendo necesario para reservas cortísimas o nombres de
cliente largos, y esta corrección es ortogonal a él (una es sobre qué se
renderiza, la otra sobre cómo se recorta lo que se renderiza).

### 2. Contenedor estabilizador del logo en el Sidebar

El `<img>` de la ronda anterior (`className="h-8 w-auto object-contain"`,
sin contenedor) se veía pequeño y se rompía visualmente contra logos con
fondo transparente u oscuro — el logo "flotaba" directamente sobre el
fondo del sidebar sin ningún marco que lo aislara.

**Fix aplicado** (`sidebar.tsx`): el `<img>` (rama `logoUrl` truthy) ahora
va envuelto en un `<div className="flex size-10 shrink-0 items-center
justify-center rounded-md bg-white p-1 dark:bg-white">`, con el `<img
className="h-full w-full object-contain" />` dentro. `size-10` (40×40px)
encaja con margen dentro de la cabecera `h-14` (56px) existente. `bg-white`
+ `dark:bg-white` explícito da un fondo neutro constante que aísla
cualquier logo de fondo transparente/oscuro del propio fondo (a menudo
coloreado por marca) del sidebar — el `dark:bg-white` es puramente
defensivo, ya que la app no tiene hoy ningún toggle de tema activo, pero
deja el componente correcto el día que se active uno. `shrink-0` evita que
el flex del header lo comprima. La rama de fallback a texto (`tenantName`,
cuando `logoUrl` es `null`/vacío) es exactamente la misma de antes, **sin**
este contenedor — el estilo nuevo es condicional a tener logo, no
universal. El comportamiento colapsado/expandido no cambió: sigue oculto
por completo (contenedor incluido) cuando `collapsed === true`.

### 3. Verificación (Playwright/Chromium headless real, contra `apps/web`
`localhost:3000`/`apps/api` `localhost:4000` ya arriba de una sesión previa
del founder — confirmado con `curl` antes de tocar nada, sin levantar
servidores nuevos para evitar conflicto de puerto), Postgres real en
Docker, tenant `hito6-real-docker`, operator `admin@hito6-real.test`

Nota de proceso: la contraseña de prueba conocida de rondas anteriores ya
no autenticaba (probablemente cambiada en alguna sesión manual del
founder) — se restableció con la herramienta ya documentada y aprobada
para esto (`npm run seed:operator --workspace=apps/api`, ver
`apps/api/CLAUDE.md`, es idempotente y sirve explícitamente como "reset de
contraseña en dev"), usando el mismo valor de siempre. No se tocó lógica de
autenticación ni middlewares, no se imprimió la contraseña en ningún log
(se pasó vía un archivo de entorno temporal en el scratchpad de la sesión,
borrado inmediatamente después de usarse).

Script desechable `qa7-polish-round2.js` (reutiliza el proyecto Playwright
descartable ya existente de tandas anteriores, `/tmp/qa-project-tanda2/`,
no comiteado), capturas en `/tmp/qa-screens-round2/` (no versionadas):

| # | Escenario | Resultado |
|---|---|---|
| 1 | Calendario abre en vista Semana por defecto | PASS |
| 2 | Semana: `crc-event-subtitle` ausente del DOM en los 5 eventos visibles, `crc-event-title` presente en todos | PASS |
| 3 | Semana: sin overflow vertical de texto fuera de la caja del evento (incluye reservas de 30 min) | PASS |
| 4 | Semana: `HoverCard` sigue mostrando insignia de estado + rango horario completo al hacer hover | PASS |
| 5 | Día (navegado a "Hoy", incluye una reserva de 15 min): `crc-event-subtitle` ausente del DOM en los 4 eventos, solo nombre del cliente | PASS |
| 6 | Día: sin overflow vertical de texto, ni siquiera en la reserva de 15 min | PASS |
| 7 | Día: `HoverCard` sigue mostrando insignia de estado + rango horario completo | PASS |
| 8 | Mes: SIN CAMBIOS — título y subtítulo siguen renderizando en los 3 eventos visibles | PASS |
| 9 | Logo con fondo transparente (PNG de demostración de transparencia) — se renderiza dentro del contenedor blanco/redondeado de 40×40px, llenándolo | PASS |
| 10 | Logo con icono oscuro sobre fondo transparente (SVG) — mismo contenedor estable aplicado | PASS |
| 11 | Logo real original del tenant (foto, fondo complejo) reaplicado — mismo encuadre, sin regresión entre distintos formatos de imagen | PASS |
| 12 | Sidebar colapsado CON logo configurado — cabecera oculta por completo (0 `<img>`, ancho 64px), comportamiento idéntico al de antes | PASS |
| 13 | `logoUrl` vacío — Sidebar cae al texto plano del tenant, sin el contenedor nuevo (0 `<img>`, texto visible) | PASS |
| 14 | `logoUrl` restaurado a su valor original vía `/settings` | PASS |
| 15 | Cero errores de consola en toda la sesión | PASS |

**15/15 PASS.**

Verificación independiente de restauración: `GET
/api/tenants/caa74aef-896b-496e-bdd1-dae3886decb7` capturado ANTES de
empezar (`logoUrl`/`primaryColor`/`secondaryColor` =
`https://i.pinimg.com/736x/94/99/c5/9499c5f5d00acd847d019fca234ff832.jpg`
/ `#3c0ee1` / `#ab1fad`) y por `curl` independiente DESPUÉS de cerrar
Playwright — los 3 campos idénticos byte a byte, solo `updatedAt` difiere.
Los colores nunca se tocaron desde el script (solo el campo `logoUrl` se
editó en cada paso; `primaryColor`/`secondaryColor` viajaron sin cambios en
cada submit del formulario, ya precargados con sus valores reales).

Nota técnica encontrada durante la verificación: `logoUrl` lo resuelve
`app/(dashboard)/layout.tsx` (Server Component) en cada request y se lo
pasa a `DashboardSidebar` como prop — un `PATCH` vía `/settings` (fetch
client-side) no empuja el valor nuevo al sidebar ya renderizado hasta un
reload real de la página (mismo patrón ya documentado en la Fase 6
frontend para el theming de colores, sección "Evidencia de pruebas",
caso 5). El script de verificación recarga después de cada guardado por
esta razón — no es un defecto del fix, es coherente con cómo ya funciona
el resto del theming server-side de la app.

### 4. Calidad de código

- `npm run lint --workspace=apps/web` → limpio (0 errores, 0 warnings).
- `npm run build --workspace=apps/web` → compila y tipa limpio, mismas
  rutas de siempre (`/`, `/clients`, `/login`, `/resources`, `/services`,
  `/settings`, `/team`).
- `git diff --stat` acotado exclusivamente a `booking-calendar-view.tsx`,
  `sidebar.tsx` y este documento — `booking-calendar-view.css` no requirió
  cambios en esta ronda (el fix de overflow de la ronda anterior sigue
  vigente tal cual).
- Cero dependencias nuevas, cero cambios en `apps/api`/`prisma/schema.prisma`.
- Ninguna contraseña, JWT ni `passwordHash` se imprimió en ningún log
  durante la sesión.

## Cierre del Hito 7

Con esta segunda ronda de corrección, las 7 fases del Hito 7 (Fase 0:
infraestructura común; Fase 1: Resources; Fase 2: Services; Fase 3:
Clientes; Fase 4: Dashboard híbrido de Reservas; Fase 5: Equipo; Fase 6:
Ajustes de Negocio, backend + frontend) están completas, **la corrección
post-revisión visual del founder de la primera ronda (overflow del
TimeGrid + logo básico) y esta segunda ronda (solo-nombre en Día/Semana +
contenedor estabilizador del logo) están ambas aplicadas y verificadas**.
`apps/api` solo se tocó en la Fase 6 backend (los 4 archivos de
`tenant.*`, ya aceptados por el CEO) — el resto del hito, incluidas ambas
rondas de corrección, fue estrictamente `apps/web`. Ningún `git commit` se
hizo durante esta tanda ni durante ninguna de las dos rondas de
corrección; queda a la espera de la decisión de commit del CEO.
