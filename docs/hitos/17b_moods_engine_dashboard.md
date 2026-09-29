# Hito 17b — Motor de Moods + Bento Box del Dashboard

Proyecto: Core Reservas (SaaS multi-inquilino, marca blanca)
Fase: Hito 17a del tracker (`hito17-moods-engine-dashboard`), Fase 1a
Estado: Implementado, verificado en navegador real, sin commit
Autor: VP de Developers
Trabaja EN PARALELO con `hito17-finanzas-panel` (mismo repo, sin worktrees separados) — coordinación
por cerrojo de archivo (`/tmp/alpha-web.lock`) para `next dev`/`build`/`typecheck`/`lint:client` y por
propiedad de archivos (ver instrucciones de la tarea).

Fuentes leídas directamente antes de escribir código: `docs/hitos/16_blueprint_arquitectura_visual_conjunto.md`
(íntegro), `docs/hitos/16a_design_blueprint.md` (íntegro, incluida la tabla completa de los 3 Moods),
`docs/hitos/16c_dev_technical_feasibility.md` (íntegro), `apps/web/app/globals.css`,
`apps/web/lib/contrast.ts`, `apps/web/app/(dashboard)/layout.tsx`, `apps/web/app/(dashboard)/page.tsx`,
`apps/web/app/(dashboard)/resources/page.tsx`, `apps/web/app/(dashboard)/services/page.tsx`,
`apps/web/app/(dashboard)/settings/page.tsx`, `apps/web/components/dashboard/sidebar.tsx`,
`apps/web/components/ui/data-table.tsx`, `apps/web/booking-agenda-view.tsx` (patrón real de
`prefers-reduced-motion` vía JS), `apps/web/components/public/portal-header.tsx` (patrón real vía
`motion-reduce:`), `apps/api/src/schemas/tenant.schema.ts`, `apps/api/src/services/tenant.service.ts`,
`apps/api/src/validation/tenant.rules.ts`, `apps/api/src/repositories/tenant.repository.ts`,
`apps/api/src/controllers/tenant.controller.ts`, `prisma/schema.prisma`.

---

## 0. Resumen

Sistema de 3 "Moods" (`contemporaneo`/`editorial`/`artesanal`) elegible por Tenant desde `/settings`,
que cambia radios, espaciado, tipografía (dentro de `Geist`/`Geist Mono`, ya instaladas — cero fuentes
nuevas) y movimiento del Dashboard vía un atributo `data-mood` + custom properties CSS. El color de
marca (`getAccessibleBrandColors`) NUNCA cambia por Mood — sigue viniendo al 100% del `primaryColor`
del Tenant, en un canal `style` independiente. Se aplicó la filosofía Bento Box (`16a` §3) al panel
principal y a `/resources`, evaluando `/services` y decidiendo explícitamente NO convertirlo. Se añadió
una capa táctil (hover/foco/éxito/error) con `prefers-reduced-motion` respetado sin excepción, y el
enlace de navegación "Finanzas" en el sidebar. Persistencia sin migración (`Tenant.configJson.mood`).

**Un bug real de CSS se encontró y corrigió durante la verificación en navegador** (no solo leyendo
código): los tokens DERIVADOS de `@theme inline` (`--radius-lg`, etc.) se congelan en `:root` y no se
re-resuelven por Mood en un descendiente — solo el token BASE `--radius` cascada con normalidad.
Detalle en la sección 5.

---

## 1. Sistema de tokens `data-mood`

- Atributo en el `<div>` shell de `app/(dashboard)/layout.tsx` (NO en `<html>`: el Portal público
  `(public)/[slug]/` queda intacto, opción explícitamente permitida por `16c` §1.1).
- `app/globals.css`, bloque `[data-mood="contemporaneo"|"editorial"|"artesanal"]`: `--radius` (deriva
  TODA la escala `--radius-sm..4xl` vía `@theme inline`, cero clases Tailwind tocadas),
  `--radius-corner-accent` (solo `artesanal` lo usa con un valor distinto de `--radius`, la asimetría
  de esquina de `16a` §4.1/`16c` §4.3), escala `--space-xs..xl` NOMBRADA (nueva — antes no existía
  ningún `--space-*`, confirmado por `16c`), `--motion-duration-base`/`--motion-ease-base` (timing de
  confirmaciones/transiciones, varía por Mood), `--font-mood-heading*` (familia/peso/tracking/mayúsculas
  — `artesanal` reutiliza `--font-geist-mono` para titulares/datos per `16a` §4.1, es el Mood donde la
  segunda familia YA instalada es el diferenciador real, no un compromiso).
- `--motion-duration-hover` (120ms) y `--motion-duration-shake` (220ms) son Mood-INVARIANTES,
  definidos una sola vez en `:root` (`16a` §5.2: el hover ≤120ms es una regla universal, no por Mood).
- Valores concretos por Mood:

  | Token | Contemporáneo | Editorial | Artesanal |
  |---|---|---|---|
  | `--radius` | 0.625rem (= baseline previo, cero regresión) | 1.25rem | 0.875rem |
  | `--radius-corner-accent` | = `--radius-lg` (simétrico) | = `--radius-lg` (simétrico) | 0.25rem (asimétrico) |
  | `--space-unit` | 0.25rem | 0.30rem | 0.26rem |
  | `--motion-duration-base` | 200ms | 320ms | 240ms |
  | `--motion-ease-base` | `cubic-bezier(0.2,0,0,1)` | `ease-in-out` | `cubic-bezier(0.32,0.72,0,1)` |
  | `--motion-overshoot-ease` | (no definido) | (no definido) | `cubic-bezier(0.34,1.35,0.64,1)` |
  | `--font-mood-heading` | `--font-geist-sans` | `--font-geist-sans` | `--font-geist-mono` |
  | peso/tracking/case | 600 / -0.01em / normal | 500 / 0.01em / normal | 600 / 0em / **uppercase** |

- **Límite declarado (`16c` §1.2, no resuelto en esta fase):** `--space-*` alimenta SOLO las
  superficies Bento nuevas de este hito (KPIs, tarjetas de Recursos, selector de Mood) — no se
  retroactivó a cada `p-4`/`gap-3` existente en la app (proyecto aparte, Fase 6 de `16c`).

---

## 2. Persistencia — `Tenant.configJson.mood`, sin migración

- `apps/api/src/validation/tenant.rules.ts`: `MOOD_VALUES`/`isValidMood` (nuevo).
- `apps/api/src/schemas/tenant.schema.ts`: `updateTenantBrandingSchema` gana `mood: z.enum(MOOD_VALUES)`
  (`.partial().strict()`, mismo endpoint `PATCH /api/tenants/:id/branding` del Hito 7/17 — extensión,
  no endpoint nuevo).
- `apps/api/src/services/tenant.service.ts#updateTenantBranding`: único sitio que escribe
  `configJson.mood` — lee el `configJson` ACTUAL del tenant (narrowed defensivamente,
  `Prisma.JsonValue | null` nunca confiado) y hace `{ ...actual, mood }`, nunca reemplaza el objeto
  entero (cualquier otra clave futura sobrevive).
- `apps/web/lib/mood.ts#parseMood` (puro, testeado): narrows el `unknown` de
  `TenantBrandingDto.configJson` (nuevo campo, `apps/web/types/tenant.ts`) a un `Mood` real, default
  `"contemporaneo"` ante cualquier valor ausente/malformado.
- `apps/web/lib/api-server.ts#TenantBrandingInfo` gana `configJson: unknown` (mismo patrón que
  `businessHours`) — necesario para que `app/(dashboard)/layout.tsx` resuelva el Mood server-side, por
  request, antes del primer byte de HTML (misma disciplina que `getAccessibleBrandColors`, cero
  parpadeo de Mood incorrecto).

---

## 3. UI — selector de Mood + `coverImageUrl` en `/settings`

- `role="radiogroup"` de 3 `role="radio"`, cada opción con su PROPIA vista previa en vivo: una caja
  con `data-mood={value}` que re-dispara el motor de tokens REAL (no una maqueta dibujada a mano),
  teñida con el color de marca REAL del tenant (`getAccessibleBrandColors`, la misma que la vista
  previa de color ya calculaba). Copy (`lib/mood.ts#MOOD_LABELS`) deliberadamente agnóstico de nicho —
  el mapeo sector→Mood de `16a` NUNCA se expone aquí, per `16` §5.
- Campo `coverImageUrl` (URL, mismo patrón que `logoUrl`, sin validar host) cableado por primera vez —
  el backend ya lo aceptaba desde la migración previa de Hito 17.

---

## 4. Bento Box — decisiones por pantalla

- **`/` (panel principal):** los 3 `KpiCard` dejaron de ser 3 rectángulos iguales. "Pendientes" es la
  celda HERO (`tone="hero"`, `sm:col-span-2 sm:row-span-2`, tipografía del Mood, `data-tone="hero"`)
  porque es la que requiere acción humana (`16a` §3.1, ejemplo textual). "Reservas"/"Ingresos" son
  celdas secundarias. Es la ÚNICA celda con la esquina asimétrica de `artesanal` en producción (regla
  CSS pura `[data-mood="artesanal"] [data-tone="hero"]` en `globals.css`, cero JS Mood-aware en el
  componente — la cascada de atributos hace todo el trabajo).
- **`/resources`:** `DataTable` → grid de tarjetas Bento (`role="list"`/`role="listitem"`,
  `InitialsAvatar` nuevo con color determinista por NOMBRE, nunca por marca del tenant, per `16a`
  §3.2). Decisión: `Resource` es de baja cardinalidad (<20 típico) y una sola columna de texto puro —
  exactamente el caso que `16a` §3.2/§1.2 señala como el peor ejemplo de "tabla como salida por
  defecto de no decidir". Estado vacío = celda de pleno derecho con CTA "Crear el primero" (`16a`
  §3.2: "cero UI muerta"). Límite de rendimiento declarado y con nombre (`MAX_ANIMATED_CARDS = 40`,
  `16c` §3.2): por encima de 40 tarjetas visibles se desactiva la animación de hover.
- **`/services`:** `DataTable` se MANTUVO — decisión opuesta a `/resources`, razonada explícitamente
  en el código (no un olvido): `durationMin`/`price` son 2 columnas numéricas reales que se
  benefician de alineación tabular (`16a` §3.4, "cifras tabulares alineadas a la derecha");
  convertirlas a prosa dentro de una tarjeta sería una regresión para comparar servicios de un
  vistazo. `DataTable` ya renderiza con `rounded-lg` (clase Tailwind → `var(--radius)`), así que ya
  re-skinea por Mood con CERO cambios de código en esta pantalla.
- **Sidebar:** enlace nuevo "Finanzas" → `/finanzas` (la ruta la construye en paralelo el otro agente
  de este hito; `proxy.ts`/`RESERVED_TENANT_SLUGS` ya la registraban al momento de escribir esto — sin
  conflicto, verificado con `git status`/lectura directa de ambos archivos). Colapso del sidebar y
  hover de los ítems de navegación pasaron de `duration-150` fijo a los tokens de movimiento del Mood.

---

## 5. Hallazgo técnico real — `--radius-lg` se congela, `--radius` no

Durante la verificación en navegador (sección 7), medir `getComputedStyle(...).getPropertyValue('--radius-lg')`
en un elemento dentro de `[data-mood="artesanal"]` devolvía SIEMPRE `.625rem` (el valor de
Contemporáneo), mientras que `--radius` en el MISMO elemento devolvía correctamente `.875rem`. Causa:
`--radius-lg` (token derivado bajo `@theme inline`) se declara una sola vez, en `:root`, como
`var(--radius)` — el navegador sustituye esa referencia UNA VEZ, en `:root`, usando el `--radius` que
`:root` tiene en ESE MOMENTO; cualquier descendiente que no redeclare `--radius-lg` hereda la cadena
YA RESUELTA, sin volver a evaluar `var(--radius)` con el `--radius` más específico de su propio
ancestro `[data-mood]`. La utilidad `rounded-lg` de Tailwind NO cae en esta trampa porque `@theme
inline` compila la clase directamente a `border-radius: var(--radius)` en el CSS generado (verificado:
un elemento `rounded-lg` normal SÍ varía su `border-radius` computado por Mood — 10px/20px/14px, exactos
para 0.625rem/1.25rem/0.875rem). Solo el CSS/estilo INLINE escrito a mano en este hito (la esquina
asimétrica de la celda hero, el preview del selector de Mood) usaba `var(--radius-lg)` y por tanto se
congelaba. **Corregido en ambos sitios**, reemplazando por `var(--radius)` directamente. Regla dejada
por escrito en `apps/web/CLAUDE.md` para cualquier token nuevo Mood-dependiente futuro.

---

## 6. Capa táctil

- `.tactile-success` / `.tactile-error-shake` (nuevas, `app/globals.css`) — solo `transform`/`opacity`,
  `@keyframes` + `@media (prefers-reduced-motion: reduce) { animation: none }`. Aplicadas al mensaje
  "Cambios guardados" y al error de guardado en `/settings`.
- Hover de KPIs/tarjetas de Recursos: `transform: translateY` + `duration-[var(--motion-duration-hover)]`,
  nunca `width`/`height`/`padding` (límite de `16c` §3.1/§3.2).
- El foco sigue DOS patrones legítimos y PREEXISTENTES, no unificados en este hito porque ya eran
  correctos cada uno en su sitio: `components/ui/button.tsx` usa `outline` nativo nativo (decisión de
  Hito 12 M5, sobrevive a `forced-colors`) — el botón "Nueva reserva"/"Guardar" lo hereda sin cambios;
  el sidebar y el nuevo selector de Mood usan `focus-visible:ring-2` (box-shadow) — ambos verificados
  visibles con teclado real en los 3 Moods (sección 7).

---

## 7. Verificación

### 7.1 Node.js / TypeScript / lint / build

```
$ npm test
ℹ tests 335
ℹ suites 46
ℹ pass 335
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```
(el total previo documentado era 290; incluye las adiciones de AMBOS agentes de este hito — `mood.test.ts`
7 casos, `tenant.rules.test.ts` 2 casos nuevos de `isValidMood` — más las de `hito17-finanzas-panel`.)

```
$ npm run typecheck    # api + web (next typegen && tsc --noEmit)
> web@0.1.0 typecheck
> next typegen && tsc --noEmit
Generating route types...
✓ Types generated successfully
(sin errores)

$ npm run lint:client
> web@0.1.0 lint
> eslint
(sin salida = sin hallazgos)

$ npm run build:client
▲ Next.js 16.3.5 (Turbopack)
✓ Compiled successfully in 1962ms
✓ Generating static pages using 9 workers (11/11) in 129ms
Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /[slug]
├ ƒ /clients
├ ƒ /finanzas
├ ○ /login
├ ƒ /resources
├ ƒ /services
├ ƒ /settings
└ ƒ /team
```

Todos ejecutados bajo el cerrojo (`/tmp/alpha-web.lock`), liberado al terminar cada uso.

### 7.2 Navegador real (Chromium vía Playwright, instalado FUERA del repo en `/tmp/pw-verify-17a`,
nunca añadido a `package.json`)

Tenant real creado para esta verificación (`hito17a-verify`, Postgres real vía `apps/api` dev server
real, nunca detenido/reiniciado `core-reservas-db`): `primaryColor` alternado entre 2 extremos —
`#FFF3A8` (pálido) y `#0A0F2C` (muy oscuro), los mismos 2 casos límite que `10a`/`12d` ya usaban en su
metodología de 9 colores — para cada uno de los 3 Moods (6 combinaciones).

- **`data-mood` + `PATCH`/`GET` reales, persistencia confirmada:** para las 6 combinaciones, tras
  `PATCH /api/tenants/:id/branding` (guardar desde `/settings`) y una recarga completa de página (no
  solo estado de React), `document.querySelector('[data-mood]').dataset.mood` coincidió con el Mood
  guardado en los 6 casos, y `--radius` computado fue exactamente `.625rem`/`1.25rem`/`.875rem` según
  el Mood — prueba real de round-trip `PATCH` → Postgres (`configJson`) → `GET` (layout SSR) →
  `data-mood` en el HTML servido.
- **Radios/espaciado/capa táctil cambian de verdad (visual, no solo en tokens):** capturas de pantalla
  reales en `/tmp/pw-verify-17a/shots/` (fuera del repo) — `dashboard_<mood>_<color>.png` (6),
  `resources_<mood>_<color>.png` (6), `resources_cards_<mood>.png` (2, con 4 `Resource`s reales creados
  vía API para poblar la grilla), `hero_radius_artesanal_fixed.png` (celda hero con esquina
  visiblemente asimétrica — la superior-izquierda es sensiblemente más recta que las otras 3 — y el
  dígito "0" en Geist Mono, visiblemente distinto del sans de Contemporáneo/Editorial).
- **Foco de teclado visible en los 3 Moods:** `Button` (native `outline: solid`, verificado vía
  `getComputedStyle`) y el selector de Mood (box-shadow ring de 2px blanco + 4px de color), ambos
  confirmados NO `none` en Contemporáneo/Editorial/Artesanal.
- **`prefers-reduced-motion: reduce` respetado:** con `browser.newContext({ reducedMotion: "reduce" })`,
  `getComputedStyle(heroCard).transitionDuration` midió `"0s"` (vs. `"0.12s"` sin la preferencia) —
  confirma que la transición de hover se desactiva de verdad, no solo por convención de clase.
- **Contraste de marca, 2 primarios extremos × 3 Moods:** las 6 combinaciones renderizaron el botón
  "Nueva reserva"/insignias de marca con el color YA CORREGIDO por `getAccessibleBrandColors` (visible
  en las capturas: el pálido `#FFF3A8` se oscurece automáticamente, el `#0A0F2C` se usa casi tal cual) —
  ningún Mood alteró ese mecanismo (verificación visual + el hecho de que `lib/contrast.ts` no fue
  tocado por este hito).

### 7.3 Bug real encontrado y corregido durante esta verificación

Documentado en la sección 5 (`--radius-lg` congelado). Sin la verificación en navegador real, este bug
habría pasado typecheck/lint/build limpio (es TypeScript/CSS sintácticamente válido) y solo se habría
notado por un usuario real viendo que la celda hero de Artesanal no tenía ninguna esquina distinta.

### 7.4 Explícitamente NO verificado (declarado, no ocultado)

- Safari/Firefox — solo Chromium (vía Playwright).
- Dispositivo móvil real — solo viewport de escritorio/laptop emulado.
- Lector de pantalla — no se probó con VoiceOver/NVDA; el `role="radiogroup"`/`role="radio"` del
  selector de Mood y el `role="list"`/`role="listitem"` de las tarjetas de Recursos siguen el patrón
  ARIA correcto por convención, pero no se escuchó con un lector real.
- `next start` (build de producción real) — solo `next build` + `next dev` se probaron en navegador;
  el build en sí se verificó limpio (sección 7.1) pero no se arrancó y navegó en modo `start`.
- Verificación repetida de los "9 colores extremos" completos de `10a`/`12d` por cada Mood — solo se
  repitieron los 2 más extremos (pálido/muy oscuro), no los 9, por alcance de tiempo de esta ronda.

---

## 8. `git diff --stat` (archivos de este hito, excluyendo lo que edita el agente paralelo de Finanzas)

```
 apps/api/src/schemas/tenant.schema.ts       |  48 ++++--
 apps/api/src/services/tenant.service.ts     |  61 ++++++--
 apps/api/src/validation/tenant.rules.ts     |  29 ++++
 apps/web/CLAUDE.md                          | 140 ++++++++++++++++++
 apps/web/app/(dashboard)/layout.tsx         |  18 ++-
 apps/web/app/(dashboard)/page.tsx           |  94 ++++++++++--
 apps/web/app/(dashboard)/resources/page.tsx |  97 +++++++-----
 apps/web/app/(dashboard)/services/page.tsx  |  15 ++
 apps/web/app/(dashboard)/settings/page.tsx  | 194 +++++++++++++++++++++++-
 apps/web/app/globals.css                    | 222 ++++++++++++++++++++++++++++
 apps/web/components/dashboard/sidebar.tsx   |  24 ++-
 apps/web/lib/api-server.ts                  |   7 +
 apps/web/types/tenant.ts                    |  20 +++
 docs/architecture.md                        |  66 +++++++++
 14 files changed, 963 insertions(+), 72 deletions(-)
```

Archivos NUEVOS de este hito (no en el diff anterior por ser untracked):
`apps/api/src/validation/tenant.rules.test.ts` (extendido, no nuevo — 68 líneas totales, 2 tests de
Mood añadidos a un archivo que el agente paralelo de Finanzas también había tocado para `currencyCode`),
`apps/web/lib/mood.ts` (66 líneas), `apps/web/lib/mood.test.ts` (42 líneas),
`apps/web/components/dashboard/initials-avatar.tsx` (57 líneas), y este mismo documento.

**No incluido en este stat** (pertenece al agente paralelo `hito17-finanzas-panel`, verificado por
`git status` y por el contenido real de los archivos antes de escribir esto): `apps/api/CLAUDE.md`,
`apps/api/src/{controllers,repositories,routes,services,validation}/finance-analytics.*`,
`apps/web/app/(dashboard)/finanzas/**`, `apps/web/lib/finanzas-*`, `apps/web/types/finance.ts`,
`docs/hitos/17c_finanzas_panel.md`.

---

## 9. Desviaciones y bloqueos

- **Ninguna desviación de alcance no autorizada.** Todo lo construido está dentro de la propiedad de
  archivos asignada en el brief de esta tarea.
- **Un incidente de coordinación real, encontrado y corregido en el propio proceso de este hito:** el
  comando que arrancó `next dev` para la verificación en navegador adquirió el cerrojo
  (`/tmp/alpha-web.lock`) pero no lo liberó al terminar de arrancar el servidor (olvido de un `trap`),
  dejándolo retenido varios minutos y bloqueando una verificación posterior propia (`typecheck`/`lint:client`
  en cola, confirmado por logs). Corregido deteniendo el servidor `next dev` y liberando el cerrojo en
  cuanto la verificación visual terminó; el `typecheck`/`lint:client` en cola se completó correctamente
  después. Declarado aquí sin suavizar porque es exactamente el tipo de error que la regla de
  coordinación de esta tarea existe para prevenir — no hay evidencia de que haya afectado al trabajo
  del agente paralelo (su propio dev server de `apps/api` y sus pruebas de Finanzas se completaron con
  normalidad, visibles en los logs compartidos de `apps/api`), pero el riesgo fue real.
- **Espaciado no retroactivado (`16c` §1.2):** declarado como limitación, no como "hecho pero
  incompleto" — es trabajo de proyecto aparte, nunca se prometió en el alcance de esta ronda.
- **Autohospedado de tipografías reales:** explícitamente fuera de alcance (Fase 2 del founder),
  respetado en su totalidad — cero fuentes nuevas, cero `next/font/local`, cero archivo en
  `public/fonts/`.

## 10. Próximos pasos sugeridos (no ejecutados aquí)

1. Repetir la verificación de contraste con los 9 colores extremos completos de `10a`/`12d` por cada
   Mood (hoy solo 2 de 9).
2. Verificar en Safari/Firefox y con un lector de pantalla real.
3. Decidir si la escala `--space-*` se retroactiva al resto de la app (proyecto aparte, `16c` Fase 6).
4. Fase 2 del founder: elegir tipografías reales por Mood y construir el autohospedado.
