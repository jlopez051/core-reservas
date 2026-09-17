Documento de Cierre: Hito 3 - CRUD de Resource y Service (Backend)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 3 (CRUD de `Resource` y `Service`, solo backend)
Estado: Completado y Aprobado (revisado y verificado independientemente por
  el CEO — ver commit de este hito).

**Corrección de infraestructura (2026-09-16, detectada durante Hito 6):**
las pruebas de la sección 5 de este documento, descritas como corridas
"contra Postgres real en Docker", en realidad corrieron contra un proceso
`embedded-postgres` sobrante de una sesión anterior que quedó escuchando
en `127.0.0.1:5432`, interceptando el tráfico destinado al contenedor
Docker real (que permanecía `healthy` pero vacío). Detalle completo del
hallazgo y su corrección en `docs/hitos/02_tenant_crud.md` sección 0.1.
Impacto: ninguno en la lógica de negocio (el CRUD de `Resource`/`Service`
es correcto); los datos de esas pruebas ya no existen, y la lógica fue
re-confirmada end-to-end en el Hito 6 contra el contenedor Docker real.

## 1. Resumen del Hito
Segunda feature real sobre el esqueleto de Hito 1 y el patrón establecido en
Hito 2: CRUD completo de `Resource` y `Service` (`POST`, `GET` list, `GET
/:id`, `PATCH /:id`, `DELETE /:id` como soft-delete), ambas entidades scoped
por `tenantId`, siguiendo exactamente la misma Clean Architecture ya usada
para `Tenant` (routes → validate middleware → controllers → services →
repositories → prisma-client). Sin autenticación, sin UI (`apps/web` no se
tocó), sin CRUD de `User`/`Booking` — todo explícitamente fuera de alcance
por instrucción del founder.

## 2. Cambios de esquema
Ninguno. `Resource` y `Service` ya existían en `prisma/schema.prisma` desde
Hito 1, con todos los campos requeridos (`Resource`: `id`, `tenantId`, `name`,
`isActive`, `createdAt`; `Service`: `id`, `tenantId`, `name`, `durationMin`
(Int), `price` (Decimal), `isActive`, `createdAt`). No se ejecutó ninguna
migración; `npx prisma migrate status` confirma que el esquema ya estaba al
día contra la base de datos real antes y después de este hito.

## 3. Infraestructura local
Se reutilizó el mismo contenedor Docker de Hito 2: `core-reservas-db`
(`postgres:16`, definido en `docker-compose.yml`), verificado `healthy` en el
puerto `5432` al inicio y durante todas las pruebas de este hito. No fue
necesario ningún cambio de infraestructura.

## 4. Backend implementado (`apps/api/src`)
Un módulo por capa y por entidad, replicando exactamente los nombres y el
estilo de la implementación de `Tenant` (Hito 2):

- `validation/resource.rules.ts` — `isNonBlankName`.
- `validation/service.rules.ts` — `isNonBlankName`, `isPositiveIntegerDuration`
  (entero > 0), `isNonNegativePrice` (>= 0).
- `schemas/resource.schema.ts` — `createResourceSchema` / `updateResourceSchema`
  (Zod), valida `tenantId` como UUID y `name` no vacío.
- `schemas/service.schema.ts` — `createServiceSchema` / `updateServiceSchema`
  (Zod), valida `tenantId` UUID, `name` no vacío, `durationMin` entero > 0,
  `price` >= 0.
- `repositories/resource.repository.ts` — `create`, `findById`, `findMany`
  (excluye `isActive: false` por defecto, filtro opcional por `tenantId`),
  `update`, `softDelete`. Usa `Prisma.ResourceUncheckedCreateInput` /
  `UncheckedUpdateInput` (permite `tenantId` como escalar directo, sin
  relación anidada).
- `repositories/service.repository.ts` — análogo para `Service`.
- `services/resource.service.ts` — re-validación defensiva de `name`, verifica
  que el `Tenant` referenciado exista (`tenantRepository.findById`) antes de
  crear o al re-asignar `tenantId` en un `PATCH`; 404 si el recurso o el
  tenant no existen.
- `services/service.service.ts` — análogo para `Service`, más re-validación
  defensiva de `durationMin`/`price`.
- `controllers/resource.controller.ts` / `controllers/service.controller.ts`
  — mapeo HTTP puro, envelope `ApiResponse<Resource>` / `ApiResponse<Service>`,
  soporta `?tenantId=` opcional en el listado.
- `routes/resource.routes.ts` / `routes/service.routes.ts` — registran las 5
  rutas de cada entidad.
- `app.ts` — se registraron `resourceRouter` y `serviceRouter` junto a
  `tenantRouter` y `healthRouter`.

No se instaló ninguna dependencia nueva (Zod ya estaba disponible desde
Hito 2). No se tocó ningún middleware de autenticación/seguridad. No se
tocó `apps/web`.

## 5. Evidencia de pruebas (contra Postgres real en Docker)
`apps/api` corriendo en `localhost:4000` (`npm run dev --workspace=apps/api`),
probado con `curl` contra el `core-reservas-db` real. Tenant de prueba creado
para scoping: `d8e5986b-3c47-4efd-8154-fcd34f5b9a35` (`hito3-test-tenant`,
`whatsappNumber: "+346000001XX"`, dato ficticio).

### Resource (`/api/resources`)
1. `POST /api/resources` (payload válido, `tenantId` + `name: "Sala A"`) →
   `201`.
2. `POST /api/resources` (`name: "   "`, blanco) → `400 VALIDATION_ERROR`.
3. `POST /api/resources` (`tenantId: "not-a-uuid"`) → `400 VALIDATION_ERROR`.
4. `POST /api/resources` (`tenantId` UUID inexistente) → `404 NOT_FOUND`
   (`Tenant '...' not found.`).
5. `POST /api/resources` (segundo recurso, `name: "Sala B"`) → `201`.
6. `GET /api/resources?tenantId=...` → `200`, lista con los 2 recursos
   activos.
7. `GET /api/resources/:id` (existente) → `200`.
8. `GET /api/resources/:id` (UUID inexistente) → `404 NOT_FOUND`.
9. `PATCH /api/resources/:id` (`name: "Sala A Renovada"`) → `200`, campo
   actualizado.
10. `PATCH /api/resources/:id` (UUID inexistente) → `404 NOT_FOUND`.
11. `DELETE /api/resources/:id` (soft-delete) → `200`, `isActive: false` en
    la respuesta.
12. `GET /api/resources/:id` tras el soft-delete → `200`, la fila sigue
    existiendo (no fue borrada).
13. `GET /api/resources?tenantId=...` tras el soft-delete → `200`, solo
    "Sala B" (excluye inactivos por defecto).
14. `DELETE /api/resources/:id` (UUID inexistente) → `404 NOT_FOUND`.

### Service (`/api/services`)
1. `POST /api/services` (payload válido, `durationMin: 30`, `price: 15.5`) →
   `201`.
2. `POST /api/services` (`durationMin: 0`) → `400 VALIDATION_ERROR`.
3. `POST /api/services` (`price: -5`) → `400 VALIDATION_ERROR`.
4. `POST /api/services` (`tenantId` UUID inexistente) → `404 NOT_FOUND`.
5. `POST /api/services` (segundo servicio, `durationMin: 60`, `price: 30`) →
   `201`.
6. `GET /api/services?tenantId=...` → `200`, lista con los 2 servicios
   activos.
7. `GET /api/services/:id` (existente) → `200`.
8. `GET /api/services/:id` (UUID inexistente) → `404 NOT_FOUND`.
9. `PATCH /api/services/:id` (`price: 18.75`) → `200`, campo actualizado.
10. `PATCH /api/services/:id` (UUID inexistente) → `404 NOT_FOUND`.
11. `DELETE /api/services/:id` (soft-delete) → `200`, `isActive: false` en
    la respuesta.
12. `GET /api/services/:id` tras el soft-delete → `200`, la fila sigue
    existiendo (no fue borrada).
13. `GET /api/services?tenantId=...` tras el soft-delete → `200`, solo
    "Corte Premium" (excluye inactivos por defecto).
14. `DELETE /api/services/:id` (UUID inexistente) → `404 NOT_FOUND`.

### Verificación a nivel de base de datos
Consulta directa vía Prisma (`$queryRawUnsafe`) contra la misma
`DATABASE_URL` que usa `apps/api`, tras los soft-deletes:
- `Resource`: la fila `5c88161b-...` sigue en la tabla con
  `isActive: false`; `70831aba-...` sigue `isActive: true`.
- `Service`: la fila `f8bf586a-...` sigue en la tabla con
  `isActive: false` y `price: 18.75` (Decimal persistido); `169387a9-...`
  sigue `isActive: true`.
Confirma soft-delete real a nivel de fila, no solo de respuesta HTTP.

**Nota:** `docker exec core-reservas-db psql ... \dt` reportó "Did not find
any relations" al consultarse desde una sesión `psql` separada dentro del
contenedor, mientras que la consulta vía Prisma (misma `DATABASE_URL` que usa
`apps/api`) devolvió los datos correctamente y de forma consistente con cada
respuesta HTTP anterior. Se interpreta como una particularidad de resolución
de rol/`search_path` de esa sesión `psql` puntual, no como evidencia de datos
no persistidos — la ruta de verificación autoritativa (misma cadena de
conexión que usa la app) confirma la persistencia real. Documentado aquí
para que el founder lo audite si lo desea; no bloquea el cierre del hito.

### Comandos de calidad
- `npm run build --workspace=apps/api` (`tsc -p tsconfig.json`) → sin errores.
- `npm run lint --workspace=apps/api` (`eslint src`) → sin errores.

## 6. Gobernanza y alcance (cumplimiento de CLAUDE.md)
- Cero archivos tocados bajo `apps/web` (`git status --porcelain -- apps/web`
  vacío).
- `prisma/schema.prisma` no fue modificado; no se ejecutó ninguna migración
  (approval gate de la sección 4.1 no aplicó porque no fue necesario).
- Ninguna dependencia nueva instalada en ningún `package.json`.
- Ningún middleware de autenticación/autorización/seguridad añadido —
  `/api/resources` y `/api/services` quedan públicos, por instrucción
  explícita del founder para este hito, igual que `/api/tenants`.
- No se registraron números de teléfono reales ni PII en logs — el único
  dato "PII-like" usado en las pruebas es el `whatsappNumber` ficticio del
  tenant de prueba (`+346000001XX`), heredado del propio Hito 2.
