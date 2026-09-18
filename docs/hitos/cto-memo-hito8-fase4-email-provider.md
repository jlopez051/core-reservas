## CTO memo — hito8-fase4-email-provider (decisión técnica, pre-implementación)

**Alcance de esta revisión:** selección de proveedor de email transaccional para la Fase 4 del Hito 8
(notificación mínima por email). Análisis técnico puro — cero código, cero instalación, cero cambio a
`package.json`, tal como manda la sección 4.2 de `/CLAUDE.md` raíz para esta fase previa.

**Alcance aprobado de la Fase 4 (confirmado por el founder al arrancar el Hito 8):** cuando un cliente
final crea un `Booking` público (`POST /api/public/tenants/:slug/bookings`, Fase 2, estado inicial
siempre `PENDING`), el sistema envía un email al Operator/negocio (`Tenant`) avisando de la nueva
solicitud pendiente. **No** incluye notificar al cliente final cuando el Operator confirma/cancela — esa
es la brecha de confianza que `08c_fase3_marketing_strategy.md` (sección 4, línea 199; sección 6, línea
234) identifica como la más grande del flujo actual, pero el founder la trató explícitamente como
fast-follow, no como parte de esta decisión. La menciono para que quede registrado que ambas piezas están
relacionadas pero no son la misma pieza — no reabro el alcance de 08c aquí.

---

### Finding / impacto de negocio

**Los tres proveedores integran igual de fácil en el runtime; difieren en dónde meten fricción antes de
que el sistema pueda mandar el primer email real.** Verifiqué el punto de disparo real: `apps/api/src/services/public-booking.service.ts`,
función `createPublicBooking` (líneas 76-129), que hoy termina en `return { status: booking.status }`
justo después de `await bookingService.createBooking(...)` (línea 120). Cualquiera de los tres SDKs se
llama igual de simple ahí — una llamada async, sin `await` bloqueante, con `.catch()` interno — así que la
resiliencia (punto 4 del encargo) no distingue a los proveedores entre sí. Lo que sí distingue es el coste
de arrancar:

1. **Resend** — SDK oficial TypeScript-first (`resend` en npm), tipos incluidos sin paquete `@types`
   aparte. Setup: una API key, verificación de dominio propio por 2-3 registros DNS (SPF/DKIM vía
   dashboard, activos en minutos-horas). Tiempo estimado de integración de un único tipo de email: bajo
   (una función, una plantilla, una env var).
2. **SendGrid** — SDK oficial (`@sendgrid/mail`), tipado vía `@types/sendgrid`/tipos incluidos según
   versión, mismo patrón de API key. Verificación de dominio (Sender Authentication) también por registros
   DNS, wizard algo más largo que el de Resend pero de complejidad comparable. Integración: comparable a
   Resend en esfuerzo.
3. **AWS SES** — SDK oficial (`@aws-sdk/client-ses`, v3) o SMTP vía `nodemailer`. Requiere credenciales
   IAM (access key + secret, o rol) en vez de una sola API key de propósito único, y **toda cuenta nueva
   arranca en "sandbox mode": máximo 200 emails/día y solo a direcciones verificadas manualmente una por
   una** — no puede mandar a un email de `Operator` real hasta salir de sandbox, lo cual requiere abrir un
   caso de soporte en AWS y esperar revisión manual (no instantáneo, normalmente horas-días). Confirmé
   además que **este proyecto no tiene hoy ninguna cuenta ni footprint de AWS**: `docker-compose.yml` solo
   define el servicio `db` (Postgres local), y no encontré ninguna mención a AWS/IAM en `docs/architecture.md`
   ni en ningún doc de hito. Elegir SES sería introducir una cuenta cloud nueva, un modelo de credenciales
   nuevo (IAM, no solo un `.env`) y un paso de aprobación externo a este repo, solo para mandar un tipo de
   email.

**Hallazgo adicional fuera del alcance de "qué proveedor", pero directamente relevante para "qué se
construye":** verifiqué `prisma/schema.prisma` — el modelo `Tenant` **no tiene ningún campo de email de
contacto propio**. El único `email` relacionado es `Operator.email` (credencial de login, único por
`(tenantId, email)`, puede haber varios `Operator` por `Tenant` con roles `TENANT_ADMIN`/`TENANT_STAFF`).
Esto significa que "enviar al Operator/negocio" no es una operación trivial de "leer `tenant.email`" —
developers tendrá que decidir y el founder confirmar si el destinatario es "todos los `Operator` con
`role: TENANT_ADMIN` e `isActive: true` de ese tenant" (sin cambio de esquema) o si se añade un campo nuevo
`Tenant.contactEmail` (con migración, lo cual dispara el approval gate de la sección 4.1 de `/CLAUDE.md`
raíz, además del gate de dependencias de la sección 4.2 que ya cubre este memo). Lo señalo aquí porque
cambia el alcance real de "qué se construye" en la Fase 4, no porque cambie la elección de proveedor.

---

### Options / tradeoffs

| | Resend | SendGrid | AWS SES |
|---|---|---|---|
| **Integración** | SDK TS-first, 1 API key, DNS en minutos | SDK oficial, 1 API key, DNS algo más largo | SDK + credenciales IAM, sandbox de aprobación manual antes de poder mandar a destinatarios reales |
| **Coste MVP** | Free: 3.000 emails/mes, 100/día — cubre con margen amplio el volumen bajo e impredecible de un SaaS multi-tenant en fase temprana, sin tocar facturación | Ya no existe plan gratuito permanente (retirado 2025) — solo trial de 60 días a 100/día; pasado ese plazo, mínimo $19.95/mes para 100k aunque el uso real sea casi cero | Sin piso mensual en el modelo clásico à la carte ($0.10/1.000 emails, el más barato de los tres a cualquier volumen); sin plan gratuito recurrente real más allá de créditos promocionales de cuenta nueva |
| **Entregabilidad** | SPF/DKIM self-service, sin gate de aprobación para mandar a destinatarios reales desde el día 1 | Igual que Resend, self-service | Igual capacidad técnica de SPF/DKIM (Easy DKIM), pero bloqueada por el sandbox hasta que AWS apruebe salir de él |
| **Ajuste arquitectura** | Llamada async no bloqueante, tipos TS nativos — encaja igual de bien que los otros dos en el patrón `services/` + no-`await`-bloqueante | Igual de bien que Resend en el patrón de llamada | Igual de bien en el patrón de llamada; el SDK v3 de AWS es más pesado de superficie (cliente + comandos) que una llamada `resend.emails.send()`/`sgMail.send()` de una línea |
| **Secretos** | 1 API key de propósito único (solo enviar email) en `.env` | 1 API key de propósito único en `.env` | Credenciales IAM — clase de secreto más amplia; se puede acotar con una política IAM restringida a `ses:SendEmail`, pero ese acotamiento es trabajo de setup adicional y una superficie más donde equivocarse (política demasiado permisiva) |

---

### Recomendación

**Resend, dependencia npm exacta `resend`.**

Razón de negocio: el founder describió el perfil de este SaaS como "volumen bajo, impredecible, crece con
cada Tenant nuevo" — exactamente el perfil que el tier gratuito de Resend (3.000/mes, 100/día) cubre sin
fricción de facturación desde el día 1, y sin necesidad de abrir ninguna cuenta cloud nueva en un
proyecto que hoy no tiene ninguna (Postgres corre local vía `docker-compose.yml`, sin AWS en ningún punto
de la topología actual). SendGrid pierde aquí porque ya no ofrece un tier gratuito permanente: forzaría un
compromiso de pago recurrente (mínimo ~$20/mes) antes de que la Fase 4 haya demostrado ningún volumen real,
lo cual no encaja con "impredecible" ni con una fase de MVP de un solo tipo de email. AWS SES es la opción
más barata por email a escala y merece revisitarse más adelante si el volumen crece a cientos de miles de
emails/mes repartidos entre muchos tenants — pero el coste de entrada (cuenta AWS nueva, credenciales IAM,
sandbox con aprobación manual antes de poder mandar a un `Operator` real) es una fricción desproporcionada
para un MVP de un único tipo de notificación. Es la elección correcta para la Fase 4 tal como está acotada
hoy, no para siempre.

**Estimación honesta de alcance:**

Se construye:
- Instalación de `resend` en `apps/api/package.json` (bajo aprobación explícita, gate 4.2).
- Un módulo de servicio nuevo (p.ej. `services/notification.service.ts` o `infrastructure/email/` según
  convención que developers confirme con Clean Architecture del proyecto) con una única función,
  `sendNewBookingPendingNotification`, para un único tipo de email (texto plano o HTML mínimo genérico, sin
  theming por `Tenant`).
- Llamada no bloqueante desde `public-booking.service.ts` tras el `bookingService.createBooking` exitoso
  (línea 120 actual), con captura de error interna (`console.error` sin PII en texto plano — reutilizando
  `utils/pii.ts#maskPhoneNumber` como ya hace el resto del archivo) que nunca relanza ni afecta la respuesta
  HTTP.
- `RESEND_API_KEY` nueva en `.env.example` como placeholder, nunca en logs.

No se construye en esta fase:
- Notificación al cliente final cuando el Operator confirma/cancela (fast-follow ya identificado, `08c`
  sección 6).
- Reintentos automáticos o cola de envío — un único intento best-effort.
- Plantillas HTML con marca/colores por `Tenant`.
- Tracking de aperturas/clics, manejo de webhooks de bounce/complaint.
- La decisión de "a qué email exacto se manda" (Operator `TENANT_ADMIN` vs. campo nuevo
  `Tenant.contactEmail`) — ver hallazgo arriba, bloqueante de producto/datos previo a escribir código, no
  resuelta por este memo.

---

### Authority / scope

Decisión puramente técnica de selección de proveedor — no toca autenticación, encriptación ni middleware de
seguridad existente. Sí introduce una dependencia npm nueva (gate 4.2, cubierto por este memo) y,
condicionalmente, podría requerir una migración de esquema si se opta por `Tenant.contactEmail` (gate 4.1,
NO cubierto por este memo — decisión de producto/datos separada que developers debe traer de vuelta si
aplica). Ningún endpoint público nuevo — el disparo vive dentro del flujo ya existente de
`POST /api/public/tenants/:slug/bookings`.

### Work product

- Este memo: `docs/hitos/cto-memo-hito8-fase4-email-provider.md`.
- Fuentes revisadas (sin modificar): `apps/api/src/services/public-booking.service.ts`,
  `apps/api/package.json`, `prisma/schema.prisma` (modelos `Tenant` y `Operator`), `.env.example`,
  `docker-compose.yml`, `apps/api/CLAUDE.md`, `docs/hitos/08c_fase3_marketing_strategy.md` (secciones 4 y
  6), `docs/hitos/08e_fase3_frontend_implementation.md`, `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`
  (formato de referencia), páginas oficiales de pricing de Resend/SendGrid/AWS SES (vía fetch/búsqueda web,
  septiembre 2026).

### Evidence

| Check | Estado | Método | Resultado |
|---|---|---|---|
| Punto de disparo real del email es no bloqueante y post-creación de `Booking` | PASS | Lectura directa de `public-booking.service.ts` líneas 76-129 | `createPublicBooking` retorna justo tras `bookingService.createBooking`; hay un solo punto de inserción limpio |
| `Tenant` no tiene campo de email de contacto propio | PASS (hallazgo confirmado) | Lectura de `prisma/schema.prisma`, modelos `Tenant`/`Operator` | Solo `Operator.email` existe, único por `(tenantId, email)`; ningún campo de contacto a nivel `Tenant` |
| Proyecto sin footprint AWS existente | PASS | Lectura de `docker-compose.yml` + `grep` de "aws" en `docs/` | Único servicio es Postgres local; sin mención de AWS en `docs/architecture.md` ni en hitos |
| Resend: tier gratuito 3.000/mes, 100/día; planes desde $20/mes (50k) | PASS | WebFetch a `resend.com/pricing`, septiembre 2026 | Confirmado |
| SendGrid: sin plan gratuito permanente, solo trial de 60 días a 100/día; planes desde ~$19.95/mes (100k) | PASS | WebSearch, septiembre 2026 (fuentes de terceros, no la página oficial directamente — ver nota abajo) | Consistente entre múltiples fuentes independientes |
| AWS SES: sandbox 200/día a destinatarios verificados; $0.10/1.000 en modelo clásico; sin tier gratuito recurrente real | PASS | WebSearch, septiembre 2026 | Consistente entre múltiples fuentes independientes |
| Código de integración real (`resend`, servicio de notificación, llamada no bloqueante) | NOT RUN | — | Fuera de alcance de esta tarea (mandato explícito: cero código, cero instalación) |

**Nota de evidencia:** la página oficial de SendGrid (`sendgrid.com/pricing` → redirige a `twilio.com/en-us/sendgrid`
→ redirige de vuelta a `sendgrid.com/pricing/`) no se pudo leer directamente por un bucle de redirección
del fetch automatizado; el dato de "sin plan gratuito permanente desde 2025" se apoya en búsqueda web con
varias fuentes de terceros coincidentes, no en la página oficial en vivo. Si esta cifra es material para la
decisión del founder, recomiendo que developers la reverifique manualmente contra `sendgrid.com/pricing`
antes de firmar el approval gate — no cambia mi recomendación (Resend gana igual en el resto de criterios),
pero prefiero declarar la limitación de evidencia en vez de presentarla como verificación de primera mano.

### Tradeoffs / residual risks

- El tier gratuito de Resend (3.000/mes) es generoso para el MVP, pero no ilimitado: si el número de
  Tenants activos crece rápido y cada uno genera muchas solicitudes `PENDING`, puede acercarse al límite
  antes de lo esperado — no es un riesgo de esta decisión, es una alarma operativa a vigilar (fácil de
  monitorizar por el dashboard de Resend, sin acción de código).
- Esta decisión no resuelve el destinatario exacto del email (`Operator` `TENANT_ADMIN` vs. campo nuevo
  `Tenant.contactEmail`) — queda como bloqueante de producto/datos previo a implementación, con impacto
  directo en si hace falta un segundo approval gate (4.1, migración) además de este (4.2, dependencia).
- No se ha verificado en código real que la librería `resend` no introduzca transitivamente ninguna
  dependencia problemática (licencia, tamaño, vulnerabilidad conocida) — eso es evidencia que
  `appsec-review`/`skill-vetting` deben producir en el momento de la instalación real, no algo que este
  memo de selección de proveedor pueda cubrir sin instalar nada.
- Dato de pricing de SendGrid apoyado en fuentes secundarias, no en la página oficial (ver nota de
  evidencia arriba) — riesgo bajo dado que no cambia la recomendación, pero declarado por transparencia.

### CEO handoff

Registrar en el tracker la tarea `hito8-fase4-email-notification` (departamento `developers`, `dependsOn:
["hito8-fase2-public-booking-write"]`), con acceptance poblado con: (a) la dependencia exacta `resend`
sujeta al "Aprobado" explícito del founder antes de `npm install` (gate 4.2), (b) el punto de inserción no
bloqueante en `public-booking.service.ts` documentado arriba, (c) el bloqueante de destinatario
(`Operator TENANT_ADMIN` vs. `Tenant.contactEmail` nuevo) resuelto con el founder ANTES de que developers
escriba código — y si se opta por el campo nuevo, ese cambio de esquema necesita su propio "Aprobado" bajo
el gate 4.1, separado de este memo.

### Founder decision needed

Dos aprobaciones explícitas, independientes entre sí:

1. **Proveedor + dependencia nueva:** ¿Apruebas Resend y la instalación de `resend` en
   `apps/api/package.json` (gate 4.2 de `/CLAUDE.md` raíz)?
2. **Destinatario del email** (puede resolverse en paralelo, no bloquea la aprobación #1): ¿el email va a
   todos los `Operator` activos con `role: TENANT_ADMIN` del tenant (sin cambio de esquema), o prefieres un
   campo `Tenant.contactEmail` dedicado (requiere migración, gate 4.1 aparte)?
