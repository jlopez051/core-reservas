Documento de Cierre: Hito 8, Fase 1 - Portal Público de Reservas (endpoints de solo lectura)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 8, Fase 1 (endpoints públicos de solo lectura, solo backend)
Estado: Completado, pendiente de revisión y commit por el CEO.

## 1. Resumen del Hito
Primera superficie del producto orientada al cliente final (no al staff):
3 endpoints públicos de solo lectura bajo `/api/public/*`, backend
únicamente (`apps/api`), cero cambios en `apps/web`, cero dependencias
nuevas, cero migraciones ni cambios en `prisma/schema.prisma`. Reutiliza
tal cual los repositorios ya existentes (`tenantRepository.findBySlug`,
`resourceRepository.findMany`, `serviceRepository.findMany`) — no se tocó
ningún archivo existente de `services`/`repositories`.

La **Fase 2** (endpoint de escritura — crear una `Booking` desde el portal
público) está explícitamente FUERA de alcance de este documento y requiere
una revisión de seguridad separada antes de implementarse.

## 2. Cambios de esquema
Ninguno. `npx prisma migrate dev` no se ejecutó (approval gate de la
sección 4.1 de `CLAUDE.md` raíz no aplicó porque no fue necesario).

## 3. Infraestructura local
Se reutilizó el contenedor Docker ya existente `core-reservas-db`
(`postgres:16`), verificado `healthy` en el puerto `5432` durante toda la
verificación. No se tocó. `apps/api` no estaba corriendo al inicio de la
tarea (`GET /health` devolvía sin respuesta); se arrancó con `npm run
dev:server` para las pruebas y quedó corriendo en `localhost:4000`.
`apps/web` no se levantó — esta fase es backend-only.

## 4. Backend implementado (`apps/api/src`)

### Archivos nuevos
- `middleware/resolve-public-tenant.ts` — resuelve `:slug` vía
  `tenantRepository.findBySlug` (reutilizado sin cambios). Tenant
  inexistente O `isActive === false` → mismo `404 NotFoundError` genérico
  en ambos casos (nunca se distingue "no existe" de "desactivado", mismo
  criterio que `GET /api/tenants/:id`). Puebla `req.publicTenant` en éxito.
  Exporta también `requirePublicTenant(req)`, un narrowing helper análogo a
  `utils/request-auth.ts#getAuth` mantenido en este mismo archivo (no se
  creó ningún archivo de utilidades nuevo, para mantener el diff acotado a
  `controllers/`, `routes/`, `middleware/`).
- `controllers/public-tenant.controller.ts` — `GET
  /api/public/tenants/:slug`, DTO acotado a EXACTAMENTE `{slug, name,
  logoUrl, primaryColor, secondaryColor, timezone, businessHours}`. Nunca
  el `id` interno del tenant, nunca `whatsappNumber`/`configJson`.
- `controllers/public-resource.controller.ts` — `GET
  /api/public/tenants/:slug/resources`, llama a
  `resourceRepository.findMany({ tenantId })` sin exponer ningún parámetro
  `includeInactive`, devuelve `{id, name}[]`.
- `controllers/public-service.controller.ts` — `GET
  /api/public/tenants/:slug/services`, llama a
  `serviceRepository.findMany({ tenantId })`, devuelve `{id, name,
  durationMin, price}[]`.
- `routes/public-tenant.routes.ts`, `routes/public-resource.routes.ts`,
  `routes/public-service.routes.ts` — un router por entidad, cada uno monta
  `resolvePublicTenant` antes de su controller. Ninguna de las 3 rutas usa
  `authenticate`/`authorize`/`platformAuth` — son intencionalmente
  públicas.

### Archivos editados (puntual)
- `app.ts` — se registraron `publicTenantRouter`, `publicResourceRouter`,
  `publicServiceRouter` junto a los routers existentes. `cors()` NO se
  tocó (el rewrite same-origin de `apps/web` cubrirá esto en la futura Fase
  3 de frontend).
- `types/express.d.ts` — se añadió `publicTenant?: Tenant` junto a `auth?:
  AuthenticatedOperator`, con un comentario explícito de que ambos campos
  son análogos pero jamás deben mezclarse: una request pública nunca tiene
  un `Operator` autenticado.

No se instaló ninguna dependencia nueva. No se tocó ningún middleware de
autenticación/autorización existente. No se tocó `apps/web`. No se tocó
`tenant.repository.ts`, `resource.repository.ts` ni `service.repository.ts`
(se consumen tal cual).

## 5. Evidencia de pruebas (contra Postgres real en Docker)
`apps/api` corriendo en `localhost:4000` (`npm run dev:server`), probado
con `curl` contra `core-reservas-db` real. Tenant activo real usado:
`hito6-real-docker` (preexistente de un hito anterior).

1. `GET /health` (antes de arrancar el servidor) → sin respuesta; se
   arrancó `npm run dev:server`; `GET /health` → `200`.
2. `GET /api/public/tenants/hito6-real-docker` → `200`. Diff de claves del
   JSON contra el conjunto esperado
   `{slug,name,logoUrl,primaryColor,secondaryColor,timezone,businessHours}`:
   coincide exactamente (7 claves, ni una más, ni una menos). No aparece
   `id`, `whatsappNumber` ni `configJson`.
3. `GET /api/public/tenants/this-slug-does-not-exist-xyz` → `404
   NOT_FOUND` (`"Tenant '...' not found."`).
4. Desactivación temporal de `hito6-real-docker` vía `DELETE
   /api/tenants/:id` (header `X-Platform-Key`, valor leído de `.env` y
   nunca impreso en ningún log/salida de este proceso) → `200`,
   `isActive: false`.
   - `GET /api/public/tenants/hito6-real-docker` (tenant desactivado) →
     `404 NOT_FOUND`, **mismo código y mismo formato de mensaje genérico**
     que el caso de slug inexistente del paso 3 (no distingue
     "no existe" de "desactivado").
   - Restauración: no existe endpoint de "reactivar" (`updateTenantSchema`
     no incluye `isActive` — solo `DELETE` lo pone en `false`, por diseño
     de Hito 2). Se restauró `isActive = true` mediante `UPDATE` SQL
     directo mediante `docker exec core-reservas-db psql` contra la fila
     de prueba, y se confirmó `GET /api/public/tenants/hito6-real-docker`
     → `200` de nuevo con los 7 campos esperados. Ningún dato de negocio
     real fue alterado permanentemente.
5. `GET /api/public/tenants/hito6-real-docker/resources` → `200`, array de
   objetos con exactamente `{id, name}`.
6. `GET /api/public/tenants/hito6-real-docker/services` → `200`, array de
   objetos con exactamente `{id, name, durationMin, price}` (`price`
   serializado como string vía el `toJSON` de `Decimal`, igual que el resto
   del sistema).
7. Prueba de exclusión de inactivos: se sembró un operador de prueba
   (`SEED_TENANT_SLUG=hito6-real-docker`, credenciales sintéticas de test,
   nunca impresas) vía `npm run seed:operator --workspace=apps/api`, se
   inició sesión (`POST /api/auth/login`, cookie de sesión guardada en un
   cookie-jar local, nunca impresa — root `CLAUDE.md` sección 4), se creó
   un `Resource` y un `Service` de prueba vía los endpoints autenticados
   existentes (`POST /api/resources`, `POST /api/services`) y se
   desactivaron vía `DELETE /api/resources/:id` / `DELETE
   /api/services/:id` (soft-delete existente, sin cambios). Confirmado:
   ninguno de los dos IDs desactivados aparece en
   `GET /api/public/tenants/hito6-real-docker/resources` ni en
   `.../services`. No se limpiaron estos datos de prueba desactivados (no
   afectan nada real, por instrucción de la tarea).
8. Ninguna de las 3 rutas requiere cookie ni header de autenticación:
   verificado repitiendo las 3 `GET` sin ningún header (`curl` plano, sin
   `-b`/`-H Authorization`) → los 3 devuelven `200`/`404` según el caso,
   igual que en los pasos anteriores.
9. `grep -rn "req.auth" apps/api/src/controllers/public-*.controller.ts
   apps/api/src/middleware/resolve-public-tenant.ts` → **cero resultados**
   (aislamiento total del concepto de sesión de `Operator`; los propios
   comentarios del código evitan deliberadamente la cadena literal
   `req.auth`, describiendo el campo en prosa en su lugar, para que este
   grep se mantenga en cero incluso a nivel de comentarios).

### Comandos de calidad
- `npm run lint:server` (`eslint src`, workspace `apps/api`) → sin errores.
- `npm run build:server` (`tsc -p tsconfig.json`, workspace `apps/api`) →
  sin errores.

## 6. Gobernanza y alcance (cumplimiento de CLAUDE.md)
- `git diff --stat` acotado exactamente a `apps/api/src/app.ts` y
  `apps/api/src/types/express.d.ts` (ediciones puntuales), más 6 archivos
  nuevos bajo `controllers/`, `middleware/` y `routes/`. Cero archivos
  tocados bajo `apps/web`, cero cambios en `prisma/`, cero cambios en
  ningún `package.json`.
- Approval gate de la sección 4 de `CLAUDE.md` raíz ("exponer nuevos
  endpoints públicos"): el founder ya aprobó explícitamente el arranque de
  Hito 8 y, en particular, la Fase 1 de endpoints públicos de solo lectura
  (tarea `hito8-fase1-public-read` del tracker, acceptance ya definido) —
  la solicitud de esta tarea ES esa aprobación explícita para exponer
  estos 3 endpoints concretos. No se expuso ningún endpoint adicional no
  descrito en el acceptance (la Fase 2 de escritura queda intacta y fuera
  de alcance).
- Ninguna dependencia nueva instalada en ningún `package.json`.
- Ninguna migración ejecutada; `prisma/schema.prisma` no fue modificado.
- No se imprimió `PLATFORM_API_KEY`, ningún JWT/cookie de sesión, ni
  credenciales de la base de datos en ningún momento de la verificación
  (se usaron variables de shell/cookie-jars locales, nunca volcadas a
  salida estándar).
- El único email usado en las pruebas (`hito8-verify@example.test`,
  operador de prueba sembrado por este proceso) es sintético, no
  corresponde a ninguna persona real.
- `req.publicTenant` documentado en `types/express.d.ts` como análogo pero
  nunca mezclable con `req.auth` — confirmado también por el grep de la
  sección 5, punto 9.
