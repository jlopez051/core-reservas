# AppSec review consolidada (M4) — hito13-m4-appsec-review

**Revisor:** CTO (Claude, Inc.) — manual `appsec-review`, aplicado directamente (no sub-agente autónomo).
**Fecha:** 2026-09-28. **HEAD revisado:** `5dc1484` (working tree limpio salvo `.claude/`/`.claudeignore`, sin
relación con este código — confirmado por `git status --short` y `git diff --stat` sin salida).
**Naturaleza:** primera revisión de seguridad CONSOLIDADA del endpoint público de escritura desde
`appsec-review-hito8-fase2-SECOND-PASS.md` (2026-09-17) — cubre todo lo añadido en Hitos 9 y 12 M2/M3/M5, que
nunca pasó por `appsec-review` (declarado explícitamente por Developers como fuera de mandato en
`08f_fase4_email_notification.md` §9 y `09c_fase_a_backend.md` §8). También evalúa el ESPACIO DE DISEÑO de
`hito13-m6-future-dates`, no un diff — ver "M6: estado real" más abajo.

## Scope / authority

- Repositorio: `PROYECTO_ALPHA`, rama `main`, commit `5dc1484`. Solo lectura: cero archivos editados, cero
  `git add`/commit, cero escritura en el tracker.
- Código leído completo (no solo diff, dado que varios de estos cambios nunca se revisaron):
  `apps/api/src/controllers/public-tenant.controller.ts`, `services/public-booking.service.ts`,
  `services/booking.service.ts`, `middleware/public-booking-rate-limit.ts`, `middleware/login-rate-limit.ts`,
  `utils/client-key.ts`, `utils/sliding-window-limiter.ts`, `utils/advisory-lock-key.ts`,
  `config/security-config.ts`, `validation/booking-advance.rules.ts`, `validation/business-hours.rules.ts`,
  `validation/public-booking.rules.ts`, `schemas/public-booking.schema.ts`, `errors/domain-error.ts`, `app.ts`,
  `server.ts`. Leídos como contexto: `apps/api/CLAUDE.md`, `apps/web/CLAUDE.md`.
- Documentos previos leídos (metodología y hallazgos ya cerrados, para no repetirlos):
  `appsec-review-hito8-fase2-SECOND-PASS.md`, `appsec-review-hito8-fase2-public-booking-write.md`,
  `08f_fase4_email_notification.md` §9, `09c_fase_a_backend.md` §8, `09h_fix_business_hours.md`,
  `12b_m2_prepilot_hardening.md`, `11a_pulido_developers.md` (S-1..S-6).
- **M6 (`hito13-m6-future-dates`): sin código.** `docs/hitos/13c_m6_future_dates.md` no existe;
  `git status --short` y `git diff --stat` no muestran ningún cambio en `apps/web/components/public/step2-schedule.tsx`,
  `apps/web/lib/public-*.ts` ni ningún otro archivo del monorepo. `apps/web/CLAUDE.md` confirma el estado actual:
  "El portal sigue reservando SOLO para hoy (fechas futuras = M6)". Esta revisión, por tanto, NO puede auditar un
  diff de M6 — audita el endpoint tal como está en HEAD y el espacio de diseño que M6 tendrá que resolver.
- Exclusiones: sin escaneo de terceros, sin instalación de herramientas, sin ejecución de la app ni de Postgres
  en esta sesión (evidencia funcional citada es la ya producida por Developers/CEO en los documentos de cierre
  referenciados, contrastada aquí por lectura estática del código real).
- Autoridad: revisión técnica del CTO. No sustituye la verificación funcional ya hecha contra Postgres real.

## Threat model

Sin cambios respecto a `appsec-review-hito8-fase2-public-booking-write.md` (mismos activos: integridad de la
agenda de cada `Tenant`, PII de clientes finales, disponibilidad del proceso `apps/api`, señal/ruido de la cola
del `Operator`; mismos actores; mismo punto de entrada `POST /api/public/tenants/:slug/bookings`, sin
`authenticate`/`authorize`/`platformAuth`). Ampliado por lo añadido desde entonces:
- **Nuevo activo (Hito 9 Fase A / 12 M3):** `User.email` y `Booking.contactName`, ambos de input público no
  autenticado, ahora también viajan en el HTML de dos plantillas de email (`sendNewBookingPendingNotification`,
  `sendBookingStatusUpdateNotification`).
- **Nueva superficie de negocio:** el horario de apertura (`OUTSIDE_BUSINESS_HOURS`) y el tope de antelación
  (`BOOKING_TOO_FAR_AHEAD`) son ahora reglas de negocio ejecutadas contra input público, cada una con su propio
  código de error observable por un llamante no autenticado.
- **M6 (prospectivo):** si `hito13-m6-future-dates` necesita decirle al cliente qué huecos de un día FUTURO
  están libres, introduce una pregunta de arquitectura que HOY no tiene respuesta en el código: ¿de dónde sale
  esa disponibilidad? Ver hallazgo M6-1.

## Release advice

**GO para el código de HEAD `5dc1484`, tal como está, con riesgo residual ya conocido y aceptado (ver tabla
"Hallazgos ya conocidos y aceptados").** Ningún hallazgo nuevo de esta pasada es bloqueante para el
comportamiento de seguridad del endpoint hoy desplegado (ninguna migración, dependencia, `authenticate`,
`authorize`, cifrado ni endpoint público NUEVO fue tocado desde la última pasada real; los 3 controles de abuso
de Hito 8 y los 2 de Hito 12 M2 siguen implementados correctamente).

**M6 NO ES EVALUABLE con un veredicto GO/NO-GO de código porque no existe código.** Hay, sin embargo, una
**condición de diseño que DEBE resolverse ANTES de escribir el primer commit de M6** (hallazgo M6-1, abajo) —
no es un bug que arreglar en un diff ya escrito, es una decisión de arquitectura que, según cuál se tome, puede
disparar por sí sola el gate de la sección 4 de `/CLAUDE.md` raíz ("exponer nuevos endpoints públicos"). Léase
como: **NO-GO para que Developers empiece a implementar M6 sin que el CEO/CTO fijen antes esta decisión con
Developers** — no como un NO-GO sobre código ya escrito, que no existe.

## Hallazgos nuevos de esta pasada

| ID | Severidad / confianza | Ubicación | Condición / impacto | Fix / regression check |
|---|---|---|---|---|
| M6-1 | **Alta / hallazgo de diseño, no de código (M6 no existe aún)** | Ausencia de cualquier endpoint de disponibilidad en `apps/api/src/routes/public-*.routes.ts` (solo existen `GET /api/public/tenants/:slug`, `.../resources`, `.../services` y `POST .../bookings`); `apps/web/CLAUDE.md`: "El portal sigue reservando SOLO para hoy (fechas futuras = M6)" | M6 necesita, por definición, decirle al cliente qué huecos de un día futuro están libres. Hoy NO existe ningún endpoint de solo lectura que devuelva esa información — la única forma de saber si un hueco está libre es un `POST` real observando `201` (crea el `Booking`, con efecto secundario real: una fila `PENDING` de verdad) vs `409 CONFLICT` (`booking.service.ts:76-78`, mensaje genérico "already has a booking overlapping this time range", sin datos del ocupante). Dos caminos de implementación, y ambos tienen un problema real: **(a)** si M6 usa el `POST` real como sonda (probar huecos y descartar los que dan `409`), cada sonda que SÍ está libre CREA una reserva `PENDING` real no deseada por el cliente — no es un hallazgo de seguridad, es un bug funcional grave (ensucia la agenda del negocio) agravado por el hecho de que ese `PENDING` cuenta contra el tope de 3 simultáneos del propio cliente (`PENDING_LIMIT_REACHED`) y contra el tope de 5/24h — un cliente que "explora" 4 huecos libres se autobloquea. **(b)** si M6 añade un endpoint nuevo de disponibilidad (p.ej. `GET /api/public/tenants/:slug/resources/:id/availability?date=...`) que exponga qué rangos están ocupados, eso ES un endpoint público nuevo — dispara literalmente el punto 4 de la sección 4 de `/CLAUDE.md` raíz ("Exponer nuevos endpoints públicos" requiere "Aprobado" explícito del founder) y, sin más controles, convierte el sondeo binario y ya limitado de hoy (409/201, acotado por 5/10min+20/24h) en una consulta directa y barata de la agenda REAL de un negocio — una superficie de enumeración de actividad del negocio bastante mayor que la ya aceptada en F4 (relación cliente-tenant). Ninguna de las dos opciones puede decidirse dentro de este documento porque no hay código que leer; ambas SÍ pueden evaluarse con una frase de diseño de 2 párrafos antes de escribir la primera línea de M6, igual que se hizo para Hito 8 Fase 2 (`appsec-review-hito8-fase2-public-booking-write.md`, revisión de DISEÑO previa a implementación). | **Antes de que Developers escriba código de M6:** el CEO/CTO deben fijar con Developers cuál de las dos rutas se toma (o una tercera, p.ej. un endpoint de disponibilidad que devuelva solo huecos agregados sin datos de reservas individuales, con su propio rate-limit). Si la respuesta implica un endpoint público nuevo, ese diseño necesita su propia revisión de `appsec-review` de diseño (mismo patrón que Hito 8 Fase 2) Y el "Aprobado" explícito del founder para el gate de endpoints públicos, ANTES de implementación — no después. Regression check (cuando exista código): confirmar que ningún flujo de "ver huecos disponibles" del cliente crea una fila `Booking` real sin una acción explícita de "enviar" del cliente. |
| M6-2 | Media / confirmado, agrava un riesgo ya aceptado (S-1) | `apps/api/src/app.ts:80` (`app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY))`), `config/security-config.ts:63-71` (default `false`), `middleware/public-booking-rate-limit.ts:56-57` (`SUSTAINED_LIMIT = 20` por 24h) | S-1 (rate-limit por IP inútil detrás del rewrite de Next sin `TRUST_PROXY` correctamente fijado con un proxy de borde real) sigue vigente sin cambios desde `12b_m2_prepilot_hardening.md` (ese propio documento lo deja como pendiente de M3, §6 punto 1). Hoy es de bajo impacto práctico porque el portal solo ofrece "hoy": un cliente legítimo hace como mucho un puñado de peticiones. En cuanto M6 ofrezca un rango de fechas navegable, CUALQUIER mecanismo de "ver disponibilidad" que consuma el presupuesto de la ventana sostenida (20 peticiones/24h) lo hará más rápido — y, mientras `TRUST_PROXY` no esté fijado con un proxy de borde real (sigue sin haber ninguno: `docker-compose.yml` solo contiene Postgres, confirmado en la pasada anterior y sin cambios desde entonces), ESE presupuesto de 20/24h se comparte entre TODOS los clientes del portal servidos por la misma instancia de `apps/web` (la IP del socket es siempre la del servidor Next). Un solo cliente navegando varios días/recursos puede agotar el cupo sostenido de TODO el portal de ese tenant durante el resto de las 24h — hoy es un riesgo teórico que casi nadie dispara; con M6 pasa a ser plausible en el primer día de uso real. No es una vulnerabilidad nueva: es el mismo S-1 con una probabilidad de disparo mucho más alta. | No bloqueante para el código ya desplegado (riesgo ya aceptado y documentado). SÍ debe entrar en la lista de "qué resolver antes del piloto real" de M3 (`12b` §6 punto 1) con esta nota añadida: la urgencia sube en cuanto M6 se despliegue, no solo en cuanto haya tráfico de producción. Recomendado, no bloqueante para M6 en sí: si el mecanismo de disponibilidad elegido en M6-1 consume el rate-limit del `POST`, considerar un presupuesto propio y más generoso para "consultas de disponibilidad" separado del de "intentos de creación real", para no mezclar ambos bajo el mismo `SUSTAINED_LIMIT`. |

## Verificación específica pedida por el encargo

- **¿Es robusto el tope de antelación (`BOOKING_TOO_FAR_AHEAD`) contra manipulación del reloj o la zona horaria
  del cliente?** **Sí, confirmado por lectura de código — PASS.** `public-booking.service.ts:129`:
  `checkWithinAdvanceLimit(input.startTime, new Date(), tenant.timezone, MAX_ADVANCE_DAYS)` — el segundo
  argumento (`now`) es SIEMPRE `new Date()` evaluado en el servidor en el instante de la petición, nunca un
  valor que el cliente envíe; el esquema (`schemas/public-booking.schema.ts:47-61`) no acepta ningún campo de
  reloj o zona horaria del cliente (`.strict()`, campos exactos `name, phoneNumber, resourceId, serviceId,
  startTime, email, website`). `tenant.timezone` (cuarto argumento) viene de la fila `Tenant` en Postgres,
  escrita solo por un `Operator` autenticado vía el dashboard — no es un dato que un llamante público del `POST`
  pueda influir por petición. El único dato bajo control del cliente es `startTime` (un instante absoluto, vía
  `z.coerce.date()` en `public-booking.schema.ts:57`), que es exactamente lo que la regla de negocio existe
  para acotar — no hay forma de que un cliente adelante o atrase el "ahora" del servidor ni la zona contra la
  que se mide. Esto también responde, indirectamente, a la pregunta de si un rango de fechas más amplio (M6)
  podría burlar el tope por esta vía: no puede, el tope es enteramente server-side.
- **¿Permite un rango de fechas más amplio enumerar disponibilidad real a través de los `409` de solape?**
  **Ya es posible HOY, de forma limitada, independientemente de M6** — cualquier llamante directo del `POST`
  (sin pasar por la UI del portal, que hoy solo ofrece "hoy") puede ya enviar cualquier `startTime` dentro de
  los 14 días que permite `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` y leer `201` vs `409 CONFLICT` vs los `400` de
  horario/antelación para inferir qué huecos de un `resourceId` público (`GET .../resources` ya expone los
  `id`) están ocupados. Es el mismo riesgo de fondo que F4 (revisión de diseño de Hito 8, enumeración de
  relación cliente-tenant), ya aceptado, aplicado a disponibilidad en vez de identidad. Hoy está acotado por
  (a) el rate-limit de 5/10min + 20/24h y (b) que nadie tiene motivo para escribir ese `curl` porque la UI no
  lo sugiere. **M6 no cambia el techo del servidor** (sigue siendo `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, 14 por
  defecto, sin tocar en esta revisión) — lo que M6 SÍ puede cambiar, dependiendo de cómo se implemente
  (ver M6-1), es si ese sondeo pasa de ser "algo que un atacante dirigido podría hacer manualmente" a "algo
  que la propia UI legítima hace por cada visitante, a escala, y potencialmente a través de un endpoint de
  lectura nuevo sin ningún límite de tasa propio". Esa es la condición de diseño de M6-1: el riesgo no es
  "más fechas" en abstracto, es "cómo se resuelve la pregunta de disponibilidad".
- **¿Sigue vigente la deuda ya conocida de topología/`TRUST_PROXY` y cómo la agrava exponer más fechas?**
  Sí, sigue vigente sin cambios de código desde `12b_m2_prepilot_hardening.md` (confirmado: `app.ts:80`,
  `config/security-config.ts:63-71` idénticos a como se documentaron en esa pasada; `docker-compose.yml`
  sigue sin ningún proxy de borde). Ver hallazgo M6-2 para cómo la agrava.

## Hallazgos ya conocidos y aceptados (no repetidos como nuevos)

Citados brevemente para que este memo sea autocontenido — todos siguen con la misma postura de riesgo que en
su documento de origen, verificados aquí contra el código real de HEAD `5dc1484`:

| ID | Origen | Estado verificado en esta pasada |
|---|---|---|
| SP1 (doc de gobernanza sin actualizar) | SECOND-PASS Hito 8 Fase 2 | **Resuelto** — `apps/api/CLAUDE.md` sí documenta hoy Hito 8 Fase 2 completo (números, códigos de error, orden de middlewares) y también Hito 9/12 M2/M3/M5; confirmado por lectura directa del archivo en esta pasada. |
| SP2 (`isHoneypotFilled` no capturaba `website: []`/`{}`) | SECOND-PASS Hito 8 Fase 2 | **Resuelto** — `validation/public-booking.rules.ts:79-87` hoy usa un chequeo por TIPO (`typeof website === "string"` con trim/length; cualquier otro valor presente es "filled"), no `String(...)`. Confirmado por lectura línea a línea; el propio comentario del código documenta el historial del fix y por qué la solución anterior (`JSON.stringify`) habría roto `website: ""` legítimo. |
| SP3 (find-then-create de `User` no atómico) | SECOND-PASS Hito 8 Fase 2 | **Sin cambios, riesgo aceptado.** `public-booking.service.ts:234-247` (`findOrCreatePublicUser`) es idéntico en estructura: lectura + `create` sin transacción ni manejo de `P2002`. Mismo análisis de impacto que la pasada anterior (no crashea el proceso — Express 5 —, no filtra PII en el log del 500 genérico). |
| F4 (enumeración cliente-tenant sin OTP) | Diseño Hito 8 Fase 2 | Sin cambios — decisión firme del founder (sin OTP para este MVP), riesgo residual aceptado. |
| F5 (doble clic / falta de idempotencia visible) | Diseño Hito 8 Fase 2 | Sin cambios — mejora de frontend pendiente, no bloqueante. |
| S-1 (rate-limit compartido sin proxy de borde real) | `11a_pulido_developers.md` | **Parcialmente resuelto, con deuda documentada:** `TRUST_PROXY` es configurable desde Hito 12 M2 (antes era imposible de arreglar; ahora es correcto SI hay un proxy de borde real que no existe todavía). Ver M6-2 para el agravante. |
| S-2 (login sin límite de intentos) | `11a_pulido_developers.md` | **Resuelto** en Hito 12 M2 (`middleware/login-rate-limit.ts`, confirmado por lectura línea a línea en esta pasada: dos contadores IP+identidad, hash de identidad, sin logs, cuerpo `429` fijo). |
| S-3 (`authenticate` no consulta BD) | `11a_pulido_developers.md` | Sin cambios, fuera de alcance declarado explícitamente por Hito 12 M2. No afecta al endpoint público (que no usa `authenticate`). |
| S-4 (sin guardia de último admin) | `11a_pulido_developers.md` | Sin cambios, fuera de alcance. No afecta al endpoint público. |
| S-5 (arranque con secretos de ejemplo) | `11a_pulido_developers.md` | **Resuelto** para `JWT_SECRET` en Hito 12 M2 (`config/security-config.ts#assertProductionJwtSecret`, confirmado). **`PLATFORM_API_KEY` sigue sin cubrir** (documentado como tal en `apps/api/CLAUDE.md`, fuera de la lista aprobada) — no afecta al endpoint público (no usa `platformAuth`). |
| S-6 (`timezone` acepta cualquier texto) | `11a_pulido_developers.md` | Sin cambios de fondo — sigue siendo texto libre en `Tenant.timezone` — pero el impacto práctico sigue siendo "falla cerrado": una zona inválida hace que `business-hours.rules.ts` rechace TODA reserva pública (`INVALID_TIMEZONE`) y que `booking-advance.rules.ts` caiga a `UTC` sin lanzar. No es un bypass de seguridad, es una forma de romper la disponibilidad del portal de ESE tenant — impacto de negocio, no de seguridad, sin cambios desde la última revisión. |

## Dependencies

`git diff --stat -- package.json apps/api/package.json apps/web/package.json` sin salida desde `12b` (nada que
comparar en esta pasada de solo lectura: no hay diff propio). Sin dependencias nuevas relevantes al endpoint
revisado.

## Secrets hygiene

`grep` de `console\.` sobre los 15 archivos leídos en esta pasada: todas las líneas de log del endpoint público
(`public-booking.service.ts:119-121,132-134,152,164-166,175-177`) usan `maskPhoneNumber(...)` o solo
identificadores/motivos (`tenantId`, `reason`, `daysAhead`, `maxDays`) — ninguna interpola `phoneNumber` en
claro, `email`, ni ningún secreto. `login-rate-limit.ts` no loguea nada (confirmado, comentario explícito en el
propio archivo y verificado por lectura: cero llamadas a `console.*`). `server.ts:15,25-27,29-31` solo logueale
la existencia de un error de configuración (nunca el valor de `JWT_SECRET`) y el número de saltos de proxy
configurado — ningún secreto. Sin hallazgos nuevos de higiene de secretos/PII.

## Checks

| Check | Estado | Método | Evidencia |
|---|---|---|---|
| `TRUST_PROXY` configurable, default seguro (`false`), rechaza `true`/listas/valores fuera de rango | PASS | Lectura de `config/security-config.ts:63-71` + `app.ts:80` | Idéntico a lo documentado en `12b` |
| Clave del rate-limit = `clientKeyFromIp(req.ip)`, nunca lee `X-Forwarded-For` directamente | PASS | Lectura de `public-booking-rate-limit.ts:91`, `client-key.ts` completo | Sin bug encontrado; IPv4/IPv4-mapeada/IPv6 `/64`/`unknown` correctos |
| Barrido + tope LRU del `Map` de rate-limit (F3) | PASS | Lectura de `sliding-window-limiter.ts:102-119` (`sweep`/`startSweeper`, `unref()`'d) | Sin bug de lógica encontrado |
| Login: dos contadores (IP+identidad), slot devuelto solo si no es `401`, cuerpo `429` fijo | PASS | Lectura línea a línea de `login-rate-limit.ts` | Coincide con `12b` §3.2 |
| Guardia `JWT_SECRET` en producción (S-5) | PASS | Lectura de `security-config.ts:197-246`, `server.ts:11-19` | Rechaza vacío/corto/baja entropía/valores conocidos, mensaje sin el secreto |
| Tope de antelación (`BOOKING_TOO_FAR_AHEAD`) usa reloj y zona 100% server-side | PASS | Lectura de `public-booking.service.ts:129`, `booking-advance.rules.ts:59-87`, `public-booking.schema.ts:47-61` | Ver sección "Verificación específica pedida" |
| Bloqueo por `Resource` (`pg_advisory_xact_lock`) cierra la carrera de solape (F-3) | PASS | Lectura de `booking.service.ts:63-93`, `advisory-lock-key.ts` completo | Coincide con `12b` §3.5, evidencia empírica de esa pasada (12/15 rondas) no repetida en esta sesión (solo lectura) |
| Honeypot captura todo tipo no-string, incluido array/objeto vacío (fix de SP2) | PASS | Lectura de `public-booking.rules.ts:79-87` | Resuelto — ver tabla "Hallazgos ya conocidos" |
| Orden de middlewares: rate-limit (sin BD) -> tenant -> validación -> honeypot -> antelación -> `Service` -> horario -> `User` -> topes -> `createBooking` | PASS | Lectura de `public-booking.service.ts:111-210`, comentario de clase líneas 58-90 | Ningún reordenamiento respecto a `09h`/`12b` |
| Ningún log del endpoint público imprime PII en claro | PASS | `grep` + lectura de cada línea de log en los 15 archivos revisados | Ver "Secrets hygiene" |
| Endpoint de disponibilidad para M6 definido de forma que no cree reservas reales como efecto secundario de "explorar" | **NOT RUN — no existe código de M6 que revisar** | — | Ver hallazgo M6-1 |
| Reproducción end-to-end contra Postgres real de esta pasada | NOT RUN (por esta pasada) | — | Revisión de solo lectura; evidencia funcional citada es la ya producida por Developers en `08b`/`09h`/`12b`, contrastada por lectura estática del código que la produjo, no una re-ejecución |

## Coverage / residual risk

- Esta pasada es una revisión de código completo de los archivos listados en el encargo (no un diff), pero NO
  re-ejecuta ninguna prueba funcional contra Postgres real — toda la evidencia empírica citada (12 POST
  concurrentes x 15 rondas, escenarios de `TRUST_PROXY` con `X-Forwarded-For` falsificado, arranque en 7 casos
  de `JWT_SECRET`) es la ya producida por Developers en `09h`/`12b`, contrastada aquí por lectura del código que
  la produjo — no repetida de forma independiente.
- No audité `apps/web` más allá de confirmar, por `CLAUDE.md` y `git status`, que M6 no tiene código todavía;
  no hay diff de frontend que revisar.
- No revisé `resolve-public-tenant.ts`, `error-handler.ts`, `validate.ts` línea a línea en esta pasada (se
  leyeron en pasadas anteriores y no han cambiado según `apps/api/CLAUDE.md`, que documenta el flujo de
  middlewares sin alteración) — riesgo bajo de haber pasado por alto un cambio no documentado en ellos.
- No hay entorno de producción real todavía (confirmado: `docker-compose.yml` solo contiene Postgres); el
  riesgo de topología (S-1/M6-2) sigue siendo, en sentido estricto, un riesgo de DESPLIEGUE futuro, no uno ya
  materializado.
- `npm audit` / escaneo de dependencias: no ejecutado en esta sesión (fuera del mandato de esta tarea, que fue
  lectura de código de aplicación, no de cadena de suministro) — marcar `NOT RUN`, no un "sin hallazgos".

## CEO handoff

- Departamento: **developers**, coordinado con el CTO para la decisión de arquitectura de M6-1 antes de
  implementación.
- Tarea propuesta en el tracker: antes de abrir `hito13-m6-future-dates` como trabajo de implementación,
  registrar una sub-decisión de diseño ("¿cómo resuelve M6 la pregunta de disponibilidad futura?") con las 3
  opciones de M6-1 (sondeo real del `POST`, endpoint de lectura nuevo, agregado sin detalle por reserva) y su
  costo/riesgo de cada una — mismo patrón que la revisión de diseño previa a Hito 8 Fase 2. Si la opción
  elegida implica un endpoint público nuevo, esa pieza necesita: (a) su propia revisión de diseño de
  `appsec-review`, (b) el "Aprobado" explícito del founder (gate 4, punto 4 de `/CLAUDE.md` raíz), antes de que
  Developers escriba el primer commit.
- Acceptance criteria para M6 cuando exista código: (1) ningún flujo de "ver disponibilidad" crea una
  `Booking` real sin una acción explícita de envío del cliente; (2) si hay endpoint nuevo, aprobado
  explícitamente por el founder y con su propio rate-limit, no compartiendo presupuesto con el de creación real
  del `POST`; (3) una tercera pasada de `appsec-review` sobre el diff real de M6 antes de mergear, mismo patrón
  que esta.
- Recomendado, no bloqueante: incluir "fijar topología (proxy de borde -> Next -> API privada) y `TRUST_PROXY=1`
  real" en la lista de M3 con prioridad más alta una vez M6 aterrice (M6-2).

## Founder decision needed

Ninguna decisión de founder requerida sobre el código YA desplegado en HEAD `5dc1484` (dentro de la autoridad
técnica ya delegada al CTO, sin tocar autenticación, cifrado, ni exponer ningún endpoint público nuevo más allá
de los ya aprobados). **SÍ habrá una decisión del founder pendiente en cuanto Developers y el CTO fijen la
arquitectura de M6-1**, si esa arquitectura resulta ser un endpoint público nuevo — en ese momento, y no antes,
se necesitará el "Aprobado" explícito de la sección 4 de `/CLAUDE.md` raíz para ese endpoint concreto.

## Veredicto

**GO** — para el endpoint público de escritura y sus endpoints de solo lectura, tal como están en HEAD
`5dc1484`. Ningún hallazgo de esta pasada bloquea el código ya desplegado; los riesgos conocidos (S-1/topología,
SP3/carrera de `User`, F4/enumeración de relación, S-3/S-4/S-6) siguen aceptados con la misma postura que sus
documentos de origen.

**Para `hito13-m6-future-dates`: NO EVALUABLE como GO/NO-GO de código — no existe código.** En su lugar, hay una
condición de diseño BLOQUEANTE para el INICIO de la implementación (M6-1): Developers no debe empezar a
escribir el mecanismo de "qué horarios futuros están libres" sin que el CEO/CTO fijen antes, explícitamente,
cuál de las opciones de M6-1 se usa — porque la opción más obvia de implementar rápido (sondear el `POST` real)
crea reservas `PENDING` falsas como efecto secundario, y la otra opción obvia (un endpoint de lectura nuevo)
dispara el gate de aprobación de endpoints públicos del founder. Ambas necesitan decidirse ANTES del primer
commit, no revisarse después.
