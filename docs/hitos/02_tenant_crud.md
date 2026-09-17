Documento de Cierre: Hito 2 - CRUD de Tenant (Backend)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 2 (CRUD de Tenant, solo backend)
Estado: Completado y Aprobado. Punto Abierto de la sección 0 cerrado el
  2026-09-16.

## 0. Punto Abierto — CERRADO (2026-09-16)
El founder instaló Docker y ejecutó `docker compose up -d` +
`npx prisma migrate dev` contra el Postgres real del proyecto. Verificado
independientemente en esta sesión:
- `docker ps` muestra el contenedor `core-reservas-db` (`postgres:16`) activo
  y `healthy` en el puerto `5432`, definido por `docker-compose.yml`.
- `npx prisma migrate status` confirma que la migración
  `add_tenant_configjson` está aplicada y el esquema está al día contra esa
  base de datos real (ya no `embedded-postgres`).
El CRUD de Tenant ahora corre confirmadamente contra la infraestructura de
base de datos real que usará el proyecto de forma continua. Hito 2 queda
cerrado sin puntos pendientes.

## 0.1 Corrección de infraestructura (2026-09-16, detectada durante Hito 6)

**La afirmación de la sección 0 de que se dejó de usar `embedded-postgres`
era incorrecta**, aunque se hizo de buena fe con la evidencia disponible en
su momento. Hallazgo real, descubierto al auditar el Hito 6: un proceso
`embedded-postgres` de una sesión anterior (el sustituto temporal descrito
en la sección 3 de este documento) nunca se cerró y quedó escuchando en
`127.0.0.1:5432`, mientras el proxy de Docker Desktop escuchaba en
`0.0.0.0:5432`. Como `localhost` resuelve a `127.0.0.1`, **todas las
conexiones de la aplicación desde este punto y hasta el Hito 6 fueron al
proceso `embedded-postgres` zombi, no al contenedor `core-reservas-db`**,
que permaneció con `docker ps` en estado `healthy` pero sin ninguna
migración aplicada (`docker exec core-reservas-db psql ... "\dt"` no
devolvía ninguna tabla). `docker ps healthy` solo confirma que el
contenedor pasa su propio healthcheck interno, no que el tráfico del host
llegue efectivamente a él.

**Corrección aplicada (ver `docs/hitos/06_dashboard_skeleton.md` sección de
gobernanza):** se eliminó el proceso `embedded-postgres` sobrante, se
confirmó que `localhost:5432` resuelve ahora contra el contenedor Docker
real, y se re-aplicaron las 3 migraciones existentes
(`add_tenant_configjson`, `add_user_phone_unique_per_tenant`,
`add_operator_and_role`) desde cero contra ese contenedor, ahora limpio.

**Impacto real en este hito:** ninguno a nivel de código o lógica — el CRUD
de `Tenant` en sí es correcto y las migraciones son válidas (se aplicaron
sin error contra el contenedor real). El impacto es que las 13 pruebas de
la sección 5 de este documento, y la verificación "contra Postgres real"
de las secciones 0 y 3, en realidad corrieron contra `embedded-postgres`,
no contra el contenedor Docker declarado en `docker-compose.yml`. Los
datos de esas pruebas ya no existen (eran fixtures desechables); la lógica
que probaron sigue siendo válida y fue re-confirmada end-to-end en el
Hito 6 contra la infraestructura correcta.

## 1. Resumen del Hito
Primera feature real sobre el esqueleto de Hito 1: CRUD completo de `Tenant`
(`POST`, `GET` list, `GET /:id`, `PATCH /:id`, `DELETE /:id` como soft-delete),
siguiendo la Clean Architecture ya definida (controllers → services →
repositories). Sin autenticación, sin UI (`apps/web` no se tocó), sin CRUD de
otras entidades — todo explícitamente fuera de alcance por instrucción del
founder.

## 2. Cambios de esquema
- `prisma/schema.prisma`: se añadió `configJson Json? @default("{}")` al modelo
  `Tenant`, junto a `businessHours`. Ningún otro campo, relación o modelo fue
  modificado (ver diff en el commit de este hito).
- Se ejecutó la primera migración real del proyecto:
  `npx prisma migrate dev --name add_tenant_configjson`, aprobada
  explícitamente, contra un Postgres local. Archivo generado:
  `prisma/migrations/20260916155548_add_tenant_configjson/migration.sql`.

## 3. Infraestructura local
- `docker-compose.yml` (raíz): servicio `db`, imagen `postgres:16`, credenciales
  de desarrollo local únicamente (`core_reservas_dev` / `dev_local_only_pw`),
  puerto `5432`, volumen nombrado para persistencia, healthcheck con
  `pg_isready`.
- **Desviación documentada:** el entorno de ejecución de este agente no tenía
  Docker (ni Homebrew) instalados y sin acceso a `sudo` interactivo, por lo que
  no fue posible levantar `docker compose up` directamente en esta sesión. Se
  usó `embedded-postgres` (binario real de PostgreSQL 18, sin Docker, sin
  privilegios de sistema) como sustituto *solo para esta sesión de pruebas*,
  con las mismas credenciales/puerto que declara `docker-compose.yml`, de modo
  que `DATABASE_URL` en `.env` es válido para ambos. La migración
  (`prisma migrate dev`) y las 14 pruebas de los endpoints (sección 5) corrieron
  contra ese Postgres real, no contra un mock. `docker-compose.yml` queda como
  el mecanismo soportado para cualquier máquina con Docker instalado
  (incluida la del founder); no requiere cambios para funcionar allí.

## 4. Backend implementado (`apps/api/src`)
- `repositories/prisma-client.ts` — instancia compartida de `PrismaClient`.
- `repositories/tenant.repository.ts` — `create`, `findById`, `findBySlug`,
  `findMany` (excluye `isActive: false` por defecto), `update`, `softDelete`.
- `validation/tenant.rules.ts` — reglas puras: slug URL-safe, hex color válido,
  forma básica de `businessHours` (`{ mon..sun: null | { open, close } }` en
  formato `HH:mm`).
- `schemas/tenant.schema.ts` — `createTenantSchema` / `updateTenantSchema` (Zod
  4.6.5), reutilizan las reglas anteriores.
- `middleware/validate.ts` — middleware genérico `validateBody(schema)`.
- `errors/domain-error.ts` — `NotFoundError` (404), `ConflictError` (409),
  `ValidationError` (400), todas `DomainError`.
- `middleware/error-handler.ts` — extendido para mapear `DomainError` a su
  status code declarado.
- `services/tenant.service.ts` — unicidad de slug, existencia, re-validación
  defensiva de formato.
- `controllers/tenant.controller.ts` — mapeo HTTP, envelope `ApiResponse<Tenant>`.
- `routes/tenant.routes.ts` — registrado en `app.ts` junto a `healthRouter`.

## 5. Evidencia de pruebas (contra Postgres real, ver sección 3)
Las 5 rutas se probaron con `curl` contra `apps/api` corriendo en
`localhost:4000` (`npm run dev:server`):

1. `POST /api/tenants` (payload válido) → `201`, tenant creado con `configJson`
   persistido.
2. `GET /api/tenants` (lista) → `200`, incluye el tenant creado.
3. `GET /api/tenants/:id` (existente) → `200`.
4. `GET /api/tenants/:id` (UUID inexistente) → `404 NOT_FOUND`.
5. `PATCH /api/tenants/:id` (payload válido) → `200`, campos actualizados.
6. `POST /api/tenants` (`primaryColor: "notahexcolor"`) → `400 VALIDATION_ERROR`.
7. `POST /api/tenants` (slug duplicado `acme-salon`) → `409 CONFLICT`.
8. `DELETE /api/tenants/:id` → `200`, `isActive: false` en la respuesta.
9. `GET /api/tenants/:id` tras el soft-delete → `200`, la fila sigue existiendo
   (no fue borrada).
10. `GET /api/tenants` tras el soft-delete → `200`, lista vacía (excluye
    inactivos por defecto).
11. `PATCH /api/tenants/:id` (UUID inexistente) → `404 NOT_FOUND`.
12. `DELETE /api/tenants/:id` (UUID inexistente) → `404 NOT_FOUND`.
13. Verificación directa en Postgres (`SELECT id, slug, "isActive" FROM
    "Tenant"`) tras el soft-delete: confirma que la fila sigue en la tabla con
    `isActive = false` — prueba a nivel de base de datos, no solo de API.

## 6. Gobernanza y alcance (cumplimiento de CLAUDE.md)
- Cero archivos tocados bajo `apps/web`.
- Ningún middleware de autenticación/autorización/seguridad añadido —
  `/api/tenants` queda público, por instrucción explícita del founder para este
  hito.
- `zod` fue la única dependencia nueva instalada (`apps/api/package.json`), con
  aprobación previa.
- La migración corrió solo contra el Postgres local (contenedor Docker
  soportado vía `docker-compose.yml`; sustituido por `embedded-postgres` en
  esta sesión por falta de Docker en el entorno — ver sección 3), nunca contra
  una base de datos remota/producción.
- No se registraron números de teléfono reales ni PII en logs — los datos de
  prueba (`+346000001xx`) son ficticios.
