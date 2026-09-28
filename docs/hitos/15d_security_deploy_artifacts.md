# Hito 15d — Guardia de `PLATFORM_API_KEY` + artefactos locales de despliegue

**Estado:** completado y verificado TODO en local, contra el `core-reservas-db` de desarrollo (23 tenants
reales, contenedor gestionado fuera de esta tarea). **NUNCA desplegado a un proveedor cloud real, NUNCA con
un proxy de borde real, NUNCA con un dominio o certificado real.** Ver sección 6.

**Gate:** 4.3 de la constitución raíz (`CLAUDE.md`, sección 4) — aprobado por el founder, alcance
explícitamente limitado a: (a) una guardia de arranque nueva para `PLATFORM_API_KEY`, del mismo patrón que la
ya existente para `JWT_SECRET`, sin tocar `middleware/platform-auth.ts` ni ningún otro middleware de
seguridad/autenticación; (b) artefactos de despliegue de solo referencia (`Dockerfile`s, `Caddyfile`, script
de migración), nunca ejecutados contra infraestructura real.

Esta tarea retoma un intento anterior que se cortó a mitad por un límite de sesión de la API (no relacionado
con el trabajo en sí). Todo lo descrito en las secciones 2 y 3 (la guardia) ya estaba hecho al retomar; el
trabajo de esta sesión fue la sección 4 (artefactos de despliegue) y la verificación completa de ambas
partes.

---

## 1. Resumen de las dos partes

1. **Guardia de `PLATFORM_API_KEY`** (`apps/api/src/config/security-config.ts`,
   `assertProductionPlatformApiKey` / `assessPlatformApiKey`) — cierra el hueco documentado desde Hito 12 M2:
   con `NODE_ENV=production`, el proceso ahora rechaza arrancar si `PLATFORM_API_KEY` falta, es corta (<32
   caracteres), es un valor de ejemplo/placeholder conocido, o tiene poca variedad de caracteres — mismo
   patrón exacto que `assertProductionJwtSecret`, reutilizando sus mismas constantes en vez de duplicar la
   lista de valores débiles.
2. **Artefactos de despliegue locales de referencia** — `apps/web/Dockerfile` (nuevo), `deploy/Caddyfile`
   (nuevo), `apps/api/scripts/migrate-deploy.sh` (nuevo), y una corrección real encontrada al probar
   `apps/api/Dockerfile` (ya existente de un intento previo).

---

## 2. Guardia de `PLATFORM_API_KEY` — qué se tocó

`git diff --stat` (rama de trabajo vs. HEAD `427e395`):

```
apps/api/src/config/security-config.test.ts | 77 +++++++++++++++++++++++++++++
apps/api/src/config/security-config.ts      | 77 +++++++++++++++++++++++++++++
apps/api/src/server.ts                      | 30 ++++++++---
3 files changed, 176 insertions(+), 8 deletions(-)
```

- `security-config.ts`: `MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH`, `PlatformApiKeyRejection`,
  `PlatformApiKeyAssessment`, `assessPlatformApiKey`, `PLATFORM_API_KEY_REJECTION_MESSAGE`,
  `assertProductionPlatformApiKey` — todo nuevo, cero líneas de la guardia de JWT modificadas.
- `security-config.test.ts`: `describe("assessPlatformApiKey", ...)` y
  `describe("assertProductionPlatformApiKey", ...)` — mismo conjunto de casos que sus equivalentes de JWT
  (acepta fuerte, rechaza ausente/corto/ejemplo/baja entropía, nunca filtra el secreto, sincronizado con
  `.env.example`).
- `server.ts`: el `if` único que llamaba solo a `assertProductionJwtSecret` pasó a ser un bucle sobre
  `[assertProductionJwtSecret, assertProductionPlatformApiKey]`, mismo manejo de `SecurityConfigError` ->
  `console.error` + `process.exit(1)`, nunca el valor.

## 3. Verificación de la guardia

### 3.1 Tests unitarios

```
TZ=UTC npx tsx --tsconfig apps/web/tsconfig.json --test apps/api/src/config/security-config.test.ts
```

Resultado: **28/28 tests pasan** (7 suites: `parseTrustProxy`, `parseLoginRateLimitConfig`,
`parseMaxAdvanceDays`, `assessJwtSecret`, `assertProductionJwtSecret`, `assessPlatformApiKey`,
`assertProductionPlatformApiKey`).

```
ℹ tests 28
ℹ suites 7
ℹ pass 28
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

### 3.2 Typecheck, lint, build

```
npx tsc --noEmit -p apps/api/tsconfig.json   # exit 0, sin salida
npm run lint:server                          # exit 0
npm run build:server                         # exit 0
```

### 3.3 Prueba real de arranque (fuera de Docker, `tsx` directo)

Los tres casos siguientes se ejecutaron con `NODE_ENV=production`, `JWT_SECRET` fijo a un valor fuerte (para
aislar el comportamiento de la guardia de `PLATFORM_API_KEY`), y timeout duro (`perl -e 'alarm 10; exec
@ARGV'` para los dos casos que fallan solos; para el caso de éxito, el proceso se lanzó en background,
verificado con un `curl` a `/health`, y matado explícitamente — sin dejar ningún proceso huérfano, ver 3.4).

**Nota de método:** `tsx` carga automáticamente el `.env` del repo si una variable no viene ya fijada en el
entorno del proceso — así que para probar "ausente" de verdad hay que fijarla explícitamente a cadena vacía
(`PLATFORM_API_KEY=""`), no simplemente omitirla del comando, o el `.env` real del desarrollador (con un
valor fuerte de verdad) la rellena antes de que la guardia la vea. Detectado al primer intento (el proceso
arrancó sin fallar cuando se esperaba que fallara) y corregido para el resto de la prueba.

**Caso 1 — ausente:**

```
[api] FATAL: PLATFORM_API_KEY is not set. Refusing to start in production. Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
`EXIT_CODE: 1`

**Caso 2a — corta (`"short"`):**

```
[api] FATAL: PLATFORM_API_KEY is shorter than 32 characters. Refusing to start in production. Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
`EXIT_CODE: 1`

**Caso 2b — placeholder conocido (`"dev-local-placeholder-change-me"`, el mismo de `.env.example`):**

```
[api] FATAL: PLATFORM_API_KEY is a known example/placeholder value. Refusing to start in production. Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
`EXIT_CODE: 1`

En los tres casos: ningún mensaje contiene el valor de `PLATFORM_API_KEY` (verificado a ojo — son mensajes
fijos, nunca interpolan el secreto, igual que el test `never puts the key in the error message`).

**Caso 3 — valor fuerte** (generado con el comando exacto que el propio mensaje de error recomienda:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`, 96 caracteres hex):

```
[api] listening on port 4599
[api] trust proxy hops: 0 (X-Forwarded-For ignored)
[api] WARNING: TRUST_PROXY is not set in production. Behind a reverse proxy or the apps/web rewrite every client shares one rate-limit key (public booking and login). See apps/api/CLAUDE.md.
```

`curl http://localhost:4599/health` -> `200`, `{"success":true,"data":{"status":"ok",...}}`. Ningún
`SecurityConfigError`, ninguna referencia a `PLATFORM_API_KEY` en el log — arranca limpio.

### 3.4 Sin procesos huérfanos

Tras el caso 3, el proceso se mató explícitamente (`pkill -f "tsx apps/api/src/server.ts"`) y se confirmó:

```
lsof -i :4599            -> "nothing listening on 4599"
ps aux | grep "tsx apps/api/src/server.ts" | grep -v grep   -> "no orphan process"
```

---

## 4. Artefactos de despliegue — qué se creó/corrigió

Todos son **artefactos de solo referencia**: construidos y probados en el equipo del desarrollador, nunca
subidos a un registro, nunca ejecutados contra un proveedor cloud real.

### 4.1 `apps/api/Dockerfile` (ya existía de un intento previo — revisado con sentido crítico, no reescrito)

Al leerlo se confirmó que el build context asumido (raíz del repo) era correcto y el patrón multi-stage
razonable. **Al construirlo y ejecutarlo de verdad** (no solo leerlo) apareció un bug real:

```
Error: Cannot find module '@core-reservas/types'
Require stack:
- /repo/apps/api/dist/utils/cookies.js
...
```

Causa confirmada inspeccionando la imagen construida:

```
$ docker run --rm --entrypoint sh core-reservas-api:local -c \
    "readlink /repo/node_modules/@core-reservas/types; ls /repo/packages"
../../packages/types
ls: cannot access '/repo/packages': No such file or directory
```

`node_modules/@core-reservas/types` es un symlink de npm workspaces a `../../packages/types` (ruta real,
confirmada con `readlink`), y la etapa `runtime` nunca copiaba `packages/`. **Corrección aplicada** (un solo
`COPY` añadido, sin reescribir nada más del archivo):

```dockerfile
COPY --from=build /repo/packages ./packages
```

Tras la corrección, la imagen reconstruye y arranca limpio (ver sección 5).

### 4.2 `apps/web/Dockerfile` (nuevo)

Mismo patrón multi-stage / monorepo-con-workspaces / usuario no-root que `apps/api/Dockerfile`, build context
= raíz del repo:

```
docker build -f apps/web/Dockerfile -t core-reservas-web:local \
  --build-arg API_ORIGIN=http://core-reservas-api-smoke:4000 .
```

`API_ORIGIN` se pasa como `--build-arg` porque el rewrite de `next.config.ts` queda fijado en `next build`
(hallazgo ya documentado en `apps/api/CLAUDE.md`, "Endurecimiento previo al piloto" / S-1) — cambiar dónde
vive `apps/api` exige reconstruir esta imagen, no solo reiniciar el contenedor con otra variable de entorno.

**Bug real encontrado al probarlo** (no al leerlo): el `CMD` inicial era `["npm", "start", "-w", "apps/web"]`
(la elección obvia, calca el script `"start"` de `apps/web/package.json`). Al ejecutar el contenedor:

```
npm error enoent Could not read package.json: Error: ENOENT: no such file or directory, open '/repo/package.json'
```

`npm -w` necesita el `package.json` raíz del workspace, que esta imagen deliberadamente no copia (solo copia
los archivos propios de `apps/web`, igual que `apps/api/Dockerfile` solo copia los suyos). **Corrección
aplicada**: invocar el binario `next` directamente, sin pasar por la resolución de workspaces de npm:

```dockerfile
CMD ["node_modules/.bin/next", "start", "apps/web"]
```

### 4.3 `deploy/Caddyfile` (nuevo)

Artefacto de referencia de la topología Opción A ya aceptada conceptualmente por el founder
(`docs/hitos/14a_deployment_topology_cto.md`). Un único `reverse_proxy 127.0.0.1:3000` hacia `apps/web`;
`apps/api` **deliberadamente no tiene una ruta propia en Caddy** — se alcanza solo por el rewrite interno de
`apps/web`, nunca directamente desde el borde. El archivo incluye un comentario extenso explicando por qué
`TRUST_PROXY=1` es correcto exactamente en esta topología (Caddy es el único proceso que ve la conexión
pública y fija `X-Forwarded-For` con la IP real; el rewrite de `apps/web` no la toca) y qué asume sin
imponerlo (el puerto 4000 de `apps/api` nunca debe ser alcanzable por otra vía — firewall/bind a
`127.0.0.1`, responsabilidad del operador, no de este archivo). Dominio placeholder obviamente falso
(`piloto.example.invalid`) para que nadie lo copie-pegue sin darse cuenta contra un dominio real.

### 4.4 `apps/api/scripts/migrate-deploy.sh` (nuevo)

Único camino sancionado para migraciones de producción: siempre `prisma migrate deploy` (nunca `migrate
dev`), nunca genera una migración nueva ni resetea nada. Exige `DATABASE_URL` explícito (sin default),
enmascara las credenciales al loguear el destino (`sed` sobre `user:pass@` -> `***:***@`), resuelve la ruta
del schema de forma independiente del directorio desde el que se invoque, y avisa (sin bloquear) si
`NODE_ENV` no es `production`. No intenta resolver una migración fallida por sí solo (`prisma migrate
resolve` queda fuera a propósito: es una decisión humana bajo el gate 4.1 de la constitución raíz). El
script en sí no pide aprobación — eso es un paso de proceso humano que un script no puede hacer cumplir. No
se ejecutó contra `core-reservas-db` en esta tarea (sección 6, pendientes).

---

## 5. Verificación de los artefactos de despliegue

### 5.1 Build de ambas imágenes (desde la raíz del repo)

```
docker build -f apps/api/Dockerfile -t core-reservas-api:local .
```
Línea final: `naming to docker.io/library/core-reservas-api:local done` (tras la corrección de la sección
4.1; el primer intento, sin corregir, sí compilaba pero el contenedor moría al arrancar).

```
docker build -f apps/web/Dockerfile -t core-reservas-web:local \
  --build-arg API_ORIGIN=http://core-reservas-api-smoke:4000 .
```
Línea final: `naming to docker.io/library/core-reservas-web:local done`. Incluye la build real de Next
(`✓ Compiled successfully in 359ms`, `✓ Finished TypeScript in 1323ms`, `✓ Generating static pages using 9
workers (10/10)`).

### 5.2 Smoke test — contenedores propios, red del `core-reservas-db` existente

`core-reservas-db` vive en la red Docker `proyecto_alpha_default` (creada por `docker compose`, confirmada
con `docker inspect core-reservas-db`). Los contenedores de prueba se unieron a esa misma red por su nombre
— **sin tocar, reiniciar ni recrear `core-reservas-db` en ningún momento**:

```
docker run -d --name core-reservas-api-smoke \
  --network proyecto_alpha_default -p 4400:4000 \
  -e NODE_ENV=production -e PORT=4000 \
  -e JWT_SECRET=<valor fuerte generado, no impreso> \
  -e PLATFORM_API_KEY=<valor fuerte generado, no impreso> \
  -e DATABASE_URL="postgresql://core_reservas_dev:dev_local_only_pw@core-reservas-db:5432/core_reservas_dev?schema=public" \
  -e DASHBOARD_ORIGIN="http://localhost:3400" \
  -e RESEND_API_KEY="re_dev_placeholder_change_me" \
  -e RESEND_FROM_EMAIL="Core Reservas <onboarding@resend.dev>" \
  -e PORTAL_BASE_URL="http://localhost:3400" \
  core-reservas-api:local

docker run -d --name core-reservas-web-smoke \
  --network proyecto_alpha_default -p 3400:3000 \
  -e NODE_ENV=production -e PORT=3000 \
  core-reservas-web:local
```

Puertos usados: `4400` (API) y `3400` (web) — fuera de `:3000`, `:4000` y de los rangos ya en uso
`:3100-3300`/`:4100-4300`, tal como se pidió.

Resultados:

```
curl http://localhost:4400/health
-> 200 {"success":true,"data":{"status":"ok","uptimeSeconds":12,...}}

curl -H "X-Platform-Key: <valor fuerte>" http://localhost:4400/api/tenants
-> 200 {"success":true,"data":[{"id":"9944e415-...","name":"H13M6 Test Tenant","slug":"h13m6-12270",...

curl http://localhost:4400/api/tenants   (sin header)
-> 401

curl http://localhost:3400/login
-> 200, HTML real de Next servido

curl http://localhost:3400/
-> 307 (redirect a /login — comportamiento correcto de `proxy.ts`, sin cookie de sesión)

curl http://localhost:3400/api/tenants   (a través del rewrite de apps/web)
-> 401 (prueba que el rewrite alcanza de verdad al contenedor de apps/api, no un error de conexión)
```

La consulta a `/api/tenants` devolviendo una fila real (`H13M6 Test Tenant`) prueba conectividad real del
contenedor de `apps/api` contra `core-reservas-db` — no un mock.

Aviso observado en los logs de `apps/api` (no bloqueante, ya conocido y documentado): Prisma no detecta la
versión de OpenSSL en `node:24-slim` y usa `openssl-1.1.x` por defecto (`prisma:warn Prisma failed to detect
the libssl/openssl version...`). No impidió que las queries funcionaran en esta prueba, pero es una
advertencia real de la propia imagen base — anotada aquí para que quede en el mismo sitio que el resto de
desviaciones, no attempted a resolver en este hito (fuera de alcance del gate 4.3, que no cubre instalar
paquetes del sistema en el Dockerfile).

### 5.3 Limpieza

```
docker stop core-reservas-api-smoke core-reservas-web-smoke
docker rm core-reservas-api-smoke core-reservas-web-smoke
docker rmi core-reservas-api:local core-reservas-web:local
```

Confirmado tras la limpieza: `core-reservas-db` sigue `Up ... (healthy)`, ningún otro contenedor
`core-reservas-*`/`*-smoke` queda vivo, ninguna imagen `core-reservas-*:local` queda en `docker images`.

---

## 6. Pendientes / fuera de alcance — declarado con honestidad

- **Nada de esto se ha probado contra un proveedor cloud real** (VPS, PaaS o Vercel) ni con TLS real. Los
  smoke tests son 100% locales, contra contenedores propios y el `core-reservas-db` de desarrollo.
- **`deploy/Caddyfile` nunca se ejecutó** — ni siquiera localmente. Es un artefacto de revisión, no probado
  como proceso Caddy real. El dominio placeholder es intencionalmente inválido para que nadie lo lance por
  error.
- **`apps/api/scripts/migrate-deploy.sh` nunca se ejecutó** — ni contra `core-reservas-db` ni contra ninguna
  otra base de datos. Ejecutar migraciones requiere aprobación explícita del founder por la constitución
  raíz (gate 4.1) y esta tarea no la solicitó ni la necesitaba (no se creó ni modificó ninguna migración).
- **El aviso de OpenSSL de Prisma en `node:24-slim`** (sección 5.2) no se investigó a fondo ni se resolvió —
  las queries funcionaron en la prueba, pero no hay garantía de que se comporte igual bajo carga real o con
  otra versión de Prisma/OpenSSL. Candidato razonable para una imagen base distinta (`node:24-bookworm-slim`
  con `openssl` instalado, o una imagen basada en Debian en vez de la variante `-slim`) en un futuro hito,
  no resuelto aquí.
- **Ninguna imagen se subió a un registro** (ni real ni local tipo `registry:2`) — se construyeron, probaron
  y borraron en la misma sesión.
- **La limitación de los limitadores en memoria** (rate limiting de login y del portal público,
  documentada en `docs/hitos/14a_deployment_topology_cto.md`) sigue sin resolverse — no estaba en el alcance
  de este hito (sería trabajo de código nuevo, un almacén compartido tipo Redis, sin gate abierto).
