Documento de Cierre: Hito 8, Fase 4 - Notificación mínima por email al crear una reserva pública
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 8, Fase 4 (notificación por email de `Booking` `PENDING` a los `Operator` `TENANT_ADMIN`)
Estado: Implementado y verificado contra Postgres real y contra la API real de Resend (incluyendo, a mitad
de la verificación, una `RESEND_API_KEY` real aportada en vivo — ver sección 6). **No se hizo commit** (fuera
de alcance del departamento `developers`, exclusivo del CEO/tracker).

## 1. Resumen del Hito

Cuando un cliente final crea un `Booking` público (`POST /api/public/tenants/:slug/bookings`, Fase 2), el
sistema ahora envía, de forma no bloqueante y best-effort, un email a todos los `Operator` activos
(`isActive: true`) con `role: TENANT_ADMIN` del `tenantId` de esa reserva, avisando de la nueva solicitud
`PENDING`. Implementa exactamente el diseño aprobado por el founder el 2026-09-18 sobre
`docs/hitos/cto-memo-hito8-fase4-email-provider.md`: proveedor Resend (dependencia npm `resend`, gate 4.2),
destinatario = `Operator` `TENANT_ADMIN` activos (sin migración de esquema), plantilla HTML limpia con
`Service.name` / `startTime` (formateado en `Tenant.timezone`) / `User.name`.

Cero endpoints públicos nuevos. Cero cambios de lógica de negocio en `booking.service.ts`/`tenant.service.ts`
(no se tocó ninguna línea de ninguno de los dos). Cero cambios en `apps/web`. Cero reintentos/cola. Cero
notificación al cliente final. Cero cambio de `prisma/schema.prisma`.

## 2. Cambios de esquema

Ninguno. El destinatario se resuelve leyendo `Operator` (modelo ya existente) filtrado por
`tenantId`/`role`/`isActive` — no fue necesario tocar `prisma/schema.prisma` ni ejecutar
`npx prisma migrate dev`, por lo que el gate de aprobación de la sección 4.1 de `CLAUDE.md` raíz no aplicó
(el gate que sí aplicó fue el 4.2, dependencia nueva — aprobado explícitamente por el founder, ver el CTO
memo, sección "Founder decision needed").

## 3. Dependencia nueva

`resend@^6.28.1` (resuelto `6.28.1`) instalada en `apps/api/package.json` bajo la aprobación explícita del
founder (2026-09-18, gate 4.2). `npm install --workspace=apps/api` añadió 5 paquetes en total (SDK +
dependencias transitivas). `npm audit` reporta 3 vulnerabilidades "high" en el workspace, las tres
preexistentes en la cadena `prisma`/`@prisma/config`/`deepmerge-ts` (herramientas de desarrollo, no
`resend` ni ninguna de sus dependencias) — no introducidas por este cambio, confirmado comparando
`npm ls resend` (una sola entrada, sin conflictos) contra el detalle de `npm audit --json`.

## 4. Backend implementado (`apps/api/src`)

### Archivos nuevos

- `infrastructure/email/resend-client.ts` — único módulo autorizado a importar el paquete `resend`
  (mismo patrón que `repositories/prisma-client.ts` para `@prisma/client`). Exporta el singleton
  `resendClient = new Resend(process.env.RESEND_API_KEY ?? "")`. Deliberadamente no lanza si la env var
  falta: un `RESEND_API_KEY` ausente/placeholder no debe impedir que el servidor arranque, solo hace que
  cualquier intento de envío falle en el momento del `send()` (con un error de autenticación) — ese fallo lo
  captura `notification.service.ts`.
- `infrastructure/email/templates/new-booking-pending.template.ts` — `renderNewBookingPendingEmail(data)`,
  puro (sin I/O), devuelve `{subject, html}`. HTML con layout de tabla + estilos inline (el único subconjunto
  que renderiza de forma consistente en Gmail/Outlook/Apple Mail), sin branding por `Tenant` (colores/logo) —
  deliberadamente fuera de alcance de esta fase, ver el CTO memo, "No se construye en esta fase". Escapa HTML
  (`escapeHtml`) en `serviceName`/`customerName`/`tenantName` antes de inyectarlos: `customerName` en
  particular viene, en última instancia, de input público no autenticado (el body de
  `POST .../bookings`), así que esto no es "teatro defensivo" — sin escapar, un nombre de cliente como
  `<img src=x onerror=...>` se interpretaría como markup en el cliente de email del `Operator`. Formatea
  `startTime` con `Intl.DateTimeFormat("es-ES", {timeZone: tenant.timezone, dateStyle:"full",
  timeStyle:"short"})`, con fallback al ISO string si `timezone` resultara ser un nombre IANA inválido (campo
  libre en el schema, no validado contra la base IANA).
- `services/notification.service.ts` — `notificationService.sendNewBookingPendingNotification(input)`.
  Orquesta: `operatorRepository.findMany({tenantId, role: TENANT_ADMIN, isActive: true})` → si no hay
  destinatarios, loguea (sin PII) y retorna sin error → si hay, renderiza la plantilla y llama
  `resendClient.emails.send(...)` → captura tanto el `{error}` que el SDK de Resend devuelve (no lanza en el
  caso normal de rechazo de la API) como cualquier excepción inesperada (`try/catch` exterior) — **nunca
  relanza**. Todo log de error incluye únicamente `tenantId`/`bookingId` (identificadores, no PII) y
  `error.name`/`error.message` de Resend — nunca `RESEND_API_KEY`, nunca el teléfono ni el nombre completo
  del cliente en el mensaje de log (si en el futuro hiciera falta loguear el teléfono, usar
  `utils/pii.ts#maskPhoneNumber`, ya existente — no fue necesario en esta implementación porque ningún log
  de este módulo incluye el teléfono).

### Archivos editados (puntuales, ambos aditivos)

- `repositories/operator.repository.ts` — `FindManyOperatorOptions` gana dos filtros opcionales, `role` e
  `isActive`, mismo patrón de filtros opcionales que `service.repository.ts#FindManyServiceOptions`. `findMany`
  construye el `where` como spread condicional en vez de `options.tenantId !== undefined ? {tenantId} :
  undefined` — comportamiento IDÉNTICO para todo caller existente (`operator.service.ts#listOperators`, el
  único, sigue llamando solo con `{tenantId}`, verificado por lectura directa).
- `services/public-booking.service.ts` — `createPublicBooking` ahora recibe el `Tenant` completo (antes solo
  `tenantId: string`), para poder leer `tenant.name`/`tenant.timezone` sin una query extra; `const tenantId =
  tenant.id` al inicio mantiene CADA uso interno existente de `tenantId` byte-idéntico a antes de esta fase
  (cero refactor más allá de ese alias). Único añadido de comportamiento: tras el `await
  bookingService.createBooking(...)` exitoso (antes línea ~120, ahora línea ~131 por el JSDoc nuevo), una
  llamada `void notificationService.sendNewBookingPendingNotification({...})` — **sin `await`**, deliberado
  (ver comentario en el propio archivo): la notificación nunca debe retrasar ni afectar el `201` de esta
  respuesta, y como el servicio nunca relanza, tampoco hay riesgo de unhandled rejection.
- `controllers/public-booking.controller.ts` — una línea: `createPublicBooking(tenant.id, input)` →
  `createPublicBooking(tenant, input)`, para encajar con la firma nueva de arriba.

### Cero cambios en (confirmado por `git diff --stat`, sección 7)

`booking.service.ts`, `tenant.service.ts`, `booking.rules.ts`, `resolve-public-tenant.ts`,
`prisma/schema.prisma`, `middleware/*`, `user.repository.ts`, `booking.repository.ts`, `tenant.repository.ts`,
`service.repository.ts`, cualquier archivo de `apps/web`.

### Variables de entorno nuevas

- `RESEND_API_KEY` — añadida a `.env.example` (placeholder `"re_dev_placeholder_change_me"`) y al `.env`
  local real (no versionado). Ver sección 6 para el detalle honesto de qué valor tiene ahora mismo el `.env`
  local y por qué.
- `RESEND_FROM_EMAIL` (opcional) — remitente configurable; si no está definida, el código usa por defecto el
  remitente de pruebas compartido que Resend provisiona sin necesidad de dominio propio verificado
  (`"Core Reservas <onboarding@resend.dev>"`), definido como constante en `notification.service.ts`.

## 5. Decisiones tomadas / desviaciones declaradas

1. **`createPublicBooking` cambia de firma** (`tenantId: string` → `tenant: Tenant`) en vez de volver a
   consultar `tenantRepository.findById(tenantId)` dentro de la notificación. El CTO memo no fijaba la firma
   exacta de esta función como "no tocar"; el controlador ya tenía el objeto `Tenant` completo en la mano
   (`resolvePublicTenant` lo puebla), así que pasarlo evita una query extra en el propio flujo de creación
   (aunque sea camino no-bloqueante, evitarla es estrictamente mejor) a cambio de un diff de 2 líneas en el
   controlador. Documentado aquí para que quede explícito, no es un cambio silencioso.
2. **Filtro de destinatarios en el repositorio, no en el servicio de notificación.** Se optó por añadir
   `role`/`isActive` a `FindManyOperatorOptions` (capa de datos) en vez de traer todos los `Operator` del
   tenant y filtrar en memoria dentro de `notification.service.ts`. Mismo patrón que el resto del repositorio
   (filtros opcionales vía `where` condicional) y evita traer filas que nunca hacen falta.
3. **Ubicación `infrastructure/email/` en vez de meter todo en `services/notification.service.ts`.** El
   proyecto no tenía aún una carpeta `infrastructure/`; se creó porque el patrón "un único módulo autorizado a
   importar el SDK externo" (igual que `repositories/*.ts` con `@prisma/client`) encajaba mejor con una capa
   de infraestructura separada de la orquestación de negocio (`notification.service.ts`: quién recibe el
   email y con qué datos) que con meterlo todo en un solo archivo de `services/`.
4. **Remitente por defecto = sandbox compartido de Resend (`onboarding@resend.dev`)**, no un dominio propio.
   El proyecto no tiene ningún dominio verificado en Resend todavía (fuera de alcance de esta fase — eso lo
   define el founder fuera de este repo, en el dashboard de Resend). `RESEND_FROM_EMAIL` queda como variable
   de entorno para poder apuntar a un dominio propio en cuanto exista, sin tocar código.

## 6. Verificación (Postgres + Docker reales, API real de Resend)

Servidor arrancado con `npm run dev:server` contra `core-reservas-db` (Postgres 16 en Docker, `healthy`
durante toda la verificación). Se usó el tenant `hito8f3-portal-verify` (`id`
`d0fc7b7c-c7f9-44c5-b7af-d934818afa25`, ya existente de una fase anterior), con exactamente un `Operator`
activo `TENANT_ADMIN` (`hito8f3-verify@example.test`) y un `Service`/`Resource` reales.

### 6.1 Build y lint

```bash
npm run build:server   # tsc -p apps/api/tsconfig.json
npm run lint:server    # eslint src (apps/api)
```
Ambos terminan sin salida (0 errores/warnings). Además, ejecutado explícitamente:
```bash
cd apps/api && npx tsc --noEmit -p tsconfig.json
```
Sin salida (limpio).

### 6.2 Camino feliz: `Booking` real → notificación con los datos correctos

```bash
curl -s -X POST http://localhost:4000/api/public/tenants/hito8f3-portal-verify/bookings \
  -H "Content-Type: application/json" \
  -d '{"name":"Cliente Verificacion Fase4","phoneNumber":"+34699000111","serviceId":"b88074f6-...","resourceId":"1ff10c57-...","startTime":"2026-09-25T10:00:00.000Z"}'
```
Resultado: `HTTP 201`, body `{"success":true,"data":{"status":"PENDING"}}` — idéntico al contrato de Fase 2,
sin cambios visibles para el cliente público.

### 6.3 Fallo controlado de Resend con placeholder (key inválida = el estado real hasta ahora)

Con `RESEND_API_KEY="re_dev_placeholder_change_me"` (el valor original en `.env`), la misma petición devolvió
`HTTP 201` en **0.058s** (medido con `time curl`, sin degradación perceptible), y el log del servidor mostró:
```
[notification] Resend rejected new-booking-pending email for tenantId=d0fc7b7c-c7f9-44c5-b7af-d934818afa25, bookingId=7bdb2397-7f71-452b-b1b4-00f0ecefec05: validation_error — API key is invalid
```
(el SDK de Resend también imprime su propio `[Resend API Error]: {status: 401, ...}` internamente — no es
código nuestro, y no incluye la key ni PII). Confirma las tres condiciones pedidas: (a) el error se captura
internamente (no hay traza de excepción no manejada), (b) se loguea sin PII (solo `tenantId`/`bookingId`,
identificadores, y el mensaje de error de Resend), (c) la respuesta HTTP del booking es un `201` normal, no
afectado.

### 6.4 Caso "sin destinatario" (cero `TENANT_ADMIN` activos)

Verificado por separado (llamada directa a `notificationService.sendNewBookingPendingNotification` con datos
reales del tenant `hito8f3-empty-catalog`, que no tiene ningún `Operator`, vía un script temporal, borrado
tras la prueba — no queda en el repo, confirmado con `git status`). Log:
```
[notification] no active TENANT_ADMIN recipient for tenantId=de5a7496-cd91-49da-81b0-d236ce6a8cf6, bookingId=fake-booking-id — skipping email
```
Sin excepción, sin intento de llamar a Resend.

### 6.5 Hallazgo a mitad de sesión: una `RESEND_API_KEY` real apareció en `.env`

Durante la verificación, el `.env` local cambió en disco: `RESEND_API_KEY` pasó del placeholder a un valor
con formato de key real de Resend (`re_...`), aparentemente añadido en vivo. Comportamiento honesto adoptado:
no se asumió que esto autorizaba mandar un email de prueba a una bandeja de entrada real y personal — la
única dirección a la que el modo sandbox de Resend permite enviar sin dominio verificado es la del propio
dueño de la cuenta, y las instrucciones de esta sesión son explícitas en no usar el email personal del
usuario como payload hacia un servicio externo salvo petición explícita, que no se dio. En su lugar, se
repitió la prueba 6.3 con la key real contra el mismo destinatario de prueba
(`hito8f3-verify@example.test`), reiniciando el servidor primero para que recogiera el nuevo valor:
```
[Resend API Error]: {
  status: 403,
  error: {
    statusCode: 403,
    name: 'validation_error',
    message: 'You can only send testing emails to your own email address (...). To send emails to other
    recipients, please verify a domain at resend.com/domains, and change the `from` address to an email
    using this domain.'
  },
  path: '/emails'
}
```
`HTTP 201` de nuevo, en 0.056s. Lectura honesta: la key real SÍ autentica correctamente contra la API de
Resend (403 de validación de dominio, no 401 de autenticación — la diferencia importa: con el placeholder era
401, con la key real es 403 por una razón completamente distinta) — el código funciona end-to-end contra la
API real, pero un envío realmente ENTREGADO a un `Operator` de verdad sigue bloqueado por el modo sandbox de
Resend (sin dominio propio verificado en `resend.com/domains`, solo se puede mandar a la dirección del propio
dueño de la cuenta). Esto NO es un bug de esta implementación: es exactamente el límite de "modo pruebas" que
el CTO memo ya anticipaba al recomendar Resend para el MVP.

**Pendiente explícito para el founder:** para ver un email de verdad llegar a la bandeja de un `Operator`
real, hace falta o (a) verificar un dominio propio en `resend.com/domains` y fijar `RESEND_FROM_EMAIL` a una
dirección de ese dominio, o (b) pedir explícitamente una prueba dirigida a la propia dirección del dueño de
la cuenta (no se hizo de oficio en esta sesión, ver arriba). Cualquiera de las dos requiere una instrucción
explícita del founder — no es una decisión que este departamento deba tomar unilateralmente.

## 7. `git diff --stat`

```
 .env.example                                                    | 14 +++++++
 apps/api/package.json                                           |  1 +
 apps/api/src/controllers/public-booking.controller.ts            |  2 +-
 apps/api/src/repositories/operator.repository.ts                 | 16 +++++++-
 apps/api/src/services/public-booking.service.ts                  | 29 ++++++++++++-
 package-lock.json                                                | 50 ++++++++++++++++++++
 6 files changed, 107 insertions(+), 5 deletions(-)

 Archivos nuevos (no trackeados, no en el diff --stat de arriba):
 apps/api/src/infrastructure/email/resend-client.ts
 apps/api/src/infrastructure/email/templates/new-booking-pending.template.ts
 apps/api/src/services/notification.service.ts
 docs/hitos/08f_fase4_email_notification.md (este documento)
```
`.env` (real, no versionado) también se editó localmente para añadir `RESEND_API_KEY`/`RESEND_FROM_EMAIL` —
no aparece en `git status` porque está en `.gitignore`.

## 8. HTML de la plantilla — transcripción de un render real con datos de ejemplo

Generado invocando `renderNewBookingPendingEmail` (el código real, no una reconstrucción manual) con:
`tenantName: "Salón Bella Vista"`, `serviceName: "Baño express"`, `customerName: "María López"`,
`startTime: 2026-09-25T09:00:00.000Z`, `timezone: "Europe/Madrid"`.

**Subject:** `Nueva solicitud de reserva pendiente — Baño express`

**HTML:**

```html
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Nueva solicitud de reserva pendiente — Baño express</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f4f5f7; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background-color:#ffffff; border-radius:8px; overflow:hidden; border:1px solid #e5e7eb;">
            <tr>
              <td style="background-color:#111827; padding:20px 32px;">
                <span style="color:#ffffff; font-size:16px; font-weight:600; letter-spacing:0.2px;">Core Reservas</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 4px 0; color:#6b7280; font-size:13px; text-transform:uppercase; letter-spacing:0.5px;">Salón Bella Vista</p>
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Nueva solicitud de reserva pendiente</h1>
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Un cliente ha solicitado una reserva a través de tu portal público. Queda en estado
                  <strong>pendiente</strong> hasta que la confirmes o la canceles desde tu panel.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; overflow:hidden;">
                  <tr>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px; width:110px;">Servicio</td>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">Baño express</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Hora</td>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">viernes, 25 de septiembre de 2026, 11:00 (Europe/Madrid)</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Cliente</td>
                    <td style="padding:14px 16px; color:#111827; font-size:14px; font-weight:600;">María López</td>
                  </tr>
                </table>
                <p style="margin:24px 0 0 0; color:#9ca3af; font-size:12px; line-height:1.6;">
                  Este es un aviso automático de Core Reservas. No respondas a este email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
```

Nótese `09:00:00.000Z` → `11:00 (Europe/Madrid)`: confirma que el formateo respeta el huso horario del
`Tenant` (incluyendo el ajuste de horario de verano vigente en esa fecha), no la hora del servidor ni UTC.

## 9. Pendiente / fuera de alcance de esta fase

- Envío realmente entregado a un `Operator` de verdad (ver sección 6.5) — requiere una decisión explícita del
  founder (dominio verificado en Resend, o autorización explícita para una prueba a su propio email).
- Notificación al cliente final cuando el `Operator` confirma/cancela (fast-follow ya identificado en
  `08c_fase3_marketing_strategy.md`, sección 6 — no es esta pieza).
- Reintentos automáticos o cola de envío (decisión firme del founder, un único intento best-effort).
- Plantillas HTML con marca/colores por `Tenant`.
- Tracking de aperturas/clics, manejo de webhooks de bounce/complaint de Resend.
- Segunda pasada de `appsec-review` sobre este diff real (mismo patrón que exigió la Fase 2) — no se ejecutó
  en esta sesión, fuera del mandato explícito de esta tarea (que fue de implementación + verificación
  funcional, no de revisión de seguridad formal).
