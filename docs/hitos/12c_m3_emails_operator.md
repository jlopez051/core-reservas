# 12c — M3 Emails con marca blanca y visibilidad del Operator

Fecha 2026-09-21, HEAD `7feb991` (sin commit ni `git add`). Tarea del tracker: `hito12-m3-emails-operator`. Trabajo en paralelo con M5 (portal público).
Sin dependencias nuevas, sin migraciones, sin endpoints nuevos, sin tocar auth/RBAC, honeypot, `businessHours` ni `expectedStatus`.

## 1. Qué cambió

### B2 — Emails con marca blanca (`apps/api`)
| Pieza | Cambio |
|---|---|
| `infrastructure/email/email-identity.ts` (nuevo, puro) | `composeCustomerEnvelope({tenantName, replyTo?})` -> `{from, replyTo?}`; `sanitizeDisplayName`, `parseSender`, `formatMailbox`, `resolvePlatformName` (`PLATFORM_NAME`, default "Core Reservas"), `composePlatformSender` |
| `booking-confirmed` / `booking-cancelled` | cabecera y pie con `tenant.name`; se quitó la etiqueta con el nombre sobre el H1 (la cabecera ya lo dice); `<title>` escapado; asunto en una línea |
| `booking-cancelled` | fuera "menos de un minuto" (preheader y cuerpo). **Textos nuevos SIN firma de Marketing:** preheader "Este horario ya no está disponible, pero puedes elegir otro." y "Puedes elegir otro horario en {tenant} ahora mismo: solo necesitas tu nombre y tu teléfono." |
| `format-email.ts#formatBookingStartTime` | `"{fecha} a las {hora}"` en la zona del tenant, sin identificador IANA (copy de 09b). Compartido con el email al Operator. Zona inválida -> ISO (como antes) |
| `new-booking-pending` (Operator) | sigue con marca de plataforma, ahora vía `platformName` (constante/env `PLATFORM_NAME`, sin literal repetido) |
| `notification.service.ts` | usa `composeCustomerEnvelope` (cliente) y `composePlatformSender` (Operator); un `RESEND_FROM_EMAIL` mal formado no envía (falla cerrado, log sin el valor) |
| `.env.example` | documenta `RESEND_FROM_EMAIL` (formato) y `PLATFORM_NAME` |

Saneado del nombre visible (`sanitizeDisplayName`): fuera controles (CR, LF, NUL), U+2028/2029, formato (bidi, ancho cero), `" < > \ @`; espacios colapsados; máx. 64 puntos de código; vacío -> nombre de plataforma; entrecomillado solo si lleva `, . : ; ( ) [ ]`. **`@` se elimina** (un nombre "soporte@tu-banco.com" pasaría por otra dirección en muchos clientes): coste, un negocio llamado "Café @ Home" pierde el `@` en el remitente (no en el cuerpo).
**Reply-To:** `Tenant` NO tiene campo de email de contacto (comprobado: `schema.prisma`, solo `whatsappNumber`; `configJson` sin convención y no expuesto), así que no se inventa: el servicio no lo pasa y los emails salen sin él. La composición ya lo soporta y valida (solo dirección desnuda válida; lista, `Nombre <a@b>`, CR/LF o basura se descartan). Cuando exista el campo (migración, gate 4.1) basta pasarlo y revisar el pie "No respondas a este email".
Firma de la API de Resend verificada en los tipos instalados (`resend@6.28.1`, `CreateEmailBaseOptions`: `from: string`, `replyTo?: string | string[]`); en el cable viaja como `reply_to`.

### B5 — Visibilidad del Operator (`apps/web`)
- `components/dashboard/booking-contact.tsx` + `lib/booking-lookups.ts` (`getBookingContact`, `buildTelHref`, `buildMailtoHref`): tarjeta de la Agenda y HoverCard del Calendario muestran teléfono y, solo si existe, email como enlaces `tel:`/`mailto:` (accesibles: enlaces reales, foco visible, subrayados, prefijo `sr-only` "Teléfono:"/"Email:"). Datos de `userMap` (`GET /api/users` ya devolvía ambos): **sin endpoint nuevo**. `tel:` deja solo dígitos y `+` inicial; `mailto:` solo si pasa `lib/email-format.ts` (sin `?bcc=`). Nombre: `contactName ?? user.name` como antes. Nada se loguea.
- `components/dashboard/portal-link.tsx` (pie de la barra lateral expandida): `{window.location.origin}/{slug}`, botón "Copiar" (el botón pasa a "Copiado" 2 s + región `role="status"`; si el portapapeles falla, selecciona el campo y avisa) y enlace "Abrir". `slug` llega de `getTenantBranding` (`lib/api-server.ts`, ya devuelve la fila completa).

### Copy del panel/login (según 11b)
| Antes | Ahora | Firma |
|---|---|---|
| "Citas de hoy" / "Citas del día" (`page.tsx`) | "Reservas de hoy" / "Reservas del día" | propuesto por 11b (I2) |
| subtítulo con nota de especificación interna | "Vista general de las reservas de tu negocio, por día." | **sin firma de Marketing** |
| menú "Dashboard" | "Panel" | propuesto por 11b (I2) |
| nombre accesible "Cancelar cita"/"Completar cita" | "Cancelar reserva"/"Completar reserva" | **sin firma** |
| "Rol: TENANT_ADMIN" | "Rol: Administrador"/"Personal" (etiquetas ya usadas en `/team`) | **sin firma** |
| Login: "Inicia sesión como Operator de tu negocio." | "Accede al panel de tu negocio." | **sin firma** |
| Login: campo "Tenant", placeholder `acme-salon` | "Identificador de tu negocio" + ayuda "Es la última parte de tu enlace de reservas." + placeholder `mi-negocio`; email `nombre@ejemplo.com`; error "El identificador del negocio es obligatorio." | **sin firma** (11b pide "Administrador" en vez de Operator/Tenant y placeholder neutro, sin texto literal) |
| Login `429` (mensaje genérico) | "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." (`lib/login-error-copy.ts`, con test; texto dado por la tarea) | tarea |

## 2. Verificación (salida real)

### 2.1 Checks estáticos y tests
```
npm test (TZ=UTC)            ℹ tests 191  ℹ suites 27  ℹ pass 191  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
npm test (TZ=Europe/Madrid)  ℹ tests 191  ℹ suites 27  ℹ pass 191  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
npm run typecheck   (en cerrojo)  ... ✓ Types generated successfully / TYPECHECK_EXIT=0
npm run lint:server -> exit 0     npm run lint:client -> exit 0     npm run build:server -> exit 0
npm run build:client (en cerrojo, API_ORIGIN=http://localhost:4200) -> ✓ Compiled successfully / Finished TypeScript / BUILD_EXIT=0
```
191 = 129 previos + 62 míos: `email-identity.test.ts` (37), `templates/email-templates.test.ts` (16), `lib/login-error-copy.test.ts` (3), y +6 en `lib/booking-lookups.test.ts`. (Al medir, M5 aún no había añadido tests: el total puede subir con los suyos.)
Mutación de control: devolver el literal "Core Reservas" a la cabecera de `booking-confirmed` rompe 2 tests (`carries the tenant name...`, `has no platform brand...`; `pass 51 / fail 2`); restaurado, `pass 53`.
Un intento de build intermedio falló por archivos de M5 a medias (`app/(public)/[slug]/page.tsx`); esperé y reintenté sin tocarlos.

### 2.2 Emails reales (API real :4200, Postgres real, `RESEND_API_KEY` ficticia)
Los envíos se capturaron con un preload (`/tmp/h12m3/capture.mjs`, fuera del repo) que intercepta `fetch` a `https://api.resend.com/` y vuelca el payload: **no salió ningún email**. Tenants nuevos `h12m3-estudio-*` ("Estudio Sol Prueba") y `h12m3-inject-*` (nombre con CRLF + `Bcc:` + `<x@y.co>`), 2 resources, cliente con y sin email.
```
send0  from='Estudio Sol Prueba <onboarding@resend.dev>'  reply_to=None  subject='Confirmado: tu reserva en Estudio Sol Prueba'                          to=[cliente]
send1  from='Estudio Sol Prueba <onboarding@resend.dev>'  reply_to=None  subject='No hemos podido confirmar tu solicitud en Estudio Sol Prueba'      to=[cliente]
send2  from='"Sol Bcc: victimexample.com xy.co" <onboarding@resend.dev>'  (tenant con inyección)  subject='Confirmado: tu reserva en Sol Bcc: victim@example.com <x@y.co>'
send3  from='Core Reservas <onboarding@resend.dev>'  subject='Nueva solicitud de reserva pendiente — Servicio de prueba'  to=[operator]

grep sobre el HTML capturado:            "Core Reservas"  "menos de un minuto"  IANA(Europe/..)  "Estudio Sol Prueba"
send0 (confirmado, cliente)                     0                 0                 0                 6
send1 (rechazo, cliente)                        0                 0                 0                 7
send3 (Operator: conserva la plataforma)        2                 0                 0                 (1 = nombre en cuerpo)
Fecha en el HTML: "lunes, 21 de septiembre de 2026 a las 10:00" (sin zona)
Cabecera: <span>Estudio Sol Prueba</span>   Pie: "Este es un aviso automático de Estudio Sol Prueba. No respondas a este email."
```
Caso de inyección: el `From` es una sola línea con un único `<onboarding@resend.dev>` y ninguna dirección del atacante (`Bcc:` queda como texto inerte dentro del nombre entrecomillado); en el asunto los saltos de línea pasan a espacio y en el HTML el nombre va escapado (`&lt;x@y.co&gt;`). Tests de inyección en `email-identity.test.ts`: CRLF+Bcc, LF+Subject, cierre de comillas + cambio de dirección, `<addr>`, barra invertida, U+2028, NUL, override bidi, nombre que es una dirección; y en `Reply-To`: lista, `Nombre <a@b>`, CR/LF, basura.

### 2.3 Navegador real (Playwright chromium headless, `next start` :3200 + API :4200, todo dentro del cerrojo) — 21/21
```
PASS login: sin 'Tenant'/'Operator'/'acme' ("Core Reservas Accede al panel de tu negocio. Identificador de tu negocio Es la última parte de tu enlace de reservas. Email Contraseña Entrar")
PASS login: placeholders neutros (mi-negocio | nombre@ejemplo.com)
     intentos con identidad inexistente: 401, 401, 401, 429
PASS login: los fallos 401 muestran el mensaje genérico
PASS login: el 429 muestra "Demasiados intentos. Espera unos minutos y vuelve a intentarlo."
PASS login: el 429 no menciona cuenta/email/contraseña
PASS login: los únicos console.error de esa fase son las líneas de red 401/429 de los intentos provocados (4)
PASS dashboard: "Reservas de hoy" (el CSS lo pone en mayúsculas), sin "Cita(s)"
PASS dashboard: sin el subtítulo interno         PASS sidebar: "Panel" y "Rol: Administrador"
PASS portal: http://localhost:3200/h12m3-estudio-mubl7oip (del origen del navegador)
PASS portal: "Copiar" deja la URL en el portapapeles (leído con navigator.clipboard.readText) y confirma "Copiado"/"Enlace copiado."; se apaga solo; foco por teclado; "Abrir" apunta a la misma URL
PASS agenda (cliente sin email): tel:+34600000102, sin fila de email     PASS agenda (con email): tel:+34600000101 y mailto:ana.h12m3@example.com
PASS agenda: texto visible + prefijo sr-only, enlaces enfocables por teclado
PASS HoverCard del Calendario (con email): tel + mailto     PASS HoverCard (sin email): solo tel
PASS cero console.error / pageerror tras el login (panel, enlace, Agenda, Calendario, HoverCards)
```
Capturas (en `/tmp/h12m3/`, fuera del repo): `agenda-contact.png`, `sidebar-portal-link.png`, `hovercard-*.png`, `login-429.png`; las dos primeras revisadas a ojo.
Al terminar: API y Next apagados (`lsof` sin nada en 3200/4200), cerrojo `/tmp/alpha-web.lock` liberado, credenciales y JWT de prueba borrados (`grep` de `eyJ`/clave ficticia en los logs = 0). No se tocó Postgres/Docker; los tenants `h12m3-*` quedan en la BD de desarrollo (no se borró nada).

## 3. NO verificado (explícito)
- **Entrega real de email a terceros** y **dominio verificado en Resend (B1)**: nada salió a Resend; se validó el payload que se enviaría. Tampoco se sabe si Resend/Gmail muestran bien un nombre con acentos o entrecomillado (RFC 5322) ni cómo trata `reply_to`. Antes del piloto: envío real a un buzón de tercero con un tenant real.
- Render visual del HTML en Gmail/Outlook/Apple Mail (se comprobó el HTML, no el cliente). Se quitó la etiqueta del tenant sobre el H1; no se ha visto en un cliente real.
- HoverCard con teclado/táctil (limitación existente: solo ratón; la Agenda es la vía). Safari/Firefox.
- Barra lateral colapsada: el enlace del portal no se muestra (no probado en móvil).

## 4. Riesgos, hallazgos y pendientes
1. **`CONFIRMED -> CANCELLED` por el negocio no avisa al cliente** (decisión del founder: avisos solo desde `PENDING`): el cliente conserva un email "Confirmado" ya falso (riesgo de no-show por culpa del sistema). NO implementado; requiere decisión.
2. **Sin `Reply-To` y sin canal de contacto:** el pie dice "No respondas a este email" y el cliente no tiene a quién avisar (gap de 09b/11b). Necesita un campo de contacto en `Tenant` (migración, gate 4.1) y decidir el pie.
3. **Recuperar contraseña: no existe** (fuera de alcance, pendiente; con el límite de login de M2, un Operator bloqueado o que olvida la clave depende del founder).
4. `PLATFORM_NAME` afecta también al remitente del Operator cuando `RESEND_FROM_EMAIL` es una dirección desnuda; con "Nombre <dir>" manda el nombre del env.
5. "Ingresos proyectados" sigue sin moneda (el modelo no tiene campo); `/team` sigue mostrando "Operator"/"TENANT_ADMIN" (no citado por 11b); el enlace del portal no está en la barra colapsada.
6. El log de la API imprime "Unhandled error: Invalid email or password." por cada 401 de login (preexistente, sin PII; ruido, no corregido: fuera de alcance).
7. Contexto de M2 que sigue abierto: sin `TRUST_PROXY` el contador de IP del login es global (30 fallos de cualquiera bloquean a todos 15 min).
8. Los emails y el panel asumen textos "sin firma" listados arriba: pasar por Marketing antes del piloto.

## 5. `git diff --stat` (mis archivos tracked) y archivos nuevos
```
 .env.example                                       | 10 ++++
 apps/api/CLAUDE.md                                 | 25 +++++++++
 apps/api/src/infrastructure/email/format-email.ts  | 38 +++++++++----
 .../email/templates/booking-cancelled.template.ts  | 31 ++++++-----
 .../email/templates/booking-confirmed.template.ts  | 26 +++++----
 .../templates/new-booking-pending.template.ts      | 19 ++++---
 apps/api/src/services/notification.service.ts      | 22 +++++---
 apps/web/CLAUDE.md                                 | 23 ++++++++
 apps/web/app/(auth)/login/page.tsx                 | 37 ++++++++++---
 apps/web/app/(dashboard)/booking-agenda-view.tsx   |  6 ++
 apps/web/app/(dashboard)/booking-calendar-view.tsx |  9 +++
 apps/web/app/(dashboard)/layout.tsx                |  6 +-
 apps/web/app/(dashboard)/page.tsx                  | 11 ++--
 apps/web/components/dashboard/sidebar.tsx          | 17 +++++-
 apps/web/lib/api-server.ts                         |  2 +
 apps/web/lib/booking-lookups.test.ts               | 54 +++++++++++++++++-
 apps/web/lib/booking-lookups.ts                    | 64 +++++++++++++++++++++-
 docs/architecture.md                               | 16 ++++++
 18 files changed, 348 insertions(+), 68 deletions(-)
```
Nuevos: `apps/api/src/infrastructure/email/email-identity.ts` (+`.test.ts`), `apps/api/src/infrastructure/email/templates/email-templates.test.ts`, `apps/web/components/dashboard/booking-contact.tsx`, `apps/web/components/dashboard/portal-link.tsx`, `apps/web/lib/login-error-copy.ts` (+`.test.ts`), `docs/hitos/12c_m3_emails_operator.md`.
(`apps/web/CLAUDE.md`, `apps/api/CLAUDE.md`, `docs/architecture.md`: solo mis secciones añadidas al final con `Edit`; sus diffs no incluyen nada de M5 al momento de medir.)
