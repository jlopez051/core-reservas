# 12d — M5 Portal público v2, Dirección 1 "Recibo"

Fecha 2026-09-21, HEAD `7feb991` (sin `git add` ni commit). Tarea del tracker: `hito12-m5-portal-v2`. Implementa `10a` (Dirección 1, elegida por el
founder) y `10b` (copy y callejones P0). Solo `apps/web`: **sin dependencias, fuentes, endpoints, migraciones ni cambios de auth/RBAC/honeypot**. El
portal sigue reservando **solo para hoy** (fechas futuras = M6) y lo dice en cada pantalla. Trabajo en paralelo con M3 (emails y dashboard), por reglas
de propiedad de archivos; no toqué nada de `(dashboard)`, `components/dashboard`, `(auth)`, `apps/api` ni `types/booking.ts`.

## 1. Resumen

| Bloque | Resultado |
|---|---|
| Piel D1 | Barra superior (placa 48 px, nombre 2 líneas con `title`, "Paso n de 3"), barra de progreso de 4 px, recibo persistente "Tu solicitud" con "Cambiar" por línea, CTA sticky en el paso 3 móvil, huecos agrupados Mañana/Tarde, escritorio en 2 columnas (recibo sticky) |
| K1-K11 | Resueltos tal como los deja `10a` §9 (ver §4) |
| A1-A5 + banner | Arreglados y medidos en navegador (ver §3) |
| Callejones | "hoy" en cada hora/resumen; 3 vacíos por causa; `LoadError` con reintento (servicios y recursos); "Cambiar" sin perder datos; paso 4 con variante de email; 400 del backend mapeados |
| Copy | Diccionario único `lib/public-copy.ts` con claves de `10b` §4; 9 claves marcadas SIN FIRMA (§6) |
| Verificación | 40 tests nuevos, `typecheck`/`lint:client`/`build:client` limpios, 117 comprobaciones automatizadas en Chromium real contra API+Postgres reales (§3) |

## 2. Archivos (solo los míos)

Modificados: `app/(public)/[slug]/{layout,page}.tsx`, `app/(public)/not-found.tsx`, `app/layout.tsx` (`lang="es"`), `app/globals.css` (aditivo, +10 líneas: `--border-strong`),
`components/ui/button.tsx` (**solo** la clase de foco), `components/public/{error-banner,portal-header,primary-button,resource-chip,service-card,status-badge,step1-service,step2-schedule,step3-contact,step4-confirmation,time-slot-grid}.tsx`, `lib/business-hours.ts` (+`getTodayStatus`, `diagnoseSlots`; lo existente intacto).
Nuevos: `components/public/{ticket-summary,empty-state,load-error,check-icon}.tsx`, `components/public/styles.ts`, `lib/public-{copy,format,funnel,theme}.ts`, y los tests `lib/{business-hours-diagnosis,public-funnel,public-format,public-copy,public-contrast}.test.ts`.
`lib/booking-error-copy.ts` (+ su test) **revisado y sin cambios**: `OUTSIDE_BUSINESS_HOURS` (título aprobado por el founder) y `BOOKING_TOO_FAR_AHEAD` se conservan.
Docs: este archivo, y secciones AÑADIDAS al final de `apps/web/CLAUDE.md` y `docs/architecture.md` (con `Edit`, tras releer; las secciones de M3 intactas).

`git diff --stat` de mis archivos rastreados (`git diff --stat -- apps/web/components/public "apps/web/app/(public)" apps/web/app/layout.tsx apps/web/app/globals.css apps/web/components/ui/button.tsx apps/web/lib/business-hours.ts`):

```
 apps/web/app/(public)/[slug]/layout.tsx           |  14 +-
 apps/web/app/(public)/[slug]/page.tsx             | 266 ++++++++++++++--------
 apps/web/app/(public)/not-found.tsx               |   8 +-
 apps/web/app/globals.css                          |  10 +
 apps/web/app/layout.tsx                           |   2 +-
 apps/web/components/public/error-banner.tsx       |   5 +-
 apps/web/components/public/portal-header.tsx      | 163 ++++++++-----
 apps/web/components/public/primary-button.tsx     |  12 +-
 apps/web/components/public/resource-chip.tsx      |  22 +-
 apps/web/components/public/service-card.tsx       |  43 ++--
 apps/web/components/public/status-badge.tsx       |  11 +-
 apps/web/components/public/step1-service.tsx      |  94 +++++---
 apps/web/components/public/step2-schedule.tsx     | 130 +++++++----
 apps/web/components/public/step3-contact.tsx      | 141 ++++++------
 apps/web/components/public/step4-confirmation.tsx |  52 +++--
 apps/web/components/public/time-slot-grid.tsx     |  77 ++++---
 apps/web/components/ui/button.tsx                 |   2 +-
 apps/web/lib/business-hours.ts                    |  67 ++++++
 18 files changed, 721 insertions(+), 398 deletions(-)
```
(+16 archivos nuevos sin seguimiento, listados arriba. Los `login-error-copy*` que aparecen en `git status` son de M3.)

## 3. Verificación

### 3.1 Comandos (salida real)

```
TZ=UTC           npm test  ->  ℹ tests 231  ℹ suites 27  ℹ pass 231  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
TZ=Europe/Madrid npm test  ->  ℹ tests 231  ℹ suites 27  ℹ pass 231  ℹ fail 0  ℹ cancelled 0  ℹ skipped 0  ℹ todo 0
```
El total incluye los 129 previos, los tests que M3 añadió en paralelo y **mis 40** (`npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/{business-hours-diagnosis,public-funnel,public-format,public-copy,public-contrast}.test.ts` -> `tests 40 / pass 40 / fail 0` con `TZ=UTC` y `TZ=Europe/Madrid`).
Mutaciones de control (revertidas): quitar la guarda `earliestStart > openMin` de `pastLast` rompe 1 test; poner "Reservar ahora" en `step3.cta` rompe 2; hacer que un fallo de carga devuelva `emptyCatalog` rompe 1.

```
npm run typecheck    -> exit 0   (tsc api limpio; "next typegen && tsc --noEmit" web: "✓ Types generated successfully")
npm run lint:client  -> exit 0   (eslint sin salida)
npm run build:client -> exit 0   ("✓ Compiled successfully", "Finished TypeScript", "✓ Generating static pages (10/10)"; rutas /, /[slug], /clients, /login, /resources, /services, /settings, /team)
```
Los tres se ejecutaron dentro del cerrojo `/tmp/alpha-web.lock` (liberado con `trap`).

### 3.2 Navegador real (Chromium 1243 vía Playwright fuera del repo, `next dev` y también `next build && next start`)

API propia en :4300 (RESEND ficticia), web en :3300, Postgres real. Tenants nuevos `h12m5-*` (principal con nombre de **68 caracteres**, logo, 2 recursos, 4 servicios incl. uno gratuito y uno de 1500 min; `-empty-` sin servicios; `-broken-` con logo 404 y un recurso). No se borró nada. Suites: flujo real 32/32, envíos 13/13, estados 25/25, a11y/contraste/foco/sticky/overflow 36/36, navegación 11/11. Las de estados y a11y se repitieron contra el **build de producción** (`next start`): mismos 25/25 y 36/36. **Cero errores de consola/página** salvo los "Failed to load resource" del propio 4xx provocado a propósito (esperados).

- **Flujo de 3 pasos + paso 4 real:** POST real `201` con email -> paso 4 con "hoy a las HH:mm", badge "Pendiente de confirmación", frase `step4.emailLine`, recibo con teléfono y email, sin contador y sin "Cambiar". Sin email: 201 real (tras un fallo de red simulado y "Reintentar" con los mismos datos) -> sin `emailLine`. El body lleva `website: ""` (honeypot intacto) y `email` solo si se rellenó.
- **Primera tarjeta de servicio en el primer viewport (10a §8.5), medido:** 360×640, nombre de 68 caracteres con logo, primera tarjeta a **378 px** (portal actual, misma medición y mismos datos: **561 px**; `10a` estimaba 353). 1280×800: 341 px. Con el viewport útil de ~540 px, la tarjeta (72 px) entra entera. La contingencia K7 (H1 sin nombre) no hizo falta.
- **Sin scroll horizontal** a 320, 360, 768 y 1280 px en los pasos 1-3 con el nombre de 68 caracteres.
- **CTA sticky (móvil 360×640, paso 3):** `position: sticky`; su borde inferior = borde del viewport en scroll 0 y a mitad; al final del scroll queda a ras de página (sin hueco) y el último campo no queda tapado. En escritorio es estático.
- **Foco con teclado:** paso 1 (4 servicios), paso 2 (Cambiar, chips, 31 paradas con todos los slots), paso 3 (Cambiar servicio, Cambiar horario, 3 campos, CTA); todos `outline: solid 2px`, offset 2 px, color `--ink` (17,0:1 sobre `--muted`, 18,6:1 sobre `--surface`); el honeypot NUNCA recibe foco. Con `forcedColors: active` el foco sigue siendo un outline sólido de 2 px (A5).
- **Estados (los tres vacíos + carga):** cerrado hoy (paso 1 y paso 2), ya pasó la última hora (paso 1 y paso 2), no cabe el servicio (paso 2, con acción "Cambiar servicio" que vuelve al paso 1), catálogo vacío real, `LoadError` de servicios con `abort` y con HTTP 500 (y "Reintentar" recarga la lista), `LoadError` de recursos con reintento, logo roto (placa oculta), servicio gratuito (solo duración), un solo recurso (sin chips, sin recurso en el recibo).
- **Errores del backend mapeados (título real, nunca `error.message`):** REALES contra Postgres (startTime manipulado en vuelo): `400 VALIDATION_ERROR` ("Ese horario ya ha pasado."), `400 OUTSIDE_BUSINESS_HOURS` ("Ese horario queda fuera del horario del negocio."), `400 BOOKING_TOO_FAR_AHEAD` ("Todavía no aceptamos solicitudes para esa fecha."), `409 CONFLICT` ("Justo se han adelantado."), `429 RATE_LIMITED` ("Un momento, por favor."). Cada uno con su acción; "Elegir otro horario" lleva al paso 2 y los datos escritos siguen en el formulario. SIMULADOS (`route.fulfill`): `PENDING_LIMIT_REACHED`, `DAILY_LIMIT_REACHED`, `NOT_FOUND` ("Ver servicios" recarga el catálogo real), código desconocido/5xx y `NETWORK_ERROR`.
- **Navegación sin perder datos:** nombre/teléfono/email escritos sobreviven a "Cambiar servicio" (paso 3 -> 1 -> otro servicio -> 2 -> 3); el mismo servicio conserva el hueco, otro lo descarta; foco al H2 y scroll arriba en cada cambio de paso.
- **Dashboard sin regresión (captura antes/después):** con `button.tsx` de `HEAD` y con el nuevo, misma sesión y mismos datos, Panel y Ajustes son **idénticos píxel a píxel** (0 píxeles distintos en ambas); solo cambia el anillo de foco (antes: halo gris `ring-3` 1,67:1; ahora: outline `--ink` de 2 px). Capturas en `/tmp/h12m5/shots/dash-*` (fuera del repo).

### 3.3 Contraste con primarios extremos (mecanismo real `getPortalBrandColors`, medido en el navegador con estilos computados)

| Entrada | Resultado del mecanismo | Texto sobre el relleno | Texto slot/chip/CTA | Relleno vs página `--muted` | Relleno vs superficie | Borde del recibo vs página | Barra vs pista |
|---|---|---|---|---|---|---|---|
| muy claro `#FFF3A8` | ajustado -> `#9e8800` (mostaza) | negro | 5,98:1 | 3,13 | 3,42 | 3,13 | 2,61 |
| muy oscuro `#0A0F2C` | sin ajuste | blanco | 18,79:1 | 16,75 | 18,30 | 16,75 | 13,93 |
| saturado magenta `#FF0080` | sin ajuste | **negro** | 5,56:1 | 3,37 | 3,68 | 3,37 | 2,80 |
| saturado cian `#00D5FF` | ajustado -> `#0091ad` (teal) | negro | 5,65:1 | 3,31 | 3,62 | 3,31 | 2,75 |
| casi blanco `#F2F2F7` | ajustado -> `#8787b5` (lavanda) | negro | 6,16:1 | 3,04 | 3,32 | 3,04 | 2,53 |

Lectura: todo el texto sobre relleno cumple AA y todos los rellenos superan 3:1 contra ambos fondos. El mecanismo garantiza accesibilidad, no fidelidad: el pastel pasa a mostaza y el casi blanco a lavanda (ya previsto en `10a` §2.2; la cuota de marca es pequeña). **Una salvedad honesta:** con los primarios más claros (muy claro, casi blanco, cian, magenta) la barra de progreso tiene 2,5-2,8:1 contra su pista `--border` (< 3:1). Es una ayuda redundante (el paso n se dice también en texto, "Paso n de 3", y en `aria-label`), así que no bloquea información, pero no cumple 1.4.11 estrictamente en esa pieza. Corrección posible y barata: pista más oscura para la barra (fuera de mi alcance de tokens; lo dejo como decisión).

## 4. Resolución de K1-K11 y de A1-A5

K1 3 pasos + paso 4 sin contador y pista neutra (aria-hidden). K2 sin fuentes nuevas. K3 `secondaryColor` no usado. K4 nombre a 2 líneas con `title`, placa 48 px. K5 recibo persistente. K6 cadenas nuevas marcadas (§6). K7 H1 con nombre intacto (378 px, no hizo falta la contingencia). K8 frase de expectativa de 14 px `--ink` encima del CTA. K9 línea de confianza en pasos 2-4 (versión de Marketing). K10 email visible por defecto (variante colapsada no construida). K11 "Se paga en el negocio, no aquí." una sola vez sobre la lista.
A1 no hay texto "Elegir" ni marca como texto (`grep text-brand-primary components/public` = 0). A2 foco de botones = outline 2 px `--ink`. A3 `--border-strong` en inputs, chips, slots y filas. A4 `<html lang="es">`. A5 outline en vez de `box-shadow` (verificado con forced-colors). Título del banner de error en `--ink` (16,87:1 medido).

## 5. Desviaciones respecto a `10a`/`10b`, con motivo

1. **Colores de marca evaluados contra `--muted`, no contra `--surface`** (`lib/public-theme.ts`). La página es `--muted`; un pastel ajustado a 3:1 sobre `--surface` medía ~2,8:1 sobre la página. Mismo mecanismo, distinto fondo de referencia: el pastel queda un poco más oscuro (`#9e8800` en vez de `#a89100`).
2. **Mensajes de error de campo en `--ink` + icono `--destructive`**, no texto `--destructive`. `10a` los midió sobre `--surface` (4,78:1) pero el formulario está sobre `--muted` (4,38:1 < 4,5:1). Medido con la fórmula del propio mecanismo.
3. **CTA deshabilitado `bg-border` + `--ink-muted`** (en `10a`: `--muted` + `--ink-disabled`) y **esqueletos `bg-border`**: sobre la página `--muted` eran invisibles (el CTA deshabilitado desaparecía en escritorio).
4. **Aviso previo del paso 1 (`10b` S5) implementado** (cerrado / ya pasó la última hora sustituyen a la lista); si solo "no cabe" un servicio, no hay aviso (10b no da copy) y cada servicio lleva a su vacío del paso 2.
5. **Vacío "no cabe" con acción "Cambiar servicio"** (copy firmado `step2.back`); los otros dos vacíos no tienen acción posible (solo hoy).
6. **No construidos:** "Atrás" y "hasta HH:mm" (cadenas de la Dirección 3; la 1 no tiene ese elemento), `step3.summary` (sustituido por el recibo, K5), `step3.phone.softError` (C5, fuera de alcance), metadatos OG (T4; solo `meta.title` pasa por el diccionario), variante colapsada del email (K10).
7. **`useSyncExternalStore` para "hoy"** (no estaba en `10a`): el componente se renderiza también en servidor; leer `new Date()` en render provocó un error de hidratación real en la verificación (reloj distinto entre servidor y cliente). Snapshot de servidor fijo "open" + tic de 60 s.
8. **El botón "atrás" del navegador NO se intercepta** (`10b` H3 lo menciona): "atrás" es el "Cambiar" del recibo en cada paso. Integrar `history.pushState` con el router de Next 16 sin poder probarlo en móvil real me pareció más riesgo que beneficio; queda como mejora explícita.
9. **"Cambiar" del recibo con `mt-1`** (no margen negativo): con margen negativo su anillo de foco pisaba la etiqueta de la línea. Las líneas son ~12 px más altas.
10. **Logo `alt=""`** (decorativo; el nombre está al lado) en vez de `alt={nombre}` (lo leería dos veces).
11. **Título de los vacíos como `<h2>`** (sin foco): las pantallas sin lista no tenían ningún encabezado.
12. `booking-error-copy.ts` sin cambios; conserva "libre" en el cuerpo de `DEFAULT_COPY` ("Puede que tu horario siga libre") y "ha reservado" en `CONFLICT`: son textos ya firmados en `08c`/`10b` ("Sin cambios"), fuera de mi mandato, y el test léxico del diccionario no los cubre (son de otro módulo).

## 6. Cadenas SIN FIRMA DE MARKETING (marcadas en `lib/public-copy.ts#UNSIGNED_COPY_KEYS` y aquí)

| Clave | Texto | Origen |
|---|---|---|
| `ticket.title` | Tu solicitud | Diseño (`10a` 3.4) |
| `ticket.service` | Servicio | Diseño |
| `ticket.time` | Horario | Diseño |
| `ticket.contact` | Contacto | Diseño |
| `step2.group.morning` / `.afternoon` | Mañana / Tarde | Diseño (`10a` 5.4) |
| `ticket.time.value` | hoy a las {{time}} | Developers, compuesta del fragmento firmado "hoy a las {{hora}}" |
| `ticket.change.time.aria` | Cambiar horario | Developers (aria-label; la del servicio reutiliza `step2.back`, firmado) |
| `step2.loadError.title` | No hemos podido cargar las opciones de {{tenantName}}. | Developers (`10b` solo cubre la carga de servicios; cuerpo y acción reutilizan `step1.loadError.*`) |

Además `booking-error-copy.ts` mantiene, como antes, sin firma el cuerpo de `OUTSIDE_BUSINESS_HOURS` y todo `BOOKING_TOO_FAR_AHEAD` (título de `OUTSIDE_BUSINESS_HOURS` aprobado por el founder). `service.durationMin`/`service.price` son `service.meta` de `10b` partido en dos (mismas palabras).

## 7. Lo NO verificado (declarado)

- **Safari (iOS/macOS) y Firefox:** solo Chromium. Riesgos concretos: `mask` de las muescas del recibo, `color-mix`, `position: sticky` con teclado virtual, `outline` con `border-radius`.
- **Móvil real:** viewport emulado 360×640/320×700. El CTA sticky con el teclado abierto (en Android reduce el viewport; con nombres largos la barra ocupa ~150 px de 640), `env(safe-area-inset-bottom)` (sin `viewport-fit=cover` vale 0), barras del navegador, tacto (objetivos de 44 px medidos por CSS, no por dedo).
- **Lector de pantalla:** ninguno probado (NVDA/JAWS/VoiceOver/TalkBack). Solo comprobé árbol y atributos (`aria-*`, foco al H2, `role=alert`).
- Zoom 200-400 %, impresión, modo oscuro (el portal es solo claro, `color-scheme: light`), logos reales (PNG oscuro sobre transparente, muy apaisado, **logo blanco: invisible sobre la placa blanca**), latencia alta, pérdida de red a mitad del envío más allá del caso simulado, y la lectura del hueco de "hoy" en zonas distintas de `Europe/Madrid` (cubierto por tests de función pura, no en navegador).
- Los "simulados" de §3.2 (`PENDING_LIMIT_REACHED`, `DAILY_LIMIT_REACHED`, `NOT_FOUND`, 5xx) prueban el mapeo del front, no el backend.

## 8. Incidencias del entorno y bloqueos

Sin bloqueos. Incidencias: (a) mi API de :4300 murió sola una vez entre dos pasos (probablemente una limpieza de procesos del trabajo paralelo); añadí un arranque idempotente en mis scripts y no afectó a resultados. (b) `next start` toma `API_ORIGIN` del entorno en runtime para el layout y en build para el rewrite: hay que pasarlo a ambos. (c) Las pruebas de envío reales crearon 5 reservas `PENDING` en el tenant `h12m5-mubkzk0l` de la BD de desarrollo (no se borró nada, como pedía el encargo). Apagué mis servidores (API, logo, Next); Postgres intacto.

## 9. Siguientes pasos

1. Marketing firma o retira las 9 claves de §6.
2. Decidir el oscurecimiento de la pista de la barra de progreso (§3.3, < 3:1 con primarios claros) y el `history.pushState` (§5.8).
3. Probar en móvil real (iOS Safari, Android Chrome) el CTA sticky con el teclado abierto y con lector de pantalla; añadir `viewport-fit=cover` solo si se quiere el margen seguro.
4. M6 (fechas futuras) reutiliza `diagnoseSlots`/`getTodayStatus` (hoy son "solo hoy"), el recibo y las claves `step2.*` con la variante "con selector" de `10b`.
