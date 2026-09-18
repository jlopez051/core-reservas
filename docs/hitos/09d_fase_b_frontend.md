Documento de Cierre: Hito 9, Fase B — Frontend: triaje rápido de reservas `PENDING` + email opcional en el portal

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 9, Fase B (`apps/web` + `apps/web/types` únicamente) — implementa
`docs/hitos/09a_blueprint_design.md` (secciones 4-11, aprobada) y el copy exacto de
`docs/hitos/09b_blueprint_marketing.md` sección 0.2, sobre el backend ya commiteado
(`326d0e3`, `docs/hitos/09c_fase_a_backend.md`).
Estado: implementado y verificado en navegador real (Chromium headless) contra Postgres real (Docker
`core-reservas-db`), tanto con `next start` (build de producción) como con `next dev`. **No se hizo
commit** (instrucción explícita; lo serializa el CEO).

## 1. Resumen

1. **Portal público, Paso 3:** campo "Tu email (opcional)" con la microcopy exacta de `09b` §0.2. Nunca
   obligatorio (la promesa "solo dos datos" del H2 sigue intacta), formato validado solo si se
   rellena, y la clave `email` se OMITE del body de `POST /api/public/tenants/:slug/bookings` cuando
   está vacío.
2. **Vista Agenda:** "Rechazar" (`PENDING`) distinto de "Cancelar" (`CONFIRMED`); rechazo con
   confirmación armada inline de 2 clics; actualización optimista con reversión honesta (incluido
   `409`); sin toast.
3. **Vista Calendario:** el `HoverCard` de una reserva `PENDING` (y solo de esas) gana
   Confirmar/Rechazar, con el mismo vocabulario y flujo que la Agenda.
4. **Sidebar:** badge accionable de pendientes (conteo global) que lleva a la más antigua por
   `createdAt`; sondeo cada 30 s; KPI renombrado a "Pendientes de hoy"/"de este día". Confirmar/rechazar
   en Agenda/Calendario actualiza el badge sin recarga.

Cero dependencias nuevas (`git diff` de `package.json`/`apps/web/package.json`/`package-lock.json`:
vacío), cero endpoints nuevos, cero tokens de color nuevos, cero cambios en `apps/api`, `prisma/`,
`proxy.ts`, autenticación o middleware.

## 2. Archivos

Modificados: `apps/web/app/(dashboard)/{booking-agenda-view,booking-calendar-view}.tsx`,
`apps/web/app/(dashboard)/{layout,page}.tsx`, `apps/web/app/(public)/[slug]/page.tsx`,
`apps/web/components/dashboard/sidebar.tsx`, `apps/web/components/public/step3-contact.tsx`,
`apps/web/lib/booking-lookups.ts`, `apps/web/types/{booking,public,user}.ts`,
`apps/web/CLAUDE.md`, `docs/architecture.md`.

Nuevos: `apps/web/components/dashboard/booking-transition-actions.tsx`,
`apps/web/hooks/use-armed-confirmation.ts`, `apps/web/hooks/use-booking-transition.ts`,
`apps/web/lib/email-format.ts`, `apps/web/lib/pending-bookings-context.tsx`,
`docs/hitos/09d_fase_b_frontend.md`.

## 3. Decisiones de arquitectura

- **Estado compartido sidebar <-> página:** el layout es un Server Component, así que el estado vive en
  un `PendingBookingsProvider` (Client Component) montado en `app/(dashboard)/layout.tsx` por encima
  de sidebar y `<main>`. Alternativa descartada: pasar props/eventos por el layout (imposible sin
  convertirlo) o un store externo (dependencia nueva).
- **Manejador único de transiciones** (`page.tsx#handleTransition`): las dos vistas no tienen cada una
  su `apiPatch`; llaman al mismo `onTransition`. Devuelve un `BookingTransitionResult` (nunca lanza).
  El estado local de UI (en vuelo / error / micro-confirmación) vive en el hook
  `useBookingTransition` del PADRE (tarjeta / evento), porque la fila de botones se desmonta en cuanto
  el repintado optimista deja `CANCELLED` sin transiciones siguientes.
- **Época de mutación** en el provider: si el operador actúa mientras hay un sondeo en vuelo, esa
  respuesta puede ser anterior al cambio; se descarta y se relee. Sin esto el badge "resucitaba" una
  reserva recién rechazada.
- **Deep link por query param** (`/?booking=<id>`), no por estado en memoria: sobrevive a "abrir en
  pestaña nueva" y a recargas, y es lo que dice `09a` §4 ("construye el enlace a `/`"). La página lo
  aplica una sola vez (ajuste de estado durante el render, el patrón documentado por React, porque un
  `setState` dentro de un efecto lo prohíbe la regla `react-hooks/set-state-in-effect` del repo) y lo
  limpia con `router.replace("/", { scroll: false })` para que el mismo enlace funcione otra vez. Si la
  reserva no está en el snapshot de la página (llegó del portal después de cargarla) se recargan los 4
  listados una vez; si sigue sin aparecer, se limpia el parámetro.
- **Cadencia del sondeo: 30 s** (`PENDING_POLL_INTERVAL_MS`). Justificación: el badge existe para que
  una solicitud nueva del portal aparezca sin recargar; >1 min de latencia contradice "rápida y fluida"
  para un negocio que atiende en vivo. Coste: 2 req/min por pestaña abierta, sobre una query ya existente
  y acotada por tenant. Se pausa con la pestaña oculta, se dispara al volver a visible, y se detiene ante
  `401`/`403`. No se usa push (SSE/WebSocket) porque exigiría infraestructura/endpoint nuevos para un
  contador que basta a 30 s; se revisa si se alcanza el umbral de volumen de `09a` §11.4.
- **Calendario:** el renderizador de evento pasó de flecha inline en `components={{...}}` a componente de
  módulo con contexto. Una flecha inline cambia de identidad en cada render y React remonta todos los
  chips y sus HoverCards con cada repintado optimista (cerraría la tarjeta a mitad de la
  micro-confirmación). Esta es la parte más delicada del cambio.
- **Email en el portal:** validación de formato con el mismo patrón que `z.string().email()` de Zod 4.6.5
  del backend (`lib/email-format.ts`), copiado a mano: si el cliente fuera más permisivo, un valor
  aceptado por la UI y rechazado por la API produciría un `400` que el embudo interpreta como "tu horario
  es inválido" y devuelve al Paso 2 — un callejón sin salida para un campo opcional. No se importa `zod`
  para no meter su runtime en el bundle del portal móvil anónimo. Comprobado contra `z.string().email()`
  en 18 muestras: 0 discrepancias.

## 4. Desviaciones del blueprint (con motivo)

1. **Color de la micro-confirmación "Solicitud rechazada" (`09a` §5.3, §8.2).** El blueprint indica
   `--status-cancelled-foreground`; ese token es casi blanco (`oklch(0.98 0.01 25)`), pensado para texto
   SOBRE el relleno rojo. Como texto sin fondo sobre la tarjeta sería invisible. Se usa `--destructive`
   (`text-destructive`, ya el token del botón "Rechazar", `09a` §3; ~4,6:1 sobre la tarjeta). "Solicitud
   confirmada" sí usa `--status-confirmed-foreground` (verde oscuro, legible). Sin token nuevo.
2. **Objetivo del badge 24x24 px, no 20x20 (`09a` §4).** WCAG 2.5.8 (AA) fija 24x24 CSS px como mínimo
   para un enlace; se verificó `24x24` en navegador.
3. **Etiquetas de los botones.** Texto visible "Confirmar"/"Rechazar"/"Cancelar"/"Completar" (tabla de
   `09a` §5.2); nombre accesible "Confirmar solicitud"/"Rechazar solicitud"/"Cancelar cita"/"Completar
   cita" (`aria-label`, que CONTIENE el texto visible: WCAG 2.5.3). Así se cubre la distinción
   "Rechazar solicitud" / "Cancelar cita" que pidió el encargo sin cambiar la etiqueta visible del blueprint.
4. **Al aterrizar desde el badge se fuerza la vista Agenda** (`setView("agenda")`): `09a` §4 habla de
   "que aparezca en la Agenda"; si el operador estaba en Calendario el resalte no tendría dónde pintarse.
5. **Al rechazar, el "armado" no se dispara para `CONFIRMED -> CANCELLED`** (según `09a` §5.2/§11.3, queda
   fuera de alcance). Sin desviación, solo recordatorio.
6. **Micro-confirmación solo tras la respuesta OK.** `09a` §5.3/§5.4 mezcla "repintado inmediato" y
   "micro-confirmación tras el 2.º clic". Se separan: el badge/estado se repinta al instante (optimista),
   pero el texto "✓ Solicitud rechazada" solo aparece cuando el servidor confirma — nunca se afirma un éxito
   que aún no ocurrió (verificado: 0 apariciones con el `PATCH` aún en vuelo).
7. **Mensajes de error en español y fijos**, no el `message` del backend (que es inglés y puede citar el
   id de la reserva). El `409` relee `GET /api/bookings/:id` y dice el estado real: "Otra persona ya
   gestionó esta reserva: ahora figura como «Confirmada». No se aplicó tu cambio."
8. **Foco al armar:** va a "No, mantener" (la opción segura), no a "Sí, rechazar"; el blueprint no lo
   especificaba. Un doble `Enter` accidental cancela el armado en lugar de rechazar.

## 5. Verificación (salida exacta)

### 5.1 Estáticos

```
$ cd apps/web && npx tsc --noEmit
(sin salida)                                   exit=0

$ npm run lint:client
> core-reservas@0.1.0 lint:client
> npm run lint -w apps/web
> web@0.1.0 lint
> eslint
(sin salida)                                   exit=0

$ npm run build:client
▲ Next.js 16.3.5 (Turbopack)
  Running TypeScript ... Finished TypeScript
✓ Generating static pages using 9 workers (10/10)
Route (app)
┌ ƒ /            ├ ○ /_not-found   ├ ƒ /[slug]     ├ ƒ /clients
├ ○ /login       ├ ƒ /resources    ├ ƒ /services   ├ ƒ /settings   └ ƒ /team
                                               exit=0
```

`npx tsc --noEmit -p apps/web/tsconfig.json` desde la raíz: sin salida. Además: cero `any`, cero
`console.*`, cero colores literales en los archivos nuevos/tocados (revisado con `grep`).

### 5.2 Smoke de API con la MISMA request que hace la UI (vía `localhost:3000`, rewrite a `apps/api`)

Servidores levantados por mí (`npm run dev:server`, `npm run start -w apps/web` / `npm run dev:client`) y
apagados al terminar (`lsof -i :3000 -i :3001 -i :4000 -sTCP:LISTEN | wc -l` -> `0`). Tenant de prueba
`hito9b-smoke` con Operator `TENANT_ADMIN` creado por `PrismaClient` + `bcrypt` (sin imprimir secretos).

```
POST /api/public/tenants/hito9b-smoke/bookings  (con email, forma exacta de la UI)   -> 201 {"status":"PENDING"}
POST ... (sin la clave email)                                                        -> 201 {"status":"PENDING"}
POST ... ("email":"")  [lo que la UI NUNCA envía]                                    -> 400 VALIDATION_ERROR
   "Invalid request body: email: email must be a valid email address."

Postgres (docker exec core-reservas-db psql ...):
       name        | phoneNumber  |         email          | status
 Cliente Con Email | +34699111001 | con.email@example.test | PENDING
 Cliente Sin Email | +34699111002 | (NULL)                 | PENDING

GET /api/bookings?status=PENDING  (fetch del sidebar)  -> 200, 2 filas (createdAt distintos)
PATCH /api/bookings/<id> {"status":"CONFIRMED"}  (PENDING->CONFIRMED, User con email)  -> 200
PATCH /api/bookings/<id> {"status":"CANCELLED"}  (PENDING->CANCELLED, User sin email)  -> 200
```

Logs de `apps/api` tras los dos `PATCH` (sin PII; dirección de la cuenta Resend redactada):

```
[notification] Resend rejected booking-status-update (...) ... validation_error — You can only send
  testing emails to your own email address (...). To send emails to other recipients, please verify a
  domain at resend.com/domains, and change the `from` address to an email using this domain.
[notification] no email on file for tenantId=..., bookingId=... — skipping status-update email
```

**Estado real del email: NO entregado.** Resend sigue en sandbox sin dominio verificado (`09c` §6.3/§8):
con email guardado, el backend construye la plantilla y llama a Resend, que responde `403
validation_error`; sin email, omite el envío sin error. Nada de esta fase cambia eso. La cadena
"UI -> `User.email` en Postgres -> disparo del envío en `PENDING->CONFIRMED`/`CANCELLED`" está probada;
la entrega al buzón del cliente final NO, y sigue bloqueada por la verificación de dominio.

Conflicto `409` (dos variantes, ambas reales contra el backend):

```
PATCH B3 {"status":"CONFIRMED"} -> 200   |   PATCH B3 {"status":"CONFIRMED"} (2.ª vez) -> 409
  {"code":"CONFLICT","message":"Invalid status transition: 'CONFIRMED' -> 'CONFIRMED'."}
Carrera (2 PATCH simultáneos sobre B4): uno 200, el otro 409
  {"code":"CONFLICT","message":"Booking '<id>' is no longer in status 'PENDING' — another operator likely already acted on it."}
GET /api/bookings/<B4> -> status CANCELLED   (lo que la UI relee para mostrar el estado real)
```

### 5.3 Navegador real (Chromium headless vía Playwright, cliente de la caché de `npx`, FUERA del proyecto — cero dependencias añadidas al repo)

Scripts temporales en el scratchpad de la sesión (no quedan en el repo). Recorrido completo del
dashboard **47/47 PASS con `next start`** (build de producción) y **47/47 PASS con `next dev`**:

```
badge visible con conteo global 5 (no acotado al día)
badge href apunta a la MÁS ANTIGUA (P3, día+3)
badge sr-only: "5 solicitudes pendientes de confirmación. Ir a la más antigua."
badge target 24x24 (WCAG 2.5.8)
KPI renombrado "Pendientes de hoy" / "Pendientes de este día"
deep link desde /clients: tarjeta resaltada (ring estático), foco programático, param limpiado,
  fecha = día+3 ("lun, 21 sept"); highlight se retira en la 1.ª interacción manual (sin timer);
  2.º clic en el mismo badge vuelve a saltar
PENDING: Confirmar/Rechazar · CONFIRMED: Cancelar cita/Completar cita
armado: "¿Rechazar esta solicitud?" + "Sí, rechazar"/"No, mantener", "Confirmar" oculto,
  foco en "No, mantener"; "No, mantener" devuelve el foco a "Rechazar"; Escape revierte;
  auto-reversión a los 5 s; DB: 0 PATCH tras armar/desarmar
OPTIMISTA (PATCH retenido 1500 ms): con la petición en vuelo la tarjeta ya dice "Cancelada" y el badge
  baja 5 -> 4; la micro-confirmación NO aparece hasta la respuesta; después "✓ Solicitud rechazada" y
  desaparece sola (~1,5 s); DB = CANCELLED
500 simulado: intermedio "Confirmada"/badge 3 -> REVIERTE a "Pendiente"/badge 4, alerta
  "No se pudo actualizar la reserva. Se restauró su estado anterior; inténtalo de nuevo.", botones
  reactivados, DB sigue PENDING
409 simulado: revierte y relee: "Otra persona ya gestionó esta reserva: ahora figura como «Pendiente».
  No se aplicó tu cambio."
409 REAL: otro operador confirma fuera de banda; la tarjeta (aún PENDING) pulsa Confirmar -> el backend
  responde 409 -> la UI muestra "Confirmada" y avisa; badge = pendientes reales del servidor (3)
Calendario: HoverCard PENDING con Confirmar/Rechazar; mismo armado; tras "Sí, rechazar" el HoverCard
  se mantiene abierto con "Solicitud rechazada" aunque el ratón salga, y se cierra a ~1,2 s; chip
  repintado con var(--status-cancelled); DB = CANCELLED; Confirmar -> "Solicitud confirmada", DB =
  CONFIRMED; HoverCard de CONFIRMED sigue de solo lectura (0 botones); badge 1 con frase en singular
Cancelar cita (CONFIRMED->CANCELLED): 1 solo clic, sin armado, repinta a Cancelada; DB = CANCELLED
Polling: una PENDING creada fuera de banda aparece en el badge SIN recargar (12 s en esa ejecución)
Sidebar colapsado: el badge sigue visible como insignia superpuesta
Sin errores de consola/página (salvo los 500/409 provocados a propósito)
TOTAL 47  PASS 47  FAIL 0
```

Portal, **13/13 PASS** (móvil 390x844, `next start` y `next dev`): H2 "Casi listo — solo dos datos"
intacto; label EXACTO "Tu email (opcional)"; microcopy EXACTA "Te avisamos por aquí en cuanto {tenant.name}
confirme o no pueda con tu horario."; `type=email`, `autocomplete=email`, `inputmode=email`, sin
`required`; el botón se habilita con SOLO nombre + teléfono; email inválido -> error inline tras blur, el
POST no se envía y el foco va al campo; vacío -> POST SIN la clave `email` (claves enviadas: `name,
phoneNumber, resourceId, serviceId, startTime, website`) y `User.email` = `NULL` en Postgres; válido ->
POST con el email recortado y persistido en Postgres.

Capturas revisadas a mano (vista real): resalte del deep link, estado armado, HoverCard con
micro-confirmación, sidebar colapsado con insignia, Paso 3 con error de email.

## 6. NO verificado (declarado)

- **Entrega real de emails** (ver 5.2): bloqueada por Resend sandbox; no se afirma entregado.
- **Solo Chromium headless.** No se probó Safari/Firefox ni un dispositivo táctil real. Es relevante: el
  `HoverCard` de Radix ignora el táctil, así que las acciones del Calendario son solo de ratón (limitación
  documentada; la Agenda cubre táctil y teclado).
- **Lector de pantalla real** (VoiceOver/NVDA): se verificaron atributos (`aria-live`, `sr-only`,
  `aria-label` que contiene el texto visible, foco programático), no el anuncio real.
- **Modo oscuro:** la app no tiene conmutador de tema; los tokens `.dark` no se ejercitaron.
- **`prefers-reduced-motion`:** el `scrollIntoView` lo respeta por código; no se probó con la preferencia activa.
- **Volumen** (decenas de `PENDING` repartidas en muchos días): no se probó; `09a` §11.4-5 sigue siendo el
  criterio de revisión.
- **Varios Operators simultáneos reales:** el `409` se probó con un segundo cliente HTTP, no con dos
  navegadores.
- **Una sola pestaña de la app abierta:** no se probó el comportamiento de dos pestañas del mismo operador.

## 7. Riesgos y bloqueos abiertos

1. **[Riesgo real, backend] "Rechazar" sobre una tarjeta obsoleta puede cancelar una cita ya confirmada.**
   El compare-and-swap de `09c` compara contra el estado que el SERVIDOR leyó, no contra el que la UI vio.
   Si otro operador confirma una reserva y esta UI aún la muestra `PENDING`, "Rechazar" envía
   `{status:"CANCELLED"}`, que para el servidor es `CONFIRMED -> CANCELLED`: válido, se aplica, y (al no ser
   `PENDING -> CANCELLED`) no se envía email (razonado desde `booking.rules.ts`/`booking.service.ts`; NO reproducido en navegador). "Confirmar" sobre tarjeta obsoleta sí da `409` correcto (reproducido). La
   UI no puede cerrarlo sola sin un round-trip previo (que además seguiría siendo carrera). Recomendación:
   añadir a `PATCH /api/bookings/:id` un `expectedStatus` opcional (cambio de schema/servicio en `apps/api`,
   fuera del alcance de esta fase). Mitigación parcial hoy: el badge se sondea, pero la lista de la página
   `/` NO se sondea (solo se carga al montar).
2. **Sondeo solo del badge:** una solicitud nueva aparece en el badge en <=30 s pero no en la Agenda hasta
   que se pulsa el badge (recarga silenciosa de los 4 listados) o se recarga la página. Deliberado (no
   ampliar alcance); candidato a Hito 10 si el equipo lo echa en falta.
3. **`09b` línea 227:** Legal debía confirmar que un campo de email opcional no exige actualizar la política
   de privacidad. El copy de privacidad del Paso 3 ("Tu número solo lo verá {tenant.name}...") no se tocó ni
   cubre el email. Pendiente de Legal/Marketing antes de producción.
4. **Mismo `email` no editable desde el dashboard:** `PATCH /api/users/:id` lo acepta, pero ninguna
   pantalla lo edita ni lo muestra (fuera del alcance encargado).
5. **Rate limit del portal en pruebas:** 5 POST/10 min por IP (en memoria). Ejecutar el smoke del portal
   varias veces seguidas da `429`; se reinicia con el proceso de `apps/api`.

## 8. Datos residuales de prueba

Sin borrar nada (`CLAUDE.md` §4.1): quedan en `core-reservas-db` los tenants `hito9b-smoke`,
`hito9b-run2`, `hito9b-run3` (mismo nombre visible "Negocio Smoke B"), cada uno con un Operator, un
Resource, un Service y datos de prueba con dominios `example.test`. Eliminarlos requiere aprobación.

## 9. `git diff --stat`

```
 apps/web/CLAUDE.md                                 |  47 ++++
 apps/web/app/(dashboard)/booking-agenda-view.tsx   | 102 ++++---
 apps/web/app/(dashboard)/booking-calendar-view.tsx | 307 ++++++++++++++-------
 apps/web/app/(dashboard)/layout.tsx                |  13 +-
 apps/web/app/(dashboard)/page.tsx                  | 217 +++++++++++++--
 apps/web/app/(public)/[slug]/page.tsx              |   6 +
 apps/web/components/dashboard/sidebar.tsx          |  86 +++++-
 apps/web/components/public/step3-contact.tsx       |  52 +++-
 apps/web/lib/booking-lookups.ts                    |  48 ++++
 apps/web/types/booking.ts                          |  21 ++
 apps/web/types/public.ts                           |   6 +
 apps/web/types/user.ts                             |   7 +
 docs/architecture.md                               |  19 ++
 13 files changed, 741 insertions(+), 190 deletions(-)

 Archivos nuevos (sin seguimiento, no aparecen arriba):
 apps/web/components/dashboard/booking-transition-actions.tsx   (140 líneas)
 apps/web/hooks/use-armed-confirmation.ts                       ( 76)
 apps/web/hooks/use-booking-transition.ts                       ( 98)
 apps/web/lib/email-format.ts                                   ( 22)
 apps/web/lib/pending-bookings-context.tsx                      (145)
 docs/hitos/09d_fase_b_frontend.md                              (este documento)
```

## 10. Pendiente / fuera de alcance

- `expectedStatus` en `PATCH /api/bookings/:id` (riesgo 1) — backend.
- Verificar dominio en Resend para la entrega real de los emails de Fase A.
- Confirmación armada también para `CONFIRMED -> CANCELLED` si Diseño la pide (`09a` §11.3).
- Bandeja dedicada si el volumen supera ~15-20 `PENDING` simultáneas (`09a` §11.4).
- Revisión de Legal sobre el campo de email (riesgo 3) y `appsec-review` de este diff (no ejecutado).
- Mostrar/editar `User.email` en `/clients`.
