# Hito 14e — Runbook de alta "concierge" (Piloto 0)

**Estado:** listo para usar. Verificado contra el código en HEAD `427e395` (2026-09-28), no contra
suposiciones. **Solo lectura** — este documento no cambia ningún comportamiento del sistema.

**Quién lo ejecuta:** el founder (o quien tenga el `PLATFORM_API_KEY` y acceso a la base de datos/consola
del servidor). Hoy NO hay autoservicio de alta — cada negocio piloto se da de alta a mano, en persona o por
videollamada con el founder.

**Corrección sobre el encargo:** el brief de partida decía que `Service` no tiene campo de precio. Verificado
contra `prisma/schema.prisma`, `apps/api/src/schemas/service.schema.ts` y
`apps/web/app/(dashboard)/services/service-form-dialog.tsx`: **`Service.price` SÍ existe y es obligatorio**
(`price: Decimal`, `>= 0`, sin el cual el formulario de Servicios rechaza el guardado). Lo que NO existe es un
campo de **moneda** — ni en `Tenant` ni en `Service` hay `currency`. En la práctica esto significa: el negocio
piloto SÍ va a introducir un precio por servicio y SÍ se va a guardar, pero el sistema no sabe en qué divisa
está — hoy solo tiene sentido para pilotos en una única divisa asumida por convención (euros), nunca mostrada
como tal en ningún email o pantalla. Este runbook pide precios al negocio piloto (punto 1) y lo señala como
gap real, no lo oculta.

---

## 0. Antes de la sesión — qué recopilar del negocio piloto

Pide esto por email o WhatsApp normal ANTES de sentarte a hacer el alta. Nada de esto necesita el sistema para
recopilarse.

- **Nombre del negocio** (texto libre, aparece en cabeceras de email y en el portal).
- **Slug deseado** (identificador de URL: minúsculas, números y guiones simples, p.ej. `salon-ana`). No puede
  ser `login`, `clients`, `resources`, `services`, `settings`, `team`, `api` ni `public` (son rutas fijas del
  dashboard — el sistema los rechaza, ver §2 Fase 1).
- **Zona horaria** (identificador IANA, p.ej. `Europe/Madrid`).
- **Horario de apertura por día** (lunes a domingo): para cada día, o "cerrado" o un rango `HH:mm`–`HH:mm`. Un
  día sin horario válido queda CERRADO ese día para el portal público — sin horario en absoluto = el portal no
  acepta ninguna reserva pública.
- **Un número de WhatsApp** (formato libre, pero obligatorio para crear el `Tenant` aunque el bot de WhatsApp
  esté aparcado — ver §3, punto 1). Sirve solo como dato de contacto guardado, no dispara nada hoy.
- **Colores de marca** (dos colores hex, p.ej. `#1a2b3c`) y, si tiene, URL de un logo ya alojado en algún
  sitio (no hay subida de archivos — solo una URL).
- **Lista de servicios**, cada uno con: nombre, duración en minutos (entero positivo), y **precio** (número,
  sin decir en qué divisa lo interpreta el sistema — ver nota de corrección arriba). Si el negocio no quiere
  publicar precio todavía, pídele igualmente un número (puede ser `0`) porque el formulario lo exige; que sepa
  que ese número se guarda pero no se muestra en ningún sitio hoy salvo la tabla interna de `/services`.
- **Lista de recursos/personal** que se puede reservar (solo nombre — no hay más campos que `name` en
  `Resource` hoy).
- **Email y una contraseña provisional** para el primer usuario administrador (`TENANT_ADMIN`) del negocio.
  Contraseña de al menos 8 caracteres. **Que el negocio sepa que hoy no hay "olvidé mi contraseña"** — si la
  pierden, dependen de ti (ver §3, riesgo "email de operador ya usado").

Con esto ya puedes hacer la sesión de alta sin tener que parar a preguntar nada a mitad.

---

## 1. Fase técnica 1 — crear el `Tenant`

Comando exacto (sustituye los valores; requiere el servidor de `apps/api` corriendo y el `PLATFORM_API_KEY`
real del entorno, nunca el de `.env.example`):

```bash
curl -X POST http://localhost:4000/api/tenants \
  -H "Content-Type: application/json" \
  -H "X-Platform-Key: <PLATFORM_API_KEY real del entorno>" \
  -d '{
    "name": "Salón Ana",
    "slug": "salon-ana",
    "timezone": "Europe/Madrid",
    "businessHours": {
      "mon": { "open": "09:00", "close": "18:00" },
      "tue": { "open": "09:00", "close": "18:00" },
      "wed": { "open": "09:00", "close": "18:00" },
      "thu": { "open": "09:00", "close": "18:00" },
      "fri": { "open": "09:00", "close": "18:00" },
      "sat": null,
      "sun": null
    },
    "primaryColor": "#1a2b3c",
    "secondaryColor": "#ffffff",
    "whatsappNumber": "+34600000000",
    "logoUrl": null
  }'
```

Campos obligatorios del body, verificados en `apps/api/src/schemas/tenant.schema.ts`: `name`, `slug`,
`timezone`, `businessHours` (objeto con forma válida — puede ser `{}` pero entonces el portal público nunca
aceptará reservas, ver §4), `primaryColor`, `secondaryColor`, `whatsappNumber`. `logoUrl` es opcional/nullable.
No hay campo de precio ni de servicios/recursos en este paso — eso es la Fase 3.

Guarda el `id` que devuelve la respuesta (`data.id`) — no lo necesitas para el siguiente paso (que usa el
`slug`), pero conviene tenerlo a mano por si algo falla luego y hay que mirar la fila directamente en la base
de datos.

**Qué puede salir mal aquí:**

| Síntoma | Causa (verificada en código) | Recuperación |
|---|---|---|
| `401 Unauthorized`, "Invalid or missing platform API key" | Cabecera `X-Platform-Key` ausente o distinta de `PLATFORM_API_KEY` del `.env` del servidor (`middleware/platform-auth.ts`) | Copia la clave real del `.env` del servidor, no la de `.env.example` (que es un placeholder de ejemplo, literalmente rechazado en producción por la guardia de secretos — ver `apps/api/CLAUDE.md`). Reintenta el mismo comando. |
| `401 Unauthorized`, "Platform authentication is not configured" | `PLATFORM_API_KEY` no está definida en el entorno del servidor | Revisa el `.env` de `apps/api` y reinicia el servidor tras fijarla. |
| `400 VALIDATION_ERROR`, mensaje sobre `slug` | Slug con mayúsculas, espacios, guiones dobles, o es uno de los reservados (`login`, `clients`, `resources`, `services`, `settings`, `team`, `api`, `public`) | Cambia el slug (p.ej. `salon-ana` en vez de `Salón Ana` o `salón-ana`) y reintenta. |
| `409 CONFLICT` (slug duplicado) | Ya existe un `Tenant` con ese slug (activo o soft-eliminado) | Elige otro slug, o si es un reintento de un alta que falló a medias, confirma con `GET /api/tenants` (misma cabecera `X-Platform-Key`) si el tenant anterior quedó creado y sigue desde la Fase 2 con ese `slug` en vez de crear uno nuevo. |
| `400 VALIDATION_ERROR` sobre `primaryColor`/`secondaryColor` | Color no es hex válido (`#abc` o `#aabbcc`) | Corrige el formato y reintenta. |
| `400 VALIDATION_ERROR` sobre `businessHours` | Alguna clave no es un día `mon..sun`, o un día tiene `open`/`close` que no es `HH:mm` | Revisa el JSON contra el ejemplo de arriba. |

---

## 2. Fase técnica 2 — crear el primer `Operator` (`TENANT_ADMIN`)

Desde la raíz del repo, con la base de datos accesible:

```bash
SEED_TENANT_SLUG=salon-ana \
SEED_OPERATOR_EMAIL=ana@salon-ana.example \
SEED_OPERATOR_PASSWORD='una-contraseña-de-al-menos-8' \
SEED_OPERATOR_ROLE=TENANT_ADMIN \
npm run seed:operator --workspace=apps/api
```

`SEED_OPERATOR_ROLE` es opcional (por defecto `TENANT_ADMIN`); dejarlo explícito evita dudas. El script
(`apps/api/scripts/seed-operator.ts`) busca el `Tenant` por `slug` y crea (o actualiza) el `Operator`
directamente en Postgres vía Prisma — no pasa por ningún endpoint HTTP ni por login previo, porque no puede:
`POST /api/operators` exige ya un `TENANT_ADMIN` autenticado, y el primero todavía no existe.

**Es idempotente a propósito**: volver a ejecutarlo con el mismo `(SEED_TENANT_SLUG, SEED_OPERATOR_EMAIL)`
actualiza la contraseña/rol del operador existente en vez de fallar. Este es también el único mecanismo de
"recuperar contraseña" que existe hoy (ver §4).

**Qué puede salir mal aquí:**

| Síntoma | Causa (verificada en código) | Recuperación |
|---|---|---|
| `No tenant found with slug 'X'.`, salida 1 | El `slug` no coincide con el creado en la Fase 1 (typo, o la Fase 1 falló y no lo notaste) | Confirma el slug exacto con `GET /api/tenants` (cabecera `X-Platform-Key`) y repite el comando con el slug correcto. |
| El script termina bien pero el negocio dice que la contraseña no funciona | Email ya existía para ese tenant con OTRA contraseña, y el script lo actualizó silenciosamente (comportamiento idempotente, no es un bug) — o hay un espacio/typo invisible en el email al hacer login | Vuelve a correr el mismo comando con la contraseña que le vas a dar por escrito al negocio; confírmales el email EXACTO (case-sensitive en la práctica, aunque el email en sí no se normaliza a minúsculas en este script). |
| `Usage: SEED_TENANT_SLUG=...`, salida 1 | Falta alguna de las tres variables obligatorias (`SEED_TENANT_SLUG`/`SEED_OPERATOR_EMAIL`/`SEED_OPERATOR_PASSWORD`) | Revisa que las tres estén en la misma línea de comando (no en un `.env` que el script no lee automáticamente). |
| `SEED_OPERATOR_ROLE must be 'TENANT_ADMIN' or 'TENANT_STAFF'.` | Valor de rol mal escrito | Usa exactamente `TENANT_ADMIN` (mayúsculas) o quítalo (por defecto ya es `TENANT_ADMIN`). |

El script nunca imprime el email ni la contraseña en su log (solo el `id`/`role` del operador y el `slug` del
tenant) — si necesitas confirmar qué se creó, mira el mensaje `Seeded operator '<id>' (role=...) for tenant
'<slug>'.`, no busques el email en la consola.

---

## 3. Qué configurar después, desde el dashboard — y en qué orden

El `TENANT_ADMIN` entra en `/login` con **identificador del negocio = slug** (no el nombre), email y
contraseña. Desde ahí, en este orden tiene sentido:

1. **`/settings`** — marca visual: logo (URL) y los dos colores. Es el ÚNICO sitio del dashboard donde un
   `TENANT_ADMIN` puede tocar branding (`PATCH /api/tenants/:id/branding`, campo `.strict()`: solo
   `logoUrl`/`primaryColor`/`secondaryColor`). **Nombre, slug, zona horaria y horario de apertura NO son
   editables desde aquí** — quedaron fijados en la Fase 1 (§1) y solo tú, el founder, puedes cambiarlos
   después (con la misma cabecera `X-Platform-Key`, vía `PATCH /api/tenants/:id`). Avísale al negocio piloto
   de esto: si cambian de horario de apertura más adelante, te tienen que avisar a ti, no lo pueden hacer
   ellos solos.
2. **`/resources`** — dar de alta el personal/salas reservables (solo campo `name`).
3. **`/services`** — dar de alta los servicios: nombre, duración en minutos y precio (recuerda al negocio que
   el precio se guarda pero hoy no aparece en ningún email ni en el portal público — ver §4).
4. **`/team`** — si el negocio quiere un segundo usuario (p.ej. una recepcionista con rol `TENANT_STAFF`, que
   no puede editar `/settings` ni `/team`, solo operar reservas), lo crea aquí el propio `TENANT_ADMIN` — este
   paso SÍ es autoservicio, a diferencia del primer alta.

Resources y Services se pueden hacer en cualquier orden entre sí; branding primero solo porque así el negocio
ve su marca aplicada mientras rellena lo demás — no es un requisito técnico.

---

## 4. Qué comunicarle honestamente al negocio piloto

Dilo explícito, antes de que lo descubran solos:

- **No hay bot de WhatsApp.** Aparcado por decisión del founder. Las reservas de sus clientes llegan solo por
  el portal web público (`/{slug}`), nunca por WhatsApp automatizado.
- **No hay "olvidé mi contraseña".** Si el `TENANT_ADMIN` pierde su contraseña, solo tú puedes restablecerla
  repitiendo el comando de la Fase 2 (§2) con la misma cuenta de email. Pídeles que la guarden en un gestor de
  contraseñas o apuntada en un sitio seguro.
- **Los precios se guardan pero no se muestran a los clientes.** `Service.price` existe y es obligatorio en el
  formulario de `/services`, pero no hay ningún email, portal ni pantalla del cliente final que lo enseñe hoy,
  y no hay campo de divisa — es un número sin unidad. No lo vendas como "gestión de precios" completa.
- **Los emails reales a sus clientes dependen de que el dominio de Resend esté verificado.** Esto lo cubre la
  tarea en paralelo `hito14-domain-email-runbook`, que a fecha de este runbook (2026-09-28) **no está
  completada**. Si no lo está en el momento de esta sesión de alta:
  - El sistema seguirá funcionando (reservas se crean, se confirman, se cancelan) pero los emails de
    confirmación/rechazo/cancelación al cliente final saldrán desde el remitente de pruebas de Resend
    (`onboarding@resend.dev`), no desde un dominio del negocio, y pueden caer en spam o no entregarse de forma
    fiable fuera de direcciones de prueba autorizadas en la cuenta de Resend.
  - **Dilo como bloqueo temporal explícito**, no lo ocultes: "hoy las notificaciones automáticas por email
    todavía no están en producción de verdad; en cuanto el dominio esté verificado (en los próximos días) tus
    clientes empezarán a recibir confirmaciones desde una dirección con tu nombre de negocio."
  - El email de aviso al propio negocio cuando llega una reserva PENDING (a los `TENANT_ADMIN` del tenant) usa
    el mismo remitente y tiene la misma limitación.
- **No hay reprogramar una reserva.** Cancelar y crear una nueva es el único camino hoy.

---

## 5. Checklist final antes de cerrar la sesión de alta

No des la sesión por terminada hasta marcar las cinco:

- [ ] **Login funciona**: entras en `/login` con el slug + email + contraseña reales del negocio (no con los
      tuyos de prueba) y llegas al dashboard sin error.
- [ ] **El portal público es visible en su slug**: `https://<dominio>/<slug>` (o `localhost:3000/<slug>` en
      local) carga, muestra el nombre y los colores del negocio, y lista al menos un servicio y un recurso.
- [ ] **Al menos un `Resource` activo y un `Service` activo existen**, dados de alta desde `/resources` y
      `/services` por el propio `TENANT_ADMIN` del negocio (no por ti desde curl) — para confirmar que ELLOS
      pueden hacerlo solos después de que te vayas.
- [ ] **Una reserva de prueba de extremo a extremo se completa**: desde el portal público, crea una reserva
      con un teléfono/nombre de prueba dentro del horario de apertura configurado; confirma que aparece como
      `PENDING` en algún listado del dashboard (hoy no hay pantalla de "Bookings" dedicada verificada en este
      runbook — si no la encuentras, verifícalo con `GET /api/bookings` autenticado antes de cerrar la
      sesión); cambia su estado a `CONFIRMED` y confirma que la transición se acepta.
- [ ] **El negocio ha oído, en voz alta y no solo por escrito, los cuatro puntos de la §4** (sin WhatsApp, sin
      recuperación de contraseña, precios sin mostrar al cliente, emails reales condicionados al dominio
      verificado) y ha dicho que lo entiende.

---

## Referencias de código verificadas para este runbook

- `apps/api/scripts/seed-operator.ts`
- `apps/api/src/routes/tenant.routes.ts`, `apps/api/src/controllers/tenant.controller.ts`,
  `apps/api/src/schemas/tenant.schema.ts`, `apps/api/src/validation/tenant.rules.ts`
- `apps/api/src/middleware/platform-auth.ts`
- `prisma/schema.prisma` (modelos `Tenant`, `Resource`, `Service`)
- `apps/api/src/schemas/service.schema.ts`
- `apps/web/app/(auth)/login` (campos del formulario de login)
- `apps/web/app/(dashboard)/settings/page.tsx`, `.../resources/resource-form-dialog.tsx`,
  `.../services/service-form-dialog.tsx`, `.../team/page.tsx` + `operator-form-dialog.tsx`
- `apps/web/app/(public)/[slug]` (ruta del portal público)
- `apps/api/CLAUDE.md` (notas locales de estado de módulo, sección M3 marca blanca de emails)
