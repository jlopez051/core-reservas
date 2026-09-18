## CTO memo — hito9-blueprint-architecture (decisión de arquitectura, pre-implementación, CERO código)

**Alcance de esta revisión:** el founder quiere que, cuando el Operator confirme o rechace (`PATCH
/api/bookings/:id`) una reserva `PENDING`, el `User` (cliente final, identificado solo por teléfono)
reciba un email con el resultado. Esta es exactamente la brecha que `08c_fase3_marketing_strategy.md`
(sección 4, línea 199; sección 6, línea 234) ya señaló y que `cto-memo-hito8-fase4-email-provider.md`
trató deliberadamente como fast-follow, no como parte de la Fase 4. Hito 9 es ese fast-follow. Análisis
puro de arquitectura — cero código, cero instalación, cero cambio a `package.json` (`resend` ya está
disponible desde Fase 4).

---

### Finding / impacto de negocio

**Bloqueante de producto/datos, no de arquitectura: `User` no tiene ningún campo de email en
`prisma/schema.prisma`.** Verifiqué el modelo completo:

```prisma
model User {
  id          String   @id @default(uuid())
  tenantId    String
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
  name        String
  phoneNumber String
  createdAt   DateTime @default(now())
  bookings    Booking[]
  @@unique([tenantId, phoneNumber])
  @@index([tenantId])
}
```

Solo `name`/`phoneNumber`. Ningún email. Confirmé además que **ningún punto del sistema recolecta hoy
un email del cliente final**: `createPublicBookingSchema` (`apps/api/src/schemas/public-booking.schema.ts`)
acepta exactamente `{name, phoneNumber, resourceId, serviceId, startTime, website}` (`.strict()` —
cualquier campo extra se rechaza con `400`); `updateUserSchema` (`apps/api/src/schemas/user.schema.ts`)
solo acepta `{name}` (`.strict()` — un `email` en el body también se rechazaría con `400`). Y confirmé que
**no existe ningún módulo de bot de WhatsApp en el repo** (`grep -ril whatsapp apps/**/*.ts` solo
devuelve comentarios de documentación que mencionan un futuro bot, ningún código real) — así que tampoco
hay un canal alternativo ya construido para llegar al cliente final sin email.

Esto es el mismo patrón de hallazgo que ya reporté en la Fase 4 para `Tenant.contactEmail`, pero
ahora del lado del `User`, y es más restrictivo: `Tenant.contactEmail` era opcional evitarlo (se resolvió
enrutando a `Operator.email`, que sí existe). Aquí no hay ningún campo alternativo que rodear — `User` no
tiene NADA de contacto salvo `phoneNumber`, y el canal que sí encaja con ese dato (WhatsApp, la visión
declarada en la sección 1 de `/CLAUDE.md` raíz) no está construido. **El resto de este memo diseña la
arquitectura de disparo/plantilla/estado asumiendo que el founder aprueba añadir `User.email` — pero esa
aprobación es un prerrequisito de datos que debe resolverse antes de que developers escriba una sola
línea, no un detalle de implementación que se resuelva sobre la marcha.**

Con esa asunción explícita, contesto los 5 puntos del encargo:

**1. Punto de disparo exacto.** `apps/api/src/services/booking.service.ts`, método
`updateBookingStatus` (líneas 109-119), inmediatamente después de la llamada exitosa a
`bookingRepository.updateStatus(id, input.status)` (línea 118), mismo patrón `void
notificationService.sendXxx(...)` no bloqueante que `public-booking.service.ts` línea 145. **No hace
falta un punto de disparo compartido entre el flujo público y el interno**: son eventos distintos, con
receptores distintos, en servicios distintos que ya no se solapan hoy. `public-booking.service.ts` llama
a `bookingService.createBooking` (creación, notifica al `Operator`) pero **nunca** a
`bookingService.updateBookingStatus` — no existe ningún endpoint público de escritura de `status`; el
único caller de `updateBookingStatus` es `booking.controller.ts#updateBookingStatus`, que solo cuelga de
`PATCH /api/bookings/:id`, autenticado. Poner el disparo directamente en `booking.service.ts` es, por
tanto, el único punto natural — no una elección entre "duplicar" o "compartir", porque no hay nada que
compartir. Igual que Fase 4 puso su disparo en el servicio que posee la transición que dispara el email
(`public-booking.service.ts` posee la creación), Hito 9 lo pone en el servicio que posee esta transición
(`booking.service.ts` posee `updateBookingStatus`).

**2. Reutilización de Resend.** `resendClient` (`infrastructure/email/resend-client.ts`) se reutiliza
sin ningún cambio — ya es un singleton exportado, agnóstico de qué plantilla/destinatario se le pase.
Hacen falta **dos plantillas nuevas**, mismo patrón exacto que
`infrastructure/email/templates/new-booking-pending.template.ts`:
- `booking-confirmed.template.ts` — `renderBookingConfirmedEmail({tenantName, serviceName, customerName,
  startTime, timezone})`.
- `booking-cancelled.template.ts` — `renderBookingCancelledEmail({tenantName, serviceName, customerName,
  startTime, timezone})`.

Mismos campos de entrada que la plantilla de Fase 4 (nada nuevo que exponer), mismo layout de tabla +
estilos inline, mismo `formatBookingStartTime` (candidato a extraerse a un helper compartido en
`infrastructure/email/` ya que las tres plantillas lo necesitarían idéntico — pequeña oportunidad de
no-duplicación, no un requisito). **El escape HTML (`escapeHtml`) de `serviceName`/`customerName`/
`tenantName` sigue siendo obligatorio, y por la MISMA razón que en Fase 4, no por una nueva**: aunque el
disparo de Hito 9 vive detrás de un endpoint autenticado, los valores de `customer.name`/`service.name`
que se leen en este punto son los que quedaron guardados en la fila `User`/`Service` en el momento en que
se creó la reserva — y esa reserva, en el caso mayoritario esperado (el portal público), se creó vía
`POST /api/public/tenants/:slug/bookings`, **input no autenticado**, sin ninguna sanitización de
contenido HTML aplicada al guardar. La autenticación del `PATCH` protege quién puede disparar la
transición, no de dónde vino el dato que se va a interpolar en el HTML del email — el mismo `<img
src=x onerror=...>` en un `User.name` que Fase 4 ya documentó como riesgo sigue siendo explotable aquí si
se omite el escape, ahora contra el `User` en vez de contra el `Operator`.

**3. Máquina de estados.** `booking.rules.ts` **no necesita ningún cambio de transiciones** — Hito 9 no
introduce ningún estado ni arco nuevo, solo un efecto secundario (email) sobre arcos que ya existen
(`PENDING -> CONFIRMED`, `PENDING -> CANCELLED`). Pero sí detecté un caso borde real, ya existente hoy,
que Hito 9 convierte en un problema de negocio nuevo aunque el código de la máquina de estados en sí no
cambie: **el caso borde no es de transiciones inválidas — la máquina ya lo cubre perfectamente (`409
CONFLICT` si alguien intenta partir de un estado terminal o repetir una transición ya aplicada) — es una
condición de carrera de escritura no atómica entre dos Operators del mismo tenant actuando sobre el MISMO
booking `PENDING` casi simultáneamente.**

Verifiqué `booking.service.ts#updateBookingStatus` (líneas 109-119) y `booking.repository.ts#updateStatus`
(línea 71-73):

```ts
async updateBookingStatus(tenantId, id, input) {
  const current = await findOwnBookingOrThrow(tenantId, id);        // READ
  if (!isValidStatusTransition(current.status, input.status)) {     // CHECK (en memoria, contra la lectura)
    throw new ConflictError(...);
  }
  return bookingRepository.updateStatus(id, input.status);          // WRITE — sin condición WHERE sobre status
},
// repositorio:
updateStatus(id, status) {
  return prisma.booking.update({ where: { id }, data: { status } }); // incondicional, sin comparar status
}
```

No hay transacción ni comparación `WHERE status = <status leído>` en el `UPDATE` — es un read-then-write
clásico, sin compare-and-swap, análogo en naturaleza a la carrera ya aceptada por el founder en el
anti-solapes de `createBooking` (Hito 4), pero **nunca antes documentada para `updateStatus`** porque
hasta ahora una sobrescritura silenciosa de `status` no tenía ninguna consecuencia visible fuera de la
base de datos — el peor caso era "el dashboard del segundo Operator muestra un estado que ya cambió,
recarga y lo ve". **Hito 9 sube la apuesta**: ahora cada transición dispara un email cuyo contenido es una
afirmación textual permanente ("tu reserva ha sido CONFIRMADA" / "tu reserva ha sido CANCELADA") enviada
al cliente final. Secuencia concreta de fallo: Operator A hace `PATCH {status: CONFIRMED}` sobre un
booking `PENDING`, se valida y persiste. Antes de que A recargue, Operator B — que todavía tiene la vista
vieja con `status: PENDING` — hace `PATCH {status: CANCELLED}` sobre el mismo id. B's `findOwnBookingOrThrow`
puede correr en una ventana en la que su propia lectura todavía ve `PENDING` (o, peor, el propio Node.js
event loop intercala las dos requests sin que haga falta una ventana de milisegundos exacta — no hay nada
en el código que lo impida) y `isValidStatusTransition(PENDING, CANCELLED)` es `true` según la tabla
actual. El `UPDATE` de B sobrescribe el `status` a `CANCELLED` sin comprobar que ya no es `PENDING`. **El
`User` recibe dos emails contradictorios** ("confirmada" y luego "cancelada", o en el orden inverso según
qué request gana la carrera de I/O) y el estado final en base de datos coincide con uno de los dos emails,
pero no necesariamente con el último que el cliente leyó — sin ningún rastro de que hubo un conflicto,
ningún `409` se lanzó nunca porque cada request, vista aisladamente, validó una transición legal contra
su propia lectura.

Esto **no es un cambio de la tabla de transiciones** (sigue siendo la misma, firme, aprobada en Hito 4) —
es un cambio de disciplina de escritura: pasar de `UPDATE ... WHERE id = ?` a un compare-and-swap tipo
`UPDATE ... WHERE id = ? AND status = ?` (usando `prisma.booking.updateMany` con conteo de filas
afectadas; `count === 0` → `409 CONFLICT`, mismo código de error que ya se usa para una transición
inválida, mensaje distinguible: "la reserva ya no está en el estado esperado, probablemente otro Operator
actuó primero"). Es un cambio acotado a `booking.repository.ts#updateStatus` +
`booking.service.ts#updateBookingStatus`, sin tocar `booking.rules.ts` ni ningún endpoint/middleware de
seguridad.

**4. Superficie de seguridad/gate.** Confirmo la lectura del founder: **no toca autenticación,
encriptación ni middleware de seguridad (gate 4.3), y no expone ningún endpoint público nuevo (gate
4.4)**. El disparo vive dentro de `PATCH /api/bookings/:id`, que ya existe, ya está detrás de
`authenticate` + `authorize('TENANT_ADMIN', 'TENANT_STAFF')` (`booking.routes.ts` líneas 33-39), y el
email es una consecuencia interna de una transición ya autorizada — el cliente HTTP que llama al `PATCH`
nunca ve ni controla el envío del email, igual que en Fase 4. La corrección de compare-and-swap del punto
3 tampoco toca autenticación/encriptación/middleware — es lógica de acceso a datos en el repositorio, la
misma clase de cambio que la propia Fase 4 ya hizo sin disparar el gate 4.3. Dicho esto, **sí recomiendo
que el founder/CEO confirmen explícitamente que el compare-and-swap no requiere re-aprobación bajo el
aviso "firme" de `booking.rules.ts`** ("no añadir/relajar transiciones sin re-aprobación explícita") —
técnicamente no añade ni relaja ninguna transición, solo cierra una ventana de carrera en su aplicación,
pero prefiero señalarlo explícitamente en vez de asumir que el aviso no me alcanza.

**5. Riesgos residuales.** Ver la tabla de tradeoffs abajo — el principal ya está cubierto en el Finding
(bloqueante de `User.email`); el resto son de rollout, no de arquitectura.

---

### Options / tradeoffs

| Opción para el dato de contacto | Beneficio | Esfuerzo / coste operativo | Riesgo | Reversión |
|---|---|---|---|---|
| **(Recomendada) `User.email String?` nullable + recolectado opcionalmente en el portal público** | Cierra el bloqueante sin romper ningún `User`/`Booking` existente (columna nullable, backfill trivial: `NULL`); el flujo interno (`Operator` crea un `User` manualmente vía `POST /api/users`) puede añadirse igual de fácil | 1 migración (gate 4.1) + 1 campo opcional nuevo en `createPublicBookingSchema` (mismo endpoint, sin gate 4.4) + posible campo opcional nuevo en `updateUserSchema` para que un Operator lo añada/corrija a un `User` existente | Cobertura parcial: clientes que no den email (o hayan reservado antes de este hito) simplemente no reciben el email — debe tratarse como "no hay destinatario" (mismo patrón ya establecido en Fase 4 para "0 Operators TENANT_ADMIN", nunca un error) | Alta — columna nullable, sin dato obligatorio que migrar hacia atrás si se revierte |
| **`User.email` obligatorio desde ahora** | Garantiza 100% de cobertura para reservas nuevas | Rompe la UX ya aprobada y en producción del portal público (Fase 3) para cualquier cliente que prefiera no dar email; exige decidir qué pasa con las filas `User` existentes (todas quedarían sin valor válido) | Alto: cambia un contrato de producto ya cerrado y aprobado (Fase 3) sin que el founder lo haya pedido — fuera del encargo de este hito | Baja — revertir "obligatorio" a "opcional" después de haber forzado el dato en producción es más trabajo que empezar opcional |
| **Canal WhatsApp en vez de/además de email** | Coincide con la visión declarada de `/CLAUDE.md` raíz sección 1 y con el único dato que el `User` SÍ tiene hoy (`phoneNumber`), sin migración de schema | Requiere construir el bot de WhatsApp completo (sección 3 de `/CLAUDE.md` raíz: rate limiting, rechazo de multimedia, fallback a humano) — no existe ni una línea de este módulo hoy; es un hito propio, no un fast-follow de una tarde | Alto esfuerzo, fuera del alcance literal que el founder pidió para Hito 9 (pidió email explícitamente) | N/A — es una opción de producto distinta, no una variante reversible de esta |
| **No tocar `User`, mandar el email a `Operator.email` como "resumen" en vez de al cliente** | Cero migración, cero campo nuevo | No cumple el encargo del founder — el destinatario que pidió es el `User`, no el `Operator` (que ya recibe la notificación de Fase 4 sobre la creación) | Alto: resuelve un problema distinto al pedido | N/A |

---

### Recomendación

Proceder con **`User.email String?` nullable**, recolectado como **campo opcional** en el paso final del
portal público (Fase 3, `08e_fase3_frontend_implementation.md`) y editable opcionalmente por un Operator
vía `PATCH /api/users/:id`. Mantiene la reversibilidad más alta (columna nullable, sin dato forzado),
reutiliza el mismo endpoint público existente sin disparar el gate 4.4, y trata la ausencia de email
exactamente con el mismo patrón "no destinatario, no es error, se loguea y se sigue" que Fase 4 ya
estableció para `Operator` — consistencia de patrón, no un mecanismo nuevo que developers tenga que
inventar.

**Arquitectura a construir (una vez aprobado el dato):**

1. Migración `prisma/schema.prisma`: `User.email String?` (gate 4.1, aprobación explícita).
2. `createPublicBookingSchema`: `email: z.string().email().optional()` (mismo endpoint existente, sin
   gate 4.4); `findOrCreatePublicUser`/`UserCreateData` propagan el valor si viene.
3. `updateUserSchema`: añadir `email` opcional al objeto ya `.strict()` (Operator puede añadir/corregir
   el email de un `User` existente) — decisión de developers si se separa en su propio `PATCH` o se suma
   al ya existente; no cambia el análisis de seguridad de este memo en ningún caso.
4. `booking.service.ts#updateBookingStatus`: tras el `updateStatus` exitoso (y tras aplicar el
   compare-and-swap del punto 3 del Finding), disparo `void notificationService.sendBookingStatusUpdateNotification({...})`
   no bloqueante, **solo si `current.status === PENDING`** (es decir, solo para el arco "Operator confirma
   o rechaza una reserva pendiente" que el founder pidió explícitamente — NO para `CONFIRMED ->
   CANCELLED` ni `CONFIRMED -> COMPLETED`, que son transiciones distintas, fuera de la redacción literal
   del encargo; señalar esta acotación de alcance al founder, ver "Founder decision needed").
5. `notification.service.ts`: nueva función `sendBookingStatusUpdateNotification` (mismo módulo,
   patrón idéntico a `sendNewBookingPendingNotification` — try/catch total, nunca relanza, log sin PII,
   "sin `user.email`" tratado igual que "sin `Operator` `TENANT_ADMIN`": se loguea y se sigue), que elige
   `renderBookingConfirmedEmail` o `renderBookingCancelledEmail` según `input.status`.
6. Dos plantillas nuevas en `infrastructure/email/templates/` (ver punto 2 del Finding), con el mismo
   escape HTML obligatorio.
7. `booking.repository.ts#updateStatus`: compare-and-swap (`updateMany` con `WHERE id AND status`,
   `count === 0` → `409`) — ver punto 3 del Finding.

**No se construye en este hito** (a menos que el founder lo pida explícitamente): notificación en
`CONFIRMED -> CANCELLED`/`CONFIRMED -> COMPLETED`; reintentos o cola de envío; theming por `Tenant`;
canal WhatsApp.

---

### Authority / scope

Arquitectura pura — no toca autenticación, encriptación ni middleware de seguridad existente (gate 4.3:
NO aplica); no expone ningún endpoint público nuevo, el `PATCH` ya existe y ya está autenticado (gate
4.4: NO aplica). **Sí requiere dos aprobaciones separadas bajo el gate 4.1** de `/CLAUDE.md` raíz: (a) la
migración `User.email` en sí, y (b) — si el founder acepta el fix de carrera del punto 3 — ninguna
migración adicional (es lógica de aplicación, no de esquema), pero sí un cambio de comportamiento sobre
un mecanismo firme y aprobado (`booking.rules.ts`/`updateBookingStatus`) que recomiendo confirmar
explícitamente antes de que developers lo implemente, aunque no cae bajo la letra literal de ningún gate
de la sección 4. Ninguna dependencia npm nueva (`resend` ya instalado desde Fase 4, gate 4.2 no aplica).

### Work product

- Este memo: `docs/hitos/cto-memo-hito9-blueprint-architecture.md`.
- Fuentes revisadas (sin modificar): `apps/api/src/validation/booking.rules.ts`,
  `apps/api/src/controllers/booking.controller.ts`, `apps/api/src/services/booking.service.ts`,
  `apps/api/src/repositories/booking.repository.ts`, `apps/api/src/routes/booking.routes.ts`,
  `apps/api/src/services/notification.service.ts`, `apps/api/src/services/public-booking.service.ts`,
  `apps/api/src/infrastructure/email/resend-client.ts`,
  `apps/api/src/infrastructure/email/templates/new-booking-pending.template.ts`,
  `apps/api/src/schemas/public-booking.schema.ts`, `apps/api/src/schemas/user.schema.ts`,
  `prisma/schema.prisma` (modelos `User`, `Tenant`, `Booking`, `Operator`), `apps/api/CLAUDE.md`,
  `docs/hitos/08f_fase4_email_notification.md`, `docs/hitos/cto-memo-hito8-fase4-email-provider.md`,
  `docs/hitos/08c_fase3_marketing_strategy.md` (secciones 4 y 6).

### Evidence

| Check | Estado | Método | Resultado |
|---|---|---|---|
| `User` no tiene ningún campo de email en el schema actual | PASS (hallazgo confirmado) | Lectura directa de `prisma/schema.prisma`, modelo `User` | Solo `name`/`phoneNumber`; ningún campo de contacto adicional |
| Ningún flujo existente recolecta email del cliente final | PASS (hallazgo confirmado) | Lectura de `createPublicBookingSchema` y `updateUserSchema` | Ambos `.strict()`, ninguno acepta `email` hoy |
| No existe módulo de bot de WhatsApp en el repo | PASS (hallazgo confirmado) | `grep -ril whatsapp apps/**/*.ts` | Solo referencias de documentación a un futuro bot; cero código real |
| `updateBookingStatus` no usa el flujo público, no hace falta punto de disparo compartido | PASS | Lectura de `public-booking.service.ts` completo — único caller de `bookingService.createBooking`, nunca de `updateBookingStatus` | Confirmado: `updateBookingStatus` solo se invoca desde `booking.controller.ts`, colgado de `PATCH /api/bookings/:id` |
| `updateStatus` no es atómico frente al `status` leído (condición de carrera entre dos Operators) | PASS (hallazgo confirmado) | Lectura de `booking.service.ts` líneas 109-119 y `booking.repository.ts` líneas 71-73 | `prisma.booking.update({where:{id}, data:{status}})` sin `WHERE status = <leído>` ni transacción |
| `PATCH /api/bookings/:id` ya está autenticado, ningún endpoint público nuevo | PASS | Lectura de `booking.routes.ts` líneas 33-39 | `authenticate` + `authorize('TENANT_ADMIN','TENANT_STAFF')` ya presentes |
| Escape HTML de datos con origen en input público no autenticado sigue siendo obligatorio aquí | PASS (razonamiento, no ejecución) | Trazado del origen de `customer.name`/`service.name` hasta `POST /api/public/tenants/:slug/bookings` | Mismo vector que Fase 4 ya documentó, ahora aplicable al `User` en vez del `Operator` |
| Código real (migración, plantillas, compare-and-swap) | NOT RUN | — | Fuera de alcance de esta tarea (mandato explícito: cero código) |

### Tradeoffs / residual risks

- El bloqueante de `User.email` no se resuelve en este memo — queda como pregunta de producto/datos para
  el founder, con impacto directo en si Hito 9 puede siquiera empezar a construirse.
- Con email opcional, la cobertura real del hito depende de cuántos clientes lo rellenen — no hay forma
  de notificar retroactivamente a `User`s ya creados sin email salvo que un Operator lo añada a mano vía
  `PATCH /api/users/:id`; no propongo un backfill automático (no hay fuente de verdad externa de la que
  sacar el email de un `User` existente).
- El fix de compare-and-swap del punto 3 cierra la sobrescritura silenciosa, pero no informa al Operator
  "perdedor" de la carrera de por qué su `PATCH` fue rechazado más allá del `409` genérico — aceptable
  para este MVP (mismo nivel de UX que el resto de conflictos `409` ya existentes), pero lo señalo como
  superficie de mejora de UX, no de seguridad.
- No se ha verificado en runtime real (sin Postgres/servidor arrancado durante esta revisión, mandato de
  cero código) que el `updateMany` propuesto se comporte como se describe — es diseño, no una prueba
  ejecutada; developers debe validarlo contra Postgres real al implementar, mismo patrón de verificación
  manual que Hitos 2-5.
- Si el founder prefiere NO añadir `User.email` y esperar al bot de WhatsApp real, Hito 9 tal como está
  redactado hoy (email) queda bloqueado indefinidamente — recomiendo que esa decisión se tome explícita y
  pronto, no por omisión.

### CEO handoff

Registrar en el tracker la tarea `hito9-status-notification-blueprint` (departamento `developers`,
`dependsOn: ["hito8-fase4-email-notification"]`), con acceptance poblado con: (a) la aprobación explícita
del founder sobre `User.email` nullable ANTES de que developers escriba código (bloqueante de datos, no
de arquitectura); (b) los 7 puntos de la "Arquitectura a construir" de este memo; (c) la acotación de
alcance a solo `PENDING -> CONFIRMED`/`PENDING -> CANCELLED` (no a `CONFIRMED -> CANCELLED`/`CONFIRMED ->
COMPLETED`) hasta que el founder confirme si quiere ampliarlo; (d) el compare-and-swap de
`updateStatus` como criterio técnico de aceptación, con su propia confirmación de si requiere "Aprobado"
explícito bajo el aviso firme de `booking.rules.ts` (ver Authority/scope).

### Founder decision needed

Tres aprobaciones explícitas, no bloqueantes entre sí salvo la primera:

1. **Bloqueante real — dato de contacto:** ¿Apruebas añadir `User.email String?` (nullable, columna
   nueva) vía migración (gate 4.1), recolectado como campo OPCIONAL en el portal público? Sin esta
   aprobación, Hito 9 no puede construirse tal como está pedido (ver Finding).
2. **Alcance de las transiciones que disparan email:** ¿Confirmas que el email va SOLO para `PENDING ->
   CONFIRMED` y `PENDING -> CANCELLED` (lo que pediste literalmente — "confirma o rechaza una reserva
   PENDING"), dejando `CONFIRMED -> CANCELLED`/`CONFIRMED -> COMPLETED` fuera de este hito?
3. **Corrección de la condición de carrera (`updateStatus` compare-and-swap):** ¿Apruebas que developers
   la implemente como parte de este mismo hito (recomendado, dado que Hito 9 es lo que convierte esa
   carrera en un problema visible para el cliente final), o prefieres tratarla como una tarea separada?
