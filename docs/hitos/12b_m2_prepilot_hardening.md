# 12b — M2 Endurecimiento previo al piloto

Fecha 2026-09-21, HEAD `fdc9379` (sin commit ni `git add` de este trabajo). Tarea del tracker: `hito12-m2-prepilot-hardening`.
Aprobación del founder (explícita y ACOTADA; gate 4.3 de `CLAUDE.md` §4): (a) clave del rate limit del POST público (S-1), (b) límite de intentos de login, (c) rechazo de secretos JWT de ejemplo/débiles en producción, (d) `trust proxy` configurable y compatible con el rewrite de Next. Sin gate: (e) tope de antelación de reservas públicas (14 días por defecto; el founder dijo "apruebo" al valor), (f) bloqueo por `Resource` contra la carrera de solape, sin migración.
Fuera de alcance y NO tocado: `authenticate` consultando BD, guardia de último admin, tope de `PENDING` por tenant, RBAC/`authorize`, honeypot, `expectedStatus`, `contactName`, `businessHours`. Sin dependencias nuevas, sin migraciones, sin endpoints nuevos. Cambios de contrato: solo el código de error `400 BOOKING_TOO_FAR_AHEAD` y `429 RATE_LIMITED` en el login.

## 1. Resumen

| Ítem | Resultado | Verificado con |
|---|---|---|
| (a)+(d) S-1 / `trust proxy` | `TRUST_PROXY` configurable (default `false`); clave = `clientKeyFromIp(req.ip)`. **El rewrite de Next NO propaga la IP real** (medido): hace falta proxy de borde + `TRUST_PROXY=1` + API no expuesta | tests en proceso (ambos modos) + api+web+Postgres reales |
| (b) Login | límite por IP y por identidad, `429` genérico fijo, en memoria | tests + login real contra Postgres |
| (c) Secretos JWT | en `NODE_ENV=production` el proceso sale con código 1 si el secreto falta/corto/ejemplo/poca variedad | tests + arranque real en 7 casos |
| (e) Tope de antelación | `400 BOOKING_TOO_FAR_AHEAD`, días naturales del tenant, antes de `User` y topes | tests + POST real contra Postgres |
| (f) Solape | `pg_advisory_xact_lock` por `Resource` dentro de la transacción de creación | 12 POST concurrentes x 15 rondas contra Postgres, antes y después |

## 2. Hallazgo de la verificación empírica (S-1)

Se levantó un servidor eco en `127.0.0.1:4100` (imprime el socket y las cabeceras recibidas) y `apps/web` en el puerto 3100 con `API_ORIGIN=http://127.0.0.1:4100`, en **`next dev` (Turbopack) y en `next build` + `next start`** (Next 16.3.5). Peticiones a `http://127.0.0.1:3100/api/x`:

```
sin cabecera               -> socket 127.0.0.1, x-forwarded-host: 127.0.0.1:3100        (SIN x-forwarded-for)
X-Forwarded-For: 1.2.3.4   -> x-forwarded-for: 1.2.3.4  (idéntico, sin añadir nada)
XFF: 9.9.9.9, 8.8.8.8 + X-Real-IP: 7.7.7.7 -> ambas pasan sin tocar
```

Conclusiones: (1) el rewrite **no añade `X-Forwarded-For`** ni la IP del cliente; solo `X-Forwarded-Host`. (2) Reenvía sin modificar el que traiga la petición. Por tanto, `TRUST_PROXY=1` **a secas no arregla S-1**: con Next expuesto directamente, un cliente honesto sin cabecera cae en la IP del servidor Next y uno malicioso pone la que quiera. La IP real solo llega a la API si un **proxy de borde delante de Next** (nginx, Caddy, un balanceador) la añade. Next `next start` también permite `API_ORIGIN` solo en tiempo de build (el destino del rewrite queda compilado).

Alternativa descartada: hacer que Next inyecte la IP (route handler/`proxy.ts`): en Next 16 no hay `request.ip` ni acceso al socket sin servidor custom, así que no aporta información nueva; un servidor custom es una pieza operativa nueva fuera del alcance.

## 3. Diseño y decisiones (con criterio de seguridad)

### 3.1 `trust proxy` y clave del limitador ((a)+(d))
- `TRUST_PROXY`: sin definir/`0`/`false` -> `false` (**default seguro**: Express ignora `X-Forwarded-For`, nadie elige su clave). Entero `1..5` -> saltos. **`true`, listas CIDR, `loopback`, negativos o >5 se rechazan** y el proceso no arranca (`true` confiaría en toda la cabecera).
- Con `1`, Express toma la **última** entrada de `X-Forwarded-For` (la que añade el proxy pegado a la API): un cliente que prefija entradas falsas no las controla (test y escenario 2). Sin cabecera, cae al socket. Un valor basura en la cabecera (`198.18.0.6a`) cae en un cupo compartido `unknown` (falla cerrado; lo vi por accidente en mi propio script).
- **Requisito duro documentado (`.env.example`, `app.ts`, `apps/api/CLAUDE.md`):** con `1`, el puerto de la API no debe ser alcanzable salvo por la cadena `borde -> Next -> API`; si lo es, se falsifica la cabecera y se obtiene un cupo nuevo por petición (demostrado en el escenario 3 y fijado como test "residual risk").
- Clave: `clientKeyFromIp` (`utils/client-key.ts`): IPv4 tal cual; IPv4-mapeada (`::ffff:a.b.c.d`) -> IPv4; **IPv6 -> prefijo `/64`** (un cliente IPv6 recibe al menos un `/64`; con la dirección completa podría fabricar 2^64 "IPs"). Compromiso: dos clientes en un mismo `/64` (raro) comparten cupo. Ilegible/ausente -> cupo `unknown`.
- Refactor mínimo del limitador: el conteo pasó a `utils/sliding-window-limiter.ts` (compartido con el login; reloj inyectable). Comportamiento del limitador público conservado (5/10 min + 20/24 h, mismo `429` y cuerpo); único matiz: si ambas ventanas están llenas, `Retry-After` es la espera **más larga** (antes, la de la ráfaga). Corregidos el comentario de `app.ts` y la doc.
- En producción el arranque avisa (`console.warn`) si `TRUST_PROXY` no está definido.

### 3.2 Login ((b))
- **Dos contadores** en memoria (ventana móvil): por IP cliente y por identidad `sha256(tenantSlug + "\n" + email en minúsculas)`. Se cuenta la identidad exista o no la cuenta (no es un oráculo de existencia). Hash: el body no limita `email` y claves crudas permitirían quemar memoria; además no queda el correo en la estructura.
- **Valores:** ventana 15 min, **8 fallos por identidad**, **30 fallos por IP** (todo por env). Justificación: 8 tolera errores de tecleo reales de un humano; a ese ritmo un atacante adivina como mucho ~770 contraseñas/día por cuenta (frente a bcrypt coste 12 y mínimo de 8 caracteres). 30 por IP cubre una oficina detrás de NAT y limita el credential stuffing a ~2 900 intentos/día por IP.
- **Qué cuenta:** cada intento toma un hueco **antes** de comprobar la contraseña (una ráfaga paralela no se cuela antes de registrar el primer fallo) y lo **devuelve** si la respuesta no es `401` (login correcto, o 5xx que no es culpa del llamante). Un login correcto no borra otros huecos (si lo hiciera, un atacante con una cuenta válida reiniciaría el contador de IP entre intentos).
- **Respuesta:** un solo cuerpo fijo `429 RATE_LIMITED` (idéntico para IP, identidad, cuenta existente o inexistente; test y prueba real) y `Retry-After` = la espera mayor. Se decide **antes** de BD y bcrypt (coste casi nulo); estando bloqueado, ni una contraseña correcta se evalúa (si no, el limitador seguiría siendo un oráculo).
- **Compromiso de DoS (decisión):** quien conozca slug+email puede mantener fuera a un Operator enviando 8 fallos por ventana. Mitigado por: ventana móvil (nunca permanente), las denegaciones no la extienden, no afecta a otras identidades ni a una identidad con hueco (test "bounded DoS"), y el atacante está acotado por el contador de IP. Se descartó emparejar identidad+IP (elimina el DoS pero permite adivinar sin límite a un atacante distribuido) y bloqueo permanente/CAPTCHA (fuera de alcance). Recuperación: esperar la ventana o reiniciar el proceso.
- **Agravante a decidir en M3:** con `TRUST_PROXY` sin definir detrás del rewrite, el contador de IP es **global** (todos comparten una IP): 30 fallos de cualquiera bloquean el login de todos durante 15 min. Por eso el aviso de arranque y la doc; en cualquier despliegue real debe fijarse `TRUST_PROXY` correctamente (o subir `LOGIN_MAX_ATTEMPTS_PER_IP`).
- Sin logs de ningún tipo en el limitador. Se comprobó que el log del servidor tras los ensayos no contiene el email, las contraseñas ni el JWT (`grep -c` = 0).
- `apps/web/app/(auth)/login/page.tsx` no se tocó: un `429` cae en su mensaje genérico ("No se pudo iniciar sesión. Verifica tus datos…"). Seguro pero confuso para un Operator legítimo bloqueado; mejora pendiente.

### 3.3 Guardia de secretos ((c))
- `config/security-config.ts#assertProductionJwtSecret`, llamada en `server.ts` **antes de `listen`** (sale con código 1 y mensaje sin el valor) y, en profundidad, en `utils/jwt.ts` (un firmado/verificación con secreto débil falla en producción aunque otra entrada omita el arranque).
- Rechaza: ausente/vacío; **valores conocidos** (los de `.env.example`, `changeme`, `secret`…) sin distinguir mayúsculas/espacios; **cualquier valor con** `placeholder`/`change-me`/`example`/`dev-local` aunque esté rellenado a longitud; menos de **32 caracteres**; menos de **10 caracteres distintos**. El generador documentado (96 hex) pasa; para un secreto hex de 32 caracteres la probabilidad de falso rechazo por variedad es 0,01 %.
- Un test lee `.env.example` y exige que su valor sea rechazado (no pueden desincronizarse). El error nunca contiene el secreto (test con tres valores y prefijos).
- Desarrollo sin cambios. **`PLATFORM_API_KEY` NO queda cubierta** (fuera de la lista aprobada; S-5 la mencionaba): sigue aceptando el valor de ejemplo. Recomendado para M3.
- El `JWT_SECRET` real del `.env` local pasa la guardia (comprobado arrancando en producción sin imprimirlo).

### 3.4 Tope de antelación ((e))
- `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (0..365, default 14). **Días naturales del tenant**, no horas móviles: con 14, hoy+14 se acepta hasta las 23:59 local y hoy+15 se rechaza desde las 00:00 (un corte `now+336 h` rechazaría las tardes del último día ofrecido y dependería de la hora del `now`). Aritmética sobre Y/M/D locales: sin deriva por DST (test cruzando el cambio del 25-oct de Madrid). Zona inválida -> se evalúa en UTC (el chequeo de horario, el siguiente, ya la rechaza).
- Error propio `BookingTooFarAheadError` (`400 BOOKING_TOO_FAR_AHEAD`), mismo patrón y razonamiento que `OUTSIDE_BUSINESS_HOURS`. Va **después del honeypot** (un bot no lo sondea) y **antes** de `Service`, `findOrCreatePublicUser` y los topes: un rechazo no crea `User` ni cuenta contra ningún tope (verificado). El Operator (`POST /api/bookings`) no tiene tope.
- Web: `booking-error-copy.ts` + `handleErrorAction` ("Elegir otro horario" -> Paso 2). **Copy sin firma de Marketing** (marcado en el código y en `apps/web/CLAUDE.md`), con la disciplina de `08c` (solicitar; nunca reservar/confirmar; sin culpar; sin cifras porque el límite es configurable y la API no lo envía), con test.

### 3.5 Bloqueo por `Resource` ((f))
- `bookingRepository.lockResourceForBooking` = `pg_advisory_xact_lock(int, int)` (namespace fijo + clave SHA-256 del `resourceId`, calculada en JS; sin `hashtext`, interno no documentado), primera llamada dentro de la transacción de `bookingService.createBooking` (cubre el POST público y el del Operator). `$executeRaw` (no `$queryRaw`: la función devuelve `void`).
- **Por qué cierra la carrera:** las creaciones del mismo recurso se encolan; la segunda lee el solape tras el COMMIT de la primera (READ COMMITTED, snapshot por sentencia) y recibe `409`. Se libera en COMMIT/ROLLBACK, también con error.
- **Alcance y límites:** solo protege a quien toma el bloqueo. Todas las rutas de creación de esta app pasan por `createBooking`, y `PATCH` no puede crear reservas activas (estados terminales). Un escritor futuro que inserte por otra vía (SQL directo, bot que se salte el servicio) NO queda cubierto: solo una exclusion constraint lo haría (sigue pendiente). Sin timeout propio: aplica el de la transacción interactiva de Prisma (5 s); contención extrema saldría como `500`, no como doble reserva. Falsos positivos de hash solo producen espera. Funciona con poolers en modo transacción.

## 4. Verificación (salida real)

### 4.1 Comprobaciones estáticas y tests
`npm run verify` (typecheck api+web, lint:server, lint:client, `npm test`, build:server, build:client), ejecutado como última comprobación tras el último cambio: **exit 0** (`✓ Types generated successfully`, `ℹ tests 129 / pass 129 / fail 0`, `✓ Compiled successfully`). `build:client` se ejecutó con `lsof` sin nada escuchando en :3000. `npm test`, tres zonas horarias, mismo resultado:

```
TZ=UTC                 ℹ tests 129  ℹ suites 14  ℹ pass 129  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
TZ=Europe/Madrid       ℹ tests 129  ℹ suites 14  ℹ pass 129  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
TZ=America/Los_Angeles ℹ tests 129  ℹ suites 14  ℹ pass 129  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
```

67 tests nuevos (62 de M1 intactos) por glob, sin tocar ningún script: `utils/client-key.test.ts`, `utils/sliding-window-limiter.test.ts`, `utils/advisory-lock-key.test.ts`, `validation/booking-advance.rules.test.ts`, `config/security-config.test.ts`, `middleware/public-booking-rate-limit.test.ts` y `middleware/login-rate-limit.test.ts` (estos dos con Express real en proceso: `app.listen(0)` + `fetch`, ambos modos de proxy, con y sin cabecera falsificada) y `apps/web/lib/booking-error-copy.test.ts`.
**Mutación de control:** cambiar `parseTrustProxy(undefined)` de `false` a `1` rompe 3 tests (`✖ defaults to false...`, `✖ TRUST_PROXY unset (default false)...`, `✖ without TRUST_PROXY every caller shares the socket IP...`; `pass 122 / fail 3`); revertido, `pass 125` en ese momento.

### 4.2 Contra Postgres real (Docker arrancado por el CEO con autorización del founder; no lo paré ni reinicié)
Tenant de prueba NUEVO `h12m2-*` (zona Europe/Madrid, horario 00:00-23:59 todos los días), 2 operators, 1 recurso, 1 servicio, 12+ clientes, creados por la API. **No se borró nada**; el tenant y sus reservas de prueba (fechas de 2031 para el solape; unas pocas a +2/+14 días del tope) quedan en la BD de desarrollo. Scripts de ensayo en `/tmp/m2/` (fuera del repo, no versionados). No se imprimió ningún JWT ni secreto; las credenciales de los operators de prueba estaban en `/tmp/m2/creds*.json` (0600) y se borraron al terminar.

**(f) Solape concurrente** (12 POST `/api/bookings` simultáneos al mismo recurso/hueco, 15 rondas):
```
ANTES (código sin bloqueo):  201 por ronda = 10,12,12,12,9,11,12,12,12,10,11,12,12,12,12  -> 15/15 rondas con doble reserva
                             BD: 15 huecos, 171 reservas activas, 15 huecos con >1 reserva, máx 12 por hueco
DESPUÉS (con bloqueo):       201 por ronda = 1 en las 15 (y 409 = 11 en las 15)
                             BD: 15 huecos, 15 reservas, 0 huecos con >1 reserva, máx 1 por hueco
```
La carrera aceptada en Hito 4 era real y grande (no un caso límite); ya no ocurre por esta vía.

**S-1 extremo a extremo con dos IPs**, `curl`-equivalente -> Next (`next start` :3100, build con `API_ORIGIN=http://127.0.0.1:4100`) -> API (:4100). Cada petición es un POST público a +40 días (rechazada con `400 BOOKING_TOO_FAR_AHEAD`, no crea datos, pero cuenta para el limitador); el "borde" lo simulo poniendo `X-Forwarded-For: <IP real>`:
```
ESCENARIO 1 — TRUST_PROXY sin definir (default):
  cliente A (198.51.100.10) x5 : 400 400 400 400 400
  cliente A 6ª                 : 429:RATE_LIMITED
  cliente B (198.51.100.11)    : 429:RATE_LIMITED      <- S-1 reproducido: B paga el cupo de A
  A con XFF "1.1.1.1, 198.51.100.10": 429   |   sin cabecera: 429
ESCENARIO 2 — TRUST_PROXY=1:
  cliente A x5                 : 400 400 400 400 400
  cliente A 6ª                 : 429:RATE_LIMITED
  cliente B                    : 400:BOOKING_TOO_FAR_AHEAD   <- cupo independiente
  A con prefijo forjado "1.1.1.1, 198.51.100.10": 429      <- se usa la última entrada
ESCENARIO 3 — TRUST_PROXY=1 y API alcanzable DIRECTAMENTE (riesgo residual):
  10 peticiones, mismo socket, XFF distinto: 400 x10       <- evade el límite
ESCENARIO 4 — control, TRUST_PROXY sin definir, API directa:
  10 peticiones, mismo socket, XFF distinto: 400 400 400 400 400 429 429 429 429 429
```

**(e) Tope de antelación** (hoy 2026-09-21, tenant en Madrid; los "+N" son días naturales locales):
```
default 14:  +14 d 14:00 -> 201 PENDING            +14 d 23:00 -> 201 PENDING (en la 1ª pasada)
             +15 d 00:00 (1er minuto) -> 400:BOOKING_TOO_FAR_AHEAD
             +15 d 12:00 -> 400:BOOKING_TOO_FAR_AHEAD    +400 d -> 400:BOOKING_TOO_FAR_AHEAD
             hora pasada -> 400:VALIDATION_ERROR (regla previa intacta)
             honeypot relleno + fecha lejana -> 201 {"status":"PENDING"} (éxito falso; el honeypot va antes del tope)
             ¿User creado para los 3 rechazados por tope? false,false,false    log: "too far ahead tenantId=... daysAhead=15 maxDays=14" (sin PII)
PUBLIC_BOOKING_MAX_ADVANCE_DAYS=2:  +2 d 12:00 -> 201, +2 d 23:00 -> 201, +3 d 00:00 -> 400, +3 d 12:00 -> 400, +400 d -> 400
```
(Las repeticiones que dieron `409 CONFLICT` en +14 d son el propio solape con reservas de la pasada anterior, no un fallo del tope.)

**(b) Login real** (default 8/30/15 min, `TRUST_PROXY=1`):
```
8 fallos de identidad existente desde 8 IPs -> 401 x8
contraseña CORRECTA con la identidad bloqueada, otra IP -> 429:RATE_LIMITED (Retry-After=899s)
identidad INEXISTENTE tras 8 fallos                      -> 429:RATE_LIMITED (Retry-After=900s)
cuerpo 429 idéntico (existente vs inexistente)           -> true   (Retry-After difiere 1 s por el instante del primer fallo, no por existencia)
otra identidad del mismo tenant (admin)                  -> 200
25 logins correctos seguidos, misma IP                   -> 200 x25 (no gastan cupo)
Con LOGIN_RATE_WINDOW_MINUTES=1, IDENTITY=3, IP=6:
  6 fallos, 7ª con identidad nueva, misma IP -> 429 (Retry-After=60s); otra IP -> 401
  3 fallos -> correcta bloqueada 429 -> tras ~62 s la correcta -> 200   (la ventana móvil se levanta)
```

**(c) Guardia de secretos, arranque real** (`apps/api/src/server.ts`):
```
production + JWT_SECRET del .env local (96+ chars) -> arranca ("listening on port 4101")
production + valor de .env.example                 -> exit 1  "FATAL: JWT_SECRET is a known example/placeholder value. Refusing to start in production. ..."
production + JWT_SECRET vacío                      -> exit 1  "FATAL: JWT_SECRET is not set. ..."
production + "abc123XYZ"                           -> exit 1  "FATAL: JWT_SECRET is shorter than 32 characters. ..."
production + secreto fuerte generado               -> arranca
desarrollo (sin NODE_ENV) + valor de ejemplo       -> arranca (sin cambios)
production + TRUST_PROXY sin definir               -> arranca con "WARNING: TRUST_PROXY is not set in production..."
PUBLIC_BOOKING_MAX_ADVANCE_DAYS=abc / TRUST_PROXY=true / LOGIN_MAX_ATTEMPTS_PER_IP=0 -> el proceso no arranca (SecurityConfigError con la regla, sin valores)
```

Al terminar: apagué todos mis servidores (API, Next, eco); `lsof` sin nada en 3000/3100/4000/4100/4101. El contenedor `core-reservas-db` no se tocó.

### 4.3 `git diff --stat`
Ver §7.

## 5. Riesgos residuales

1. **`TRUST_PROXY=1` con la API alcanzable directamente = límite evadible** (escenario 3). Requisito operativo, no de código: red privada/firewall. Decisión de topología en M3.
2. **Sin proxy de borde no hay IP real** (Next no la aporta): el cupo por IP es compartido; con el login, un DoS global de 15 min con 30 fallos. Mitigar en M3 con proxy de borde, o subir `LOGIN_MAX_ATTEMPTS_PER_IP`.
3. **DoS dirigido de una cuenta** (identidad conocida): aceptado y documentado (§3.2).
4. Limitadores **por proceso y en memoria**: se reinician con el proceso y no se suman entre instancias (limitación de Hito 8 heredada; Redis fuera de alcance).
5. Bloqueo por `Resource`: solo protege a quien lo toma; un escritor futuro por otra vía necesita una exclusion constraint. Contención extrema -> `500` por timeout de transacción (5 s).
6. `PLATFORM_API_KEY` sigue admitiendo el valor de ejemplo en producción (fuera de la lista aprobada).
7. El mensaje de login para un `429` es el genérico de fallo (UX pobre para un operador legítimo bloqueado).
8. Copy `BOOKING_TOO_FAR_AHEAD` sin firma de Marketing; hoy el portal solo ofrece "hoy", así que el código no se dispara desde la UI real hasta M6.
9. `.env` local: los `LOGIN_*`/`PUBLIC_BOOKING_*` de un `.env` se leen al importar los módulos; Prisma carga `.env` al importar `prisma-client` (verificado), lo que en `app.ts` ocurre antes de `auth.routes`. En producción las variables vienen del entorno del proceso.
10. Node/`dist`: `npm run build:server` sigue compilando los `*.test.ts` a `dist/` (comportamiento previo).
11. No verificado: `TRUST_PROXY=1` detrás de un proxy de borde REAL (lo simulé enviando `X-Forwarded-For` desde el cliente); múltiples instancias de la API; carga (el `Retry-After` y los contadores no se midieron bajo estrés); Safari/Firefox.

## 6. Pendiente / siguientes pasos

1. M3: fijar topología (proxy de borde -> Next -> API privada), `TRUST_PROXY=1`, y probar S-1 con el proxy real (2 IPs reales).
2. Ampliar la guardia a `PLATFORM_API_KEY` (aprobación 4.3 aparte) y considerar `authenticate` consultando la BD (S-3), guardia de último admin (S-4), tope de `PENDING` por tenant (F-2).
3. Mensaje específico en el login para `429` (aprobación de copy).
4. Firma de Marketing para el copy `BOOKING_TOO_FAR_AHEAD` antes de M6.
5. `appsec-review` consolidada (M4) sobre este código y la topología final; añadir `npm audit`.
6. Prueba de integración con Postgres (aislamiento, CAS, solape concurrente) para automatizar la verificación de §4.2 (hoy son scripts en `/tmp`, no versionados).
7. Borrar los tenants `h12m2-*` cuando el founder decida limpiar la BD de desarrollo (no se borró nada).

## 7. `git diff --stat`

Salida real tras el trabajo. Los `package.json` (raíz, api, web) y parte de `CLAUDE.md`/`architecture.md` son cambios de M1 sin commitear (`12a`); **M2 no modificó ningún `package.json`, ni `package-lock.json` (`git diff -- package-lock.json | wc -c` = 0), ni `prisma/`**.

```
 .env.example                                       |  27 +++
 apps/api/CLAUDE.md                                 | 137 +++++++++++---
 apps/api/package.json                              |   1 +
 apps/api/src/app.ts                                |  54 +++---
 apps/api/src/errors/domain-error.ts                |  16 ++
 .../src/middleware/public-booking-rate-limit.ts    | 207 +++++++--------------
 apps/api/src/repositories/booking.repository.ts    |  62 +++++-
 apps/api/src/routes/auth.routes.ts                 |   7 +-
 apps/api/src/server.ts                             |  26 ++-
 apps/api/src/services/booking.service.ts           |  15 +-
 apps/api/src/services/public-booking.service.ts    |  27 +++
 apps/api/src/utils/jwt.ts                          |   5 +
 apps/web/CLAUDE.md                                 |  34 ++++
 apps/web/app/(public)/[slug]/page.tsx              |   2 +
 apps/web/lib/booking-error-copy.ts                 |  14 ++
 apps/web/package.json                              |   3 +-
 docs/architecture.md                               |  43 ++++-
 package.json                                       |   3 +
 18 files changed, 475 insertions(+), 208 deletions(-)
```

Archivos NUEVOS de M2 (sin seguimiento; no aparecen en `git diff`):
`apps/api/src/config/security-config.ts` (+`.test.ts`), `apps/api/src/middleware/login-rate-limit.ts` (+`.test.ts`),
`apps/api/src/middleware/public-booking-rate-limit.test.ts`, `apps/api/src/utils/{client-key,sliding-window-limiter,advisory-lock-key}.ts` (+`.test.ts` cada uno),
`apps/api/src/validation/booking-advance.rules.ts` (+`.test.ts`), `apps/web/lib/booking-error-copy.test.ts`, `docs/hitos/12b_m2_prepilot_hardening.md`.
