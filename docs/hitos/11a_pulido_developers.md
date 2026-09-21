# 11a — Pulido: visión de ingeniería (Developers, solo lectura)

Fecha 2026-09-21, HEAD `fdc9379`. Alcance: Dashboard + Portal Público. Bot de WhatsApp excluido por decisión del founder.
Leyenda: **V** = verificado hoy con comando · **L** = leído en código, no ejecutado · **N** = no verificado (Docker/Postgres apagado, sin navegador).
Esfuerzo: **S** < medio día · **M** 1–3 días · **L** > 3 días. Ningún archivo del repo fue modificado salvo este documento.

## 1. Auditoría de calidad de ingeniería

**Base sana (V):** `tsc --noEmit` exit 0 en `apps/api` y `apps/web`; `lint:server` y `lint:client` exit 0; 62 tests `node:test` en verde con `TZ=UTC`, `Europe/Madrid` y `America/Los_Angeles`.

### 1.1 Pruebas y CI
- **No hay runner, ni script `test`, ni CI** (V: sin `.github/`, raíz `package.json:10-20` sin `test`). Los 62 tests son 6 archivos de funciones puras (`apps/api/src/validation/*.test.ts`, `apps/web/lib/*.test.ts`).
- **El comando importa (V):** `npx tsx --test apps/web/lib/*.test.ts` FALLA (`Cannot find module '@/types/public'`); pasa solo con `--tsconfig apps/web/tsconfig.json`. Sin script, la prueba depende de memoria humana.
- **Cero pruebas automáticas** de servicios, repositorios, rutas, auth, aislamiento entre tenants, compare-and-swap, topes del portal. Todo se verificó a mano y "los scripts no se commitean" (`09e` §6). Cada cambio futuro re-verifica a mano lo que hoy protege datos de clientes.

### 1.2 Errores y observabilidad
- `error-handler.ts:61-64`: un `console.error` con solo `err.message`; sin stack, sin id de petición, sin nivel, sin tenant. 15 `console.*` en `apps/api/src` (V). El propio comentario lo declara placeholder (`architecture.md`). Un fallo de un cliente real no sería diagnosticable.
- `server.ts:7-10`: sin `unhandledRejection`, sin apagado ordenado (SIGTERM) (L).
- `health.service.ts:10-16`: `/health` responde `ok` aunque Postgres esté caído; inservible como readiness (L).
- Emails: best-effort sin reintento ni registro persistente (decisión del founder, `08f` §9). Un fallo de Resend deja solo una línea de log; el Operator no se entera (`notification.service.ts:122-135`).
- Si Resend devuelve en `error.message` la dirección del destinatario, se filtraría PII al log (`notification.service.ts:123,214`). N.

### 1.3 Rendimiento
- `GET /api/bookings` sin paginación ni rango (`booking.repository.ts:57-67`, `booking.controller.ts:44-49`); el dashboard carga TODAS las reservas + usuarios al montar (`app/(dashboard)/page.tsx:60-67`) y filtra en cliente. Índices: solo `tenantId` y `(resourceId,startTime)` (`schema.prisma:101-102`), no `(tenantId,startTime)` ni `(tenantId,status)`, que son las consultas reales. Sin medir (N); a ~20 reservas/día son ~7 000/año.
- Sondeo de 30 s (`pending-bookings-context.tsx:29`): coste bajo por pestaña (una consulta con filtro); el problema no es la carga sino que **se detiene en silencio en 401/403** (`:82-84`): tras expirar la sesión (8 h, `jwt.ts:23`) el badge queda congelado y el Operator deja de ver solicitudes nuevas sin aviso. L.
- Calendario: `events` recalculado sobre todas las reservas (`booking-calendar-view.tsx:196`); coste con miles de reservas no medido (N, ya declarado en `09f` §4.4).
- `public-booking.service.ts:133` carga todo el historial del usuario para contar topes (L; irrelevante a escala piloto).

### 1.4 Accesibilidad y navegadores
- Solo Chromium headless (`09d` §6, `09f` §4.4). Sin Safari, Firefox, móvil real, lector de pantalla real, `prefers-reduced-motion`, modo oscuro. N.
- Cinco fallos WCAG verificados por Diseño en el portal (`10a` §1.2 A1–A5), entre ellos `<html lang="en">` en `app/layout.tsx:23` (V) en una app 100 % en español, foco 1,67:1 y bordes 1,31:1. Siguen abiertos.
- Calendario: acciones Confirmar/Rechazar solo en `HoverCard`, que Radix no abre con táctil (`09d` §6): en móvil solo la Agenda permite actuar. El Operator de un negocio real usará el móvil. Dashboard en móvil: no probado (N).
- Portal `page.tsx:78,85`: un error de red en `services`/`resources` se convierte en lista vacía ("sin servicios"), disfrazando una caída de estado vacío (L; ya identificado como S1 en `10b`).

### 1.5 Seguridad (deuda y hallazgos nuevos por lectura)
- **Dos `appsec-review` nunca ejecutadas** (Fase 4 `08f` §9; Hito 9 A `09c` §8). Desde la última pasada el endpoint público cambió 3 veces (email, `contactName`, horario). Además `npm audit` no se ha corrido (N).
- **S-1 (L, alto): el rate-limit público no distingue clientes.** El navegador llama siempre a `/api/...` relativo (`api-client.ts:51`) y `next.config.ts:15-21` lo reescribe hacia `apps/api`; con `trust proxy=false` (`app.ts:70`) `req.ip` (`public-booking-rate-limit.ts:140`) es la IP del servidor Next para TODOS los clientes. Efecto: **5 solicitudes/10 min y 20/24 h en total para toda la plataforma**. Los comentarios de `app.ts:52-57` y `apps/api/CLAUDE.md` afirman "ningún proxy en ningún entorno": es falso en cuanto el portal se usa vía `apps/web`. Coherente con el 429 en el smoke de `09d` §7.5. Reproducir: 6 POST desde dos navegadores/IP distintas. N (sin Docker).
- **S-2 (L): login sin límite de intentos** (`auth.routes.ts:16`; decisión firme de Hito 5, ahora en Internet), contraseña mínima 8 sin más reglas (`operator.schema.ts:23`). bcrypt coste 12 (`password.ts:18`) ayuda, no sustituye.
- **S-3 (L): `authenticate` no consulta BD** (`authenticate.ts:20-35`): un Operator desactivado o un tenant desactivado conservan acceso hasta 8 h.
- **S-4 (L): sin guardia de "último admin"** (`operator.service.ts:68-89`): un TENANT_ADMIN puede desactivarse o degradarse y bloquear al tenant; sin recuperación de contraseña salvo el script `seed-operator`.
- **S-5 (L): arranque con secretos de ejemplo.** `jwt.ts:25-31` solo exige no vacío; `JWT_SECRET="dev-local-placeholder-change-me"` (`.env.example`) arrancaría en producción. Idem `PLATFORM_API_KEY`.
- **S-6 (L): `timezone` acepta cualquier texto** (`tenant.schema.ts:30`); una zona inválida hace que el servidor rechace todas las reservas públicas (`business-hours.rules.ts:194-196`).
- Correcto y verificado por lectura: cookie `httpOnly`, `secure` en producción, `sameSite=lax` (`cookies.ts:55-60`); `.env` no rastreado (V: solo `.env.example` en `git ls-files`); `escapeHtml` en las tres plantillas; CORS con origen fijo (`app.ts:72-76`).

### 1.6 Fallos funcionales e incoherencias
- **F-1 (H1 confirmado, V):** sin tope de antelación; solo cota inferior (`public-booking.service.ts:102`); `grep advance` sin resultados.
- **F-2:** una reserva `PENDING` bloquea el hueco para siempre y nunca caduca (`booking.rules.ts:39` incluye PENDING en activos). Con 14 días de ventana un actor con teléfonos rotados llena la agenda de fantasmas (tope 3/teléfono, sin tope por tenant).
- **F-3:** carrera del anti-solape aceptada (`booking.repository.ts:116-123`), pero con fechas futuras y varios canales crece. Se cierra SIN migración con un bloqueo por `Resource` (`SELECT ... FOR UPDATE` o `pg_advisory_xact_lock`) dentro de la misma transacción. S.
- **F-4:** la rejilla no excluye horas ya ocupadas y el recurso por defecto es `resources[0]` (`page.tsx:98`); el cliente ve libre lo que no lo está y solo se entera con 409 (H2).
- **F-5:** el Operator no puede editar horario, zona ni nombre del negocio (`tenant.routes.ts:47-55`: solo `PATCH /:id/branding`); cambiar el horario exige `X-Platform-Key` y curl. `businessHours` es solo semanal: sin festivos ni cierres puntuales; para bloquear un hueco hay que crear una reserva falsa.
- **F-6 (marca blanca):** los emails al **cliente final** (confirmada/cancelada) terminan con "aviso automático de Core Reservas" (`booking-confirmed.template.ts:114`, `booking-cancelled.template.ts:123`); remitente por defecto `Core Reservas <onboarding@resend.dev>` (`notification.service.ts:16`); login titula "Core Reservas" (`login/page.tsx:88`). Contradice `CLAUDE.md` §2. No hay `Reply-To`: el cliente no puede responder al negocio (L).
- **F-7:** sin sesión válida el dashboard muestra "No se pudo cargar el panel" (`app/(dashboard)/page.tsx:111`), no redirige a `/login`; `apiGet` no trata 401 (L).
- **F-8:** `packages/types/package.json:5` apunta `main` a `src/index.ts`; `node dist/server.js` solo arranca con eliminación de tipos de Node (V en Node 24.21; sin campo `engines`; en Node <22.18 fallaría, N).

### 1.7 Higiene de datos
Tenants de prueba residuales en la BD de desarrollo (N, no se puede listar sin Postgres): `hito9b-smoke/-run2/-run3` (`09d` §8), `hito9e-verify` (`09e` §6), 3 `hito9f-range-*` (`09f` §7), `h9h-horario-*`/`h9h-sinhorario-*` (`09h` §6), más `hito5-tenant-a`, `hito6-real-docker`, `hito8f3-portal-verify`. La contraseña temporal de los `hito9f-*` está en `/tmp/hito9f/creds.json` fuera del repo (`09f` §7): borrar el archivo (no es gate). Recomendación: **no limpiar esa BD; el piloto usa una BD nueva** con `migrate deploy` (gate 4.1 al ejecutarlo). Backups: no existe estrategia; el único Postgres es un volumen Docker local (`docker-compose.yml`).

### 1.8 Documentación
`architecture.md` arranca "Hito 1", su "Pendiente" dice "ninguna pantalla de negocio" y "CI" (stale desde Hito 7), no tiene sección de Hito 7 ni de Hito 8 Fases 3-4; `apps/api/CLAUDE.md` se titula "Estado actual (Hito 5)". Incumple `CLAUDE.md` §6. No hay README raíz ni runbook de alta de un tenant (crear tenant con platform key → seed operator → recursos/servicios). El piloto depende de ese conocimiento en la cabeza del founder.

### 1.9 Email (corregido por el CEO, dato del founder, no verificado por mí)
El envío por Resend SÍ llegó a un buzón (una vez, cuenta propietaria). Lo no probado es la entrega a **terceros**: requiere dominio verificado (SPF/DKIM), `RESEND_FROM_EMAIL` real y `PORTAL_BASE_URL` real. Es un **requisito de configuración previo al piloto**, no una funcionalidad sin demostrar. Dependencia crítica: el email al Operator es su único aviso si no tiene el dashboard abierto.

## 2. Lista priorizada (impacto x esfuerzo)

| # | Ítem | Clase | Esf. | Ref. |
|---|---|---|---|---|
| 1 | Rate-limit por cliente real: `trust proxy` = saltos reales + reenvío de `X-Forwarded-For` desde Next; límites revisados | BLOQUEANTE | S–M | S-1 |
| 2 | Tope de antelación (14 d, en día del tenant) + tope de `PENDING` por tenant | BLOQUEANTE | S | F-1, F-2 |
| 3 | Límite de intentos de login + arranque que rechaza secretos de ejemplo/cortos en producción | BLOQUEANTE | S–M | S-2, S-5 |
| 4 | `appsec-review` consolidada sobre el código resultante y la topología real | BLOQUEANTE | M | H3 |
| 5 | Dominio verificado en Resend + remitente con nombre del tenant + quitar "Core Reservas" de emails a clientes + prueba a 2-3 buzones de terceros (incl. spam) | BLOQUEANTE | S + espera DNS | F-6, 1.9 |
| 6 | Despliegue piloto: topología, HTTPS, `NODE_ENV=production`, Node fijado (`engines`), BD nueva, backups, `/health` con BD, logs estructurados con id | BLOQUEANTE | M–L | 1.2, 1.7, F-8 |
| 7 | RGPD: aviso de privacidad enlazado en el portal, encargado/responsable, camino de supresión (hoy `User` sin `DELETE`, decisión del founder). Requiere Legal; N | BLOQUEANTE (si cliente UE) | M | §4 |
| 8 | CI (tsc + lint + tests + build) y script `npm test` reproducible | IMPORTANTE (hacer primero) | S | 1.1 |
| 9 | Pruebas de integración con Postgres: aislamiento entre tenants, CAS, solape, topes, honeypot | IMPORTANTE | M | 1.1 |
| 10 | Sesión: 401 → login; sondeo que avisa al parar; `authenticate` respeta `isActive`; guardia de último admin | IMPORTANTE | M | F-7, S-3, S-4 |
| 11 | Bloqueo por `Resource` en el solape (sin migración) | IMPORTANTE | S | F-3 |
| 12 | Rediseño D1 lote P0 (A1–A5, `lang="es"`, S1) + Recibo | IMPORTANTE | M | `10a` |
| 13 | Selector de fechas con etiqueta de zona (H5) | IMPORTANTE | M | H5 |
| 14 | Operator edita horario/zona/nombre; validar IANA en alta; cierres puntuales (`configJson`) | IMPORTANTE | M–L | F-5, S-6 |
| 15 | Rango/paginación en `GET /api/bookings` + índice `(tenantId,startTime)` | IMPORTANTE | M | 1.3 |
| 16 | Pasada real en Firefox/WebKit y móvil (webapp-testing) + VoiceOver | IMPORTANTE | M | 1.4 |
| 17 | Actualizar `architecture.md`, `apps/api/CLAUDE.md`, README y runbook de alta de tenant | IMPORTANTE | S | 1.8 |
| 18 | Endpoint público de huecos libres (H2) | DESEABLE (disparador: % de 409) | M | F-4 |
| 19 | Recuperación de contraseña por email; exclusion constraint; caducidad automática de `PENDING`; reprogramar; mostrar/editar `User.email` | DESEABLE | M–L | — |

## 3. Secuencia propuesta

| Hito | Contenido (ítems) | Depende de | Gates CLAUDE.md 4.x | Decisiones del founder |
|---|---|---|---|---|
| **M1 Red de seguridad** | 8, 17, borrar `/tmp/hito9f/creds.json` | — | 4.2 dudoso: añadir scripts a `package.json` no instala dependencias, pero pediré "Aprobado" por prudencia | Ninguna |
| **M2 Backend previo** | 2, 11, 3 (guardia de secretos), validación IANA (parte de 14) | M1 | 3: login/secretos = lógica de autenticación (4.3). 2 y 11 modifican un endpoint existente, no crean uno (4.4 no se dispara) | Tope de antelación (14 d) y tope de `PENDING`/tenant; límite de login |
| **M3 Topología + rate-limit** | 1, 6 (diseño), 10 (`authenticate`) | M2 | 4.3 (`trust proxy` y middleware de seguridad); 4.1 al ejecutar `migrate deploy` en la BD nueva | Dónde se despliega y coste; ¿BD nueva? (recomendado) |
| **M4 appsec consolidada** | 4 (CTO, solo lectura) | M2 + M3 (revisa el código y la topología finales) | Ninguno | Aprobar sus condiciones |
| **M5 Portal v2-A** | 12 (Recibo + P0 a11y, solo "hoy") | Puede empezar YA en paralelo a M1-M4 (no añade superficie) | Ninguno (`10a` §8.1) | Firmas de Marketing (K4-K11); D1 elegida |
| **M6 Portal v2-B** | 13 (fechas futuras) | M2 + M4 en GO + M5 | Ninguno si no hay endpoint (H2 diferido); 4.4 si se elige el de huecos | Copy del error de horario; medición de conversión (endpoint, 4.4) |
| **M7 Piloto** | 5, 7, 6 (ejecución), 16, 14 mínimo | M3 + M4 (+ M6 si el piloto usa fechas futuras) | 4.1 (BD nueva), 4.3 si el Operator edita horario (nueva autorización) | Dominio de Resend; texto/Legal RGPD; ¿horario editable por el cliente o lo hace el founder en el piloto? |

Sin M6 el piloto puede empezar solo con "hoy": M5 y M7 no exigen fechas futuras.

## 4. Opinión razonada sobre el orden

Mi orden: **CI mínimo → tope y endurecimiento de backend → topología/despliegue → appsec sobre el resultado → portal con fechas → piloto**, con el rediseño visual corriendo en paralelo desde el principio y el correo verificándose desde ya. Difiero del memo del CEO en cuatro puntos:

1. **Appsec "antes de Hito 10" es correcto a medias.** Debe ir *después* del tope de antelación y de fijar la topología (ítems 1-3); revisar hoy el endpoint y repetir la pasada tras cambiarlo es pagar dos veces. Y solo bloquea al **selector de fechas** (M6), no al rediseño visual: el Recibo, la etiqueta de zona y los arreglos A1–A5 no tocan la superficie pública (`10a` §8.1). Serializar todo el Hito 10 detrás de la revisión es sobrecoste.
2. **Despliegue/CI no es "prematuro" (H6 del memo).** El memo dice que H6 no bloquea; es más grave: S-1 ya falla hoy porque el portal siempre pasa por el proxy de Next, y la revisión de seguridad solo vale sobre la configuración real (`trust proxy`, cookies, CORS). CI cuesta medio día y protege todo lo demás: va primero. El *despliegue completo* va justo antes del piloto, pero su **diseño** (M3) se decide antes de la appsec.
3. **Resend:** tras la corrección, no es "funcionalidad sin probar" sino **configuración con latencia externa** (DNS, verificación). Se pide al founder AHORA (coste mío casi nulo, plazo de calendario largo) para no bloquear M7. Ampliación al memo: el remitente y los pies de las plantillas rompen la marca blanca (F-6); es trabajo de código además de DNS.
4. **Rediseño (D1) con fechas: separarlos.** D1 primero y sin fechas es entregable y mejora accesibilidad ya. Las fechas futuras vienen tras M2+M4. Sobre H2 coincido con el CEO en no crear el endpoint de huecos en v1, con reservas: sin métricas no se "mide"; hace falta el log estructurado (ítem 6) para contar `CONFLICT`, y F-4 (rejilla sin ocupación, sesgo `resources[0]`) es visible para el cliente. Umbral de revisión: si más de 1 de cada 5 POST devuelve 409, se aprueba el endpoint (4.4).

**Otras correcciones/ampliaciones al memo del CEO:** (a) H4 ya corregido por el CEO (§1.9). (b) El memo no menciona S-1…S-6, F-2, F-5, F-6, F-7, la falta de pruebas de integración, RGPD, backups ni la higiene de datos; sin ellos la lista de "qué falta para pulido" sale demasiado corta. (c) El Blueprint de WhatsApp del punto 3 queda fuera de este documento por decisión del founder. (d) Las cifras de maqueta de `10a`/`10b` siguen sin validar en dispositivo real (memo §6, de acuerdo).

## 5. No verificado en esta pasada
Todo lo que dependa de Postgres/Docker (listado de tenants, S-1 por reproducción, `GET /api/bookings` a escala, prueba de aislamiento), Resend a terceros, navegadores distintos de Chromium, dispositivos reales, `npm audit`, comportamiento de Node <22.18, contenido de `error.message` de Resend, y cualquier criterio legal (RGPD) sin revisión de Legal.
