# Hito 18c — Portal Público: split-screen editorial en escritorio ancho

**Autor:** Developers, Task Force Core Reservas
**Tarea del tracker:** `hito18-portal-splitscreen` (en paralelo con `hito18-fonts-selfhost`, que
define las variables de tipografía real por Mood — este hito las consume sin tocar sus archivos)
**Fuentes leídas íntegras antes de escribir código:** `docs/hitos/16a_design_blueprint.md` §2 (Portal
editorial/split-screen), `docs/hitos/16b_marketing_cro_review.md` (íntegro, en particular §1.2-1.3 y
la tabla de veredictos §4), `docs/hitos/10a_portal_redesign_design.md` §3 (Dirección 1 "Recibo",
contenedor real de escritorio), `apps/web/lib/contrast.ts`, `apps/web/app/(public)/[slug]/page.tsx`,
`apps/web/components/public/**`, `apps/web/types/tenant.ts`, `apps/web/types/public.ts`,
`apps/api/src/controllers/public-tenant.controller.ts`, `apps/web/CLAUDE.md` (sección del motor de
Moods, Hito 17a).

---

## 1. Qué pedía `16a`/`16b`, y qué se construyó

`16a` §2 propone dividir el viewport en dos mitades verticales en escritorio ancho: la izquierda una
superficie inmersiva de identidad del negocio (foto de portada, o su fallback tipográfico), la derecha
exactamente el mismo recibo/formulario de 4 pasos de la Dirección 1, sin cambios. `16b` aprobó la
dirección con 2 ajustes obligatorios que esta implementación incorpora explícitamente, no de forma
implícita:

1. **§1.2 (ajuste obligatorio):** fijar un ancho mínimo de contenido para la columna del formulario —
   recomendado, no menos que los 960px de `10a` §3.3 — o subir el breakpoint de activación por encima
   de 1280px. **Implementado: ambas cosas a la vez.** La columna del formulario está fijada a
   EXACTAMENTE 960px (nunca una proporción, nunca "hasta un mínimo de"), y el breakpoint de activación
   del split es `1440px` — no 1280px — derivado matemáticamente: `1440 - 960 = 480px`, el mínimo
   elegido para el panel de imagen (por debajo de eso, "split-screen" leería como una astilla, no una
   mitad inmersiva).
2. **§1.3/§4 (ajuste obligatorio):** techo de peso visual para el panel izquierdo (nunca debe pesar
   más, medido, que el H1+CTA de la derecha) y extensión de la regla de nombres de 60+ caracteres de
   `10a`/`10b` §8.5 a esta superficie mayor. **Implementado:** el panel es `aria-hidden` completo (no
   compite por la lectura accesible en absoluto), el nombre tipográfico usa peso 500 (contra el 700
   del H1) y opacidad reducida (`text-ink/75`), y un nombre largo se recorta con `line-clamp` +
   `break-words` en vez de desbordar o dominar la pantalla.

## 2. Archivos tocados/creados

| Archivo | Qué cambió |
|---|---|
| `apps/web/components/public/portal-cover-panel.tsx` | **Nuevo.** `PortalCoverPanel` — las 3 variantes de degradación (foto / logo+tipografía / solo tipografía), con toda la disciplina de `16a`/`16b` documentada inline. |
| `apps/web/app/(public)/[slug]/page.tsx` | Envuelve el `<main>` existente (sin tocar su contenido interno) en un `<div>` que solo se convierte en fila flex a partir de `min-[1440px]:`, con `PortalCoverPanel` como hermano izquierdo. Cero cambios de lógica de estado, cero cambio de props hacia los componentes de los 4 pasos. |
| `apps/web/types/public.ts` | `PublicTenantDto` gana `coverImageUrl?: string \| null` — SOLO el tipo, documentado como no enviado aún por el backend (ver §5, Bloqueo). |
| `apps/web/CLAUDE.md` | Sección nueva al final, "Portal público — split-screen de escritorio ancho". |
| `docs/architecture.md` | Sección nueva al final, mismo contenido resumido a nivel de arquitectura. |
| `docs/hitos/18c_portal_splitscreen.md` | Este documento. |

Ningún archivo de `apps/api`, `apps/web/app/layout.tsx`, `apps/web/app/globals.css`,
`apps/web/app/(dashboard)/**`, `apps/web/components/dashboard/**` tocado. `apps/web/app/globals.css`
no necesitó ninguna regla propia del portal — todo el CSS nuevo vive en clases Tailwind (algunas
arbitrarias, `color-mix`, `clamp`) dentro de `portal-cover-panel.tsx`, siguiendo el mismo patrón que
`components/public/styles.ts` ya usaba.

## 3. Restricciones de dominio — cumplidas

- **Terminología agnóstica de nicho:** ningún texto nuevo (el panel es `aria-hidden`, cero copy nuevo
  añadido al diccionario de `lib/public-copy.ts`).
- **"Solo 2 datos" intacta:** el formulario de 4 pasos no cambió una línea de lógica.
- **Honeypot intacto:** verificado en navegador real (§6).
- **Sin endpoints nuevos:** cero rutas nuevas en `apps/api`.
- **Sin dependencias nuevas:** `package.json` de `apps/web` sin tocar.
- **Sin migraciones:** `prisma/schema.prisma` sin tocar (`coverImageUrl` ya existía desde Hito 17a).
- **TS estricto sin `any`:** un único `as CSSProperties["textTransform"]` (cast a un tipo concreto y
  conocido, nunca `any`) para poder pasar `var(--font-mood-heading-transform, none)` como valor de
  `textTransform` — `CSSProperties` tipa esa propiedad como una unión cerrada de literales, pero una
  referencia a custom property es un valor de runtime perfectamente válido para ella.

## 4. Decisiones de implementación no fijadas explícitamente por `16a`/`16b`

`16a`/`16b` fijan principios y reglas, no números de layout exactos para todo. Estas son decisiones
propias de Developers, declaradas aquí para que quien las revise sepa cuáles son inventadas y por qué:

1. **Composición del layout: columna de formulario FIJA en 960px + panel de imagen `flex-1`,** en vez
   de una proporción como 55/45 (que `16b` también sugería como alternativa). Elegido porque garantiza
   la regla de `16b` §1.2 por construcción — no hay ningún ancho de viewport donde la columna del
   formulario pueda ser distinta de 960px, así que no hace falta verificar el caso límite en cada
   resolución nueva.
2. **Sin `position: sticky` en el panel de imagen.** Se consideró (un patrón común de split-screen
   editorial: la imagen fija mientras el formulario hace scroll) pero se descartó para mantener la
   superficie de riesgo mínima en un solo hito — el recibo ya usa `sticky` en su propia columna, y
   apilar un segundo elemento `sticky` con otro `top`/otra `height` es la clase de interacción que
   necesita su propia ronda de verificación dedicada. Implementado en su lugar: `items-stretch` (la
   imagen iguala la altura del contenido del formulario) con un suelo de `min-h-[640px]` para que
   nunca sea una tira corta en el Paso 1.
3. **Velo de marca sobre la foto: `color-mix(in oklab, var(--brand-primary) 20%, transparent)`.**
   `16a` §2.3 pide "baja opacidad", sin fijar el porcentaje — 20% se eligió y se verificó visualmente
   (captura `10-cover-image-real.png`) por dar una tinción de marca reconocible sin oscurecer la foto.
4. **Tinte de fondo del panel sin foto: `color-mix(in oklab, var(--brand-primary) 14%, var(--surface))`.**
   Más fuerte que el 8% que `styles.ts#HOVER_TINT` ya usa para un hover puntual (superficie pequeña),
   coherente con lo que `16a` §2.3 pide ("una versión de mayor porcentaje para una superficie grande a
   verificar contraste") — verificado con 2 colores de marca extremos, contraste 6,98:1-7,83:1 (§6).
5. **Techo del logo: 220px.** `16a` §2.3 pide "una escala mucho mayor que los 48px del recibo" sin fijar
   un número — 220px se eligió como un techo razonable para un panel de cientos de píxeles de ancho sin
   dominar la composición.

## 5. BLOQUEO declarado — `coverImageUrl` no llega al portal público hoy

`apps/api/src/controllers/public-tenant.controller.ts#getPublicTenant` construye su propio DTO
manualmente (7 campos: `slug`, `name`, `logoUrl`, `primaryColor`, `secondaryColor`, `timezone`,
`businessHours`) y **no incluye `coverImageUrl`** — confirmado leyendo el archivo real, no asumido de
memoria. El campo existe en el esquema (`Tenant.coverImageUrl`, Hito 17a) y ya es editable desde
`/settings` vía el endpoint AUTENTICADO `PATCH /api/tenants/:id/branding`, pero ese dato nunca llega
al `GET /api/public/tenants/:slug` anónimo que el portal usa.

**Consecuencia real:** hoy, en producción, el camino "foto real" de `PortalCoverPanel` es código
correcto y verificado (ver §6, inyección en el payload SSR) pero INALCANZABLE — todo tenant real
recibe siempre el fallback de logo/composición tipográfica, sea cual sea el valor real de
`Tenant.coverImageUrl` en la base de datos.

**Por qué no se corrigió aquí:** extender ese DTO es un cambio de una línea en `apps/api`, pero queda
fuera de la propiedad de archivos asignada a esta tarea (`apps/web/components/public/**`/
`apps/web/app/(public)/**` solamente) y de la coordinación de esta ronda (el otro agente en paralelo
trabaja en `apps/web`, no en `apps/api`). No es un endpoint nuevo (no dispara el gate 4.4 del
`CLAUDE.md` raíz literalmente), pero SÍ es exponer un dato nuevo en una superficie pública anónima —
me parece razonable que pase por una revisión explícita antes de construirse, aunque sea pequeña.

**Acción propuesta:** [Acción] Extender `PublicTenantDto`/`getPublicTenant` en
`apps/api/src/controllers/public-tenant.controller.ts` para incluir `coverImageUrl: string | null`
(mismo patrón que `logoUrl`, ya público). + [Archivos afectados] `apps/api/src/controllers/public-tenant.controller.ts`
(1 línea de tipo + 1 línea de asignación). + [Riesgo potencial] Ninguno de seguridad (el campo ya es
una URL externa sin validar el host, igual que `logoUrl`, que ya es público) — el único efecto es que
el portal empieza a poder mostrar la foto que el tenant ya subió desde `/settings`.

## 6. Verificación en navegador real (Chromium/Playwright, fuera del repo, contra Postgres real)

**Datos reales, nunca inventados/mockeados a nivel de aplicación:** 7 `Tenant`s creados vía
`POST /api/tenants` real (`X-Platform-Key`), cada uno con un `Operator` (`seed:operator`), un
`Service` y un `Resource` reales creados vía `POST /api/services`/`POST /api/resources` autenticados:

| slug | primaryColor | logoUrl | nombre | Propósito |
|---|---|---|---|---|
| `h18-split-default` | `#2F5BFF` | — | Centro de Bienestar Aurora | Caso por defecto (fallback tipográfico) |
| `h18-split-pale` | `#FFF3A8` | — | Spa Luz de Luna | Contraste con color de marca extremo claro |
| `h18-split-dark` | `#0A0F2C` | — | Estudio Sombra Negra | Contraste con color de marca extremo oscuro |
| `h18-split-logo-small` | `#FF6A00` | 48×48px real | Barberia El Corte | Logo NO escalado por encima de su resolución nativa |
| `h18-split-logo-large` | `#15803d` | 900×900px real | Clinica Integral | Logo capado al techo de 220px |
| `h18-split-longname` | `#1D4ED8` | — | 75 caracteres reales | Regla de nombres largos |
| `h18-split-cover` | `#B02A37` | — | Estudio Nordico | Foto real (inyectada, ver Bloqueo §5) |

**Resultado: 27/27 comprobaciones automatizadas en Playwright, todas pasando** (script y capturas
conservados fuera del repo, `/tmp/hito18-pw/verify.js` + `/tmp/hito18-shots/*.png`):

1. `1600px`: panel de portada visible, columna de formulario = **960px exactos**, panel de imagen =
   **640px exactos** (1600-960), arrancando en `x=0`.
2. `1440px` (el propio breakpoint): columna de formulario = 960px exactos, panel de imagen = **480px
   exactos** (el suelo de diseño, 1440-960).
3. `1439px` (un píxel por debajo del breakpoint): panel de portada **NO** visible; el layout de
   escritorio existente (960px centrado, sin split) sigue funcionando sin cambios.
4. `375×812` y `360×640`: panel de portada no visible, **sin scroll horizontal** en ninguno de los dos
   (`scrollWidth === clientWidth`), primera tarjeta accionable dentro del primer viewport
   (`bottom=395.875px` a 360×640, cumpliendo el criterio histórico de `10a`/`10b` §8.5).
5. **Comparación antes/después real, no asumida:** build de producción del commit previo a este hito
   (`git stash` de los 3 archivos tocados, `next build` + `next start`, capturas a 375/360/1600px)
   comparado a nivel de PÍXEL (`PIL.ImageChops.difference`) contra el build con este hito aplicado —
   **diferencia de píxeles = 0 en 375px y 360px** (`diff bbox: None` en ambos). El escritorio a 1600px
   sí difiere, como se espera (ahí es donde el split-screen aparece).
6. **Contraste del panel tipográfico con 2 colores de marca extremos**, calculado en el propio
   navegador (`canvas` 2D para forzar la conversión de `oklab()`/`color-mix()` a sRGB, no una regex
   sobre el string de color — la primera versión de este mismo test tenía ese bug y daba un falso
   negativo, corregido antes de reportar el resultado): `#FFF3A8` → **7,83:1**; `#0A0F2C` → **6,98:1**.
   Ambos muy por encima del suelo AA (4,5:1) para lo que además es texto decorativo/`aria-hidden`.
7. Logo de 48×48px real: renderiza a **48×48px exactos** (no escalado). Logo de 900×900px real:
   renderiza a **220×220px** (capado al techo, nunca al revés).
8. Nombre de 75 caracteres reales: sin scroll horizontal a 1600px, el bloque de texto nunca excede el
   ancho del panel (528px de texto dentro de un panel de 640px), y la cabecera (componente NO tocado)
   sigue llevando el nombre COMPLETO en su atributo `title` (verificado, 75 caracteres).
9. **Foto real (inyectada en el documento SSR ya servido — ver §5 para por qué no se pudo probar
   contra el DTO público real):** `naturalWidth > 0` tras cargar, y el `<img>` llena el panel al
   píxel (`640×640` contra un panel de `640×640`).
10. **Foto rota (`data:` URI corrupta) → cae al fallback tipográfico:** el nombre tipográfico vuelve a
    ser visible y el `<img>` desaparece del DOM (`imgCount=0`), mismo patrón `onError` que
    `portal-header.tsx#TenantLogo` ya usaba.
11. **Foco de teclado:** `Tab` mueve el foco (confirmado por `document.activeElement`), y aparece un
    `outline` visible en al menos uno de los primeros 8 controles tabulables.
12. **Honeypot:** tras servicio → horario → llegar al Paso 3, el campo honeypot (`tabindex="-1"`) sigue
    presente en el DOM — estructura sin cambios.

### Nota metodológica: dos bugs de mi propio arnés de pruebas, encontrados y corregidos ANTES de reportar

Siguiendo la misma exigencia que la ronda anterior (3 bugs de integración que Playwright no detectó a
la primera):

1. **Interceptar `page.route` sobre `/api/public/tenants/:slug` nunca disparaba.** El tenant se
   resuelve en un Server Component (`layout.tsx`, `await getPublicTenant(slug)`), nunca vía un
   `fetch`/XHR del navegador — no hay nada que un `page.route` sobre esa URL pueda interceptar. Se
   corrigió interceptando el DOCUMENTO HTML servido (donde el tenant SÍ viaja, serializado en el
   payload RSC) e inyectando el campo con una sustitución de texto dirigida, verificada con un script
   de depuración aparte antes de confiar en el resultado.
2. **Imágenes servidas desde un segundo puerto local (`localhost:8123`) fallaban de forma
   intermitente** con "blocked by CORS policy: Permission was denied for this request to access the
   `loopback` address space" — un artefacto de la política de acceso a red local de Chromium en
   contexto automatizado/headless, no un bug de `CoverImage`. Confirmado con `page.on("pageerror")`/
   `page.on("console")` en un script de depuración aparte. Corregido usando `data:` URIs (sin origen
   de red en absoluto) para las 2 pruebas de imagen de portada — mismo código React ejercitado, cero
   dependencia de red.

### NO verificado (declarado explícitamente, no omitido)

- Safari/Firefox — solo Chromium.
- Lector de pantalla — el panel es `aria-hidden`, así que no debería anunciarse nada nuevo, pero no se
  probó con un lector real.
- Dispositivo móvil físico real (solo emulación de viewport en Chromium).
- **`coverImageUrl` real contra el DTO público de producción** — bloqueado, ver §5. Lo que SÍ se
  verificó es el componente React real con datos inyectados a nivel de documento SSR, que ejercita
  exactamente el mismo código (`CoverImage`, `onError`, el cálculo de `hasCoverImage`) que correría
  con datos reales del backend.
- Los 3 Moods visualmente en el portal — confirmado explícitamente que **no aplica hoy**:
  `[data-mood]` solo existe en el `<div>` shell de `app/(dashboard)/layout.tsx` (leído en
  `apps/web/CLAUDE.md`, sección del motor de Moods, Hito 17a: "deliberadamente NO en `<html>`, para no
  tocar el Portal público"), así que `var(--font-mood-heading, ...)` en `PortalCoverPanel` siempre
  resuelve a su valor de reserva, `--font-geist-sans` — verificado indirectamente (ningún elemento del
  árbol del portal tiene el atributo `data-mood`, y las capturas muestran la misma familia tipográfica
  que el resto del portal en los 3 tenants de prueba).

## 7. Checks del proyecto — salida exacta

Ejecutados con el cerrojo de `/tmp/alpha-web.lock` sostenido durante toda la secuencia
(`until mkdir /tmp/alpha-web.lock 2>/dev/null; do sleep 10; done` ... `rmdir /tmp/alpha-web.lock`),
en el estado final del árbol de trabajo (incluye los cambios concurrentes del otro agente,
`hito18-fonts-selfhost`, ya mezclados en disco):

```bash
$ npm run typecheck --workspace=apps/web
> web@0.1.0 typecheck
> next typegen && tsc --noEmit
Generating route types...
✓ Types generated successfully
# exit 0, cero errores

$ npm run lint --workspace=apps/web
> web@0.1.0 lint
> eslint
# exit 0, cero warnings/errores

$ npm test
ℹ tests 335
ℹ suites 46
ℹ pass 335
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
# exit 0

$ npm run build --workspace=apps/web
▲ Next.js 16.3.5 (Turbopack)
✓ Compiled successfully in 282ms
✓ Generating static pages using 9 workers (11/11)
Route (app): / ○/_not-found ƒ/[slug] ƒ/clients ƒ/finanzas ○/login ƒ/resources ƒ/services ƒ/settings ƒ/team
# exit 0
```

Los 4 comandos se ejecutaron una PRIMERA vez sobre mi propio código en aislamiento y una SEGUNDA vez
(typecheck/lint/test, más 2 builds adicionales para el par antes/después) tras que el otro agente
depositara sus cambios en disco — ambas rondas en verde, sin ningún conflicto de tipos ni de lint
entre ambos hitos.

## 8. Desviaciones respecto al encargo

- **Breakpoint 1440px en vez de "≥1280px"** — no es una desviación real, es la corrección que `16b`
  §1.2/§4 pedía explícitamente («elevar el breakpoint por encima de 1280px»); documentado en detalle
  en §1 y §4 arriba.
- **`coverImageUrl` no verificable end-to-end contra el DTO público real** — bloqueo estructural fuera
  de la propiedad de archivos de esta tarea, declarado en §5, no rodeado con un cambio no autorizado a
  `apps/api`.
- Ninguna otra desviación de las restricciones de dominio, gates o propiedad de archivos.

## 9. Cierre — BLOQUEO de §5 resuelto (`hito18-expose-cover-image`, 2026-09-29)

La acción propuesta en §5 se ejecutó tal cual estaba planteada: `apps/api/src/controllers/public-tenant.controller.ts#getPublicTenant`
gana `coverImageUrl: string | null` en `PublicTenantDto`, mapeado directamente desde
`tenant.coverImageUrl` (mismo patrón que `logoUrl`, sin validar el host — igual que la migración
original de Hito 17a tampoco lo hizo). `apps/web/types/public.ts#PublicTenantDto.coverImageUrl` pasó de
opcional (`?:`, "tipo, no dato") a obligatorio, coincidiendo byte a byte con lo que el backend real
devuelve ahora. Ningún otro archivo tocado — en particular, `PortalCoverPanel` (§1/§4) no cambió una
línea; su doc comment interno ("100% de los tenants no tienen `coverImageUrl` en el wire todavía") quedó
desactualizado por este cierre pero no se tocó, por estar fuera de la restricción explícita de esta
tarea de solo modificar ese archivo ante un fallo real (no había ninguno).

**Verificación real contra Postgres** (tenant de prueba `h18-cover-verify`, creado vía
`POST /api/tenants` + `PATCH /api/tenants/:id/branding` autenticado, nunca datos inventados):
`GET /api/public/tenants/h18-cover-verify` devuelve `coverImageUrl` como cadena real cuando está fijado,
y como `null` EXPLÍCITO (nunca omitido) cuando no lo está. `tsc`/`eslint`/`build:server` limpios; los
335 `node:test` del monorepo siguen en verde.

**Verificación en navegador real** (Chromium/Playwright, ≥1440px, contra el portal real corriendo sobre
esta misma base de datos): con `coverImageUrl` fijado a una foto real cargable, `PortalCoverPanel`
renderiza la foto real a pantalla completa con el velo de marca — el camino que §5/§6 solo habían
podido verificar por inyección SSR ahora es alcanzable end-to-end en producción. Con `coverImageUrl` en
`null`, el fallback tipográfico se sigue renderizando exactamente igual que antes de este cierre (sin
regresión). El BLOQUEO de §5 queda cerrado.

- [x] Split-screen visible solo en el breakpoint correcto (1440px, verificado con el píxel exacto a
      1439/1440px), con la justificación numérica completa de por qué no es 1280px.
- [x] Móvil idéntico al de antes de este hito — diff de píxeles `0` en una comparación antes/después
      real (build del commit previo vs. build con el hito aplicado), no solo una inspección visual.
- [x] Columna del formulario medida en píxeles reales, nunca por debajo de 960px (de hecho, siempre
      exactamente 960px por construcción).
- [x] Fallback tipográfico correcto con un nombre de negocio real de 75 caracteres, sin romper el
      layout, con techo de peso visual medido (contraste 6,98:1-7,83:1 en 2 colores extremos).
- [x] Imagen real cargada cuando `coverImageUrl` existe (verificado con inyección SSR, ver §5/§6 para
      el porqué); fallback correcto cuando la imagen falla al cargar (verificado con una imagen rota
      real).
- [x] Foco de teclado y honeypot siguen funcionando.
- [x] `npm test`, `npm run typecheck`, `npm run lint:client`, `npm run build:client` limpios (salida
      exacta en §7).
- [x] Lo NO verificado está declarado explícitamente (§6), no omitido.
- [x] Terminología agnóstica de nicho, "solo 2 datos", honeypot, sin endpoints/dependencias/migraciones
      nuevas — todo intacto.
