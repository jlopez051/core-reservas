# Hito 16c — Viabilidad técnica: motor de Moods, animación y riesgos del Blueprint

Proyecto: Core Reservas (SaaS multi-inquilino, marca blanca)
Fase: Hito 16 (Dev) — **solo análisis, cero código tocado** (ningún archivo de `apps/` ni `prisma/` fue
modificado; tarea de solo lectura y documentación)
Estado: Análisis de viabilidad técnica — responde al Blueprint de Diseño (`16a`) desde la arquitectura REAL
Autor: VP de Developers, Task Force Core Reservas
HEAD auditado: `450b7ea`
Fuentes leídas directamente (no de memoria): `docs/hitos/16a_design_blueprint.md` (íntegro),
`apps/web/app/globals.css`, `apps/web/lib/contrast.ts`, `apps/web/package.json`, `apps/web/app/layout.tsx`,
`apps/web/app/(dashboard)/layout.tsx`, `apps/web/CLAUDE.md`, `apps/web/app/(dashboard)/booking-agenda-view.tsx`
(uso real de `prefers-reduced-motion`), `apps/web/components/public/portal-header.tsx` (uso real de
`motion-reduce:`), `apps/web/components/public/styles.ts` (patrón real de `color-mix` de marca),
`prisma/schema.prisma` (modelo `Tenant` completo), verificado con grep que no existe `tailwind.config.*`
en el repo.

---

## 0. Resumen ejecutivo

El Blueprint de `16a` es técnicamente coherente y, en su mayor parte, construible sobre lo que ya existe —
pero dos de sus propias afirmaciones sobre el estado actual del código no se sostienen al leer los archivos
reales, y las señalo aquí sin suavizarlas porque cambian el coste de la Fase de motion:

1. **No existen hoy tokens de movimiento** (`--duration-fast`, `--duration-base`, `--ease-out`) en
   `globals.css`, a pesar de que `16a` §5.1 afirma que "`10a` §7.2 ya define tokens de movimiento reales y
   en producción". Lo que existe de verdad son duraciones sueltas escritas a mano en clases de Tailwind
   (`transition-[width] duration-200 ease-out motion-reduce:transition-none` en
   `components/public/portal-header.tsx:111`) repetidas componente a componente, y un segundo mecanismo
   distinto de reduced-motion vía `window.matchMedia` en JS (`booking-agenda-view.tsx:130`). Son dos técnicas
   reales y correctas, pero no son un sistema de tokens — construir "el Mood cambia la personalidad del
   movimiento" requiere crear esa capa de tokens desde cero, no reescalar una que ya existe.
2. **`next/font/google` (usado hoy en `app/layout.tsx` para Geist/Geist Mono) no admite parámetros dinámicos
   en tiempo de ejecución** — es una macro que Next.js resuelve en build a partir de argumentos literales
   estáticos. No es posible pedirle a `next/font/google` "carga la familia del Mood de este tenant" por
   request. Esto invalida, tal cual está planteado, el punto que el propio Blueprint marca como obligatorio
   en `16a` §6.1.3 ("cargar solo la fuente del Mood activo del tenant, verificar con `next build`"): con
   `next/font/google` la única forma de cumplirlo es autohospedar los 3 tipos de letra como archivos
   estáticos y servirlos con un `<link rel="preload">`/`@font-face` inyectado server-side según el Mood
   resuelto — un mecanismo nuevo, no una extensión del que ya existe. Ver sección 1.3.

El resto del sistema es una base sólida para los Moods: Tailwind v4 sin `tailwind.config.*` (confirmado por
`find`, cero resultados) con `@theme inline` 100% en CSS (`globals.css:21-92`) es exactamente el modelo que
hace viable un interruptor por atributo `data-mood` sin JavaScript de tematización — y la escala de radios ya
deriva TODA de una sola variable (`--radius` → `--radius-sm..4xl` vía `calc()`, `globals.css:56-62`), lo cual
es, sin que el Blueprint lo sepa, el mejor punto de apalancamiento posible para dos de los tres Moods. El
mecanismo de marca (`getAccessibleBrandColors`, inyectado como `style` inline en
`app/(dashboard)/layout.tsx:41-46`) vive en un namespace de tokens completamente distinto (`--brand-*`,
`--primary*`) al que tocaría un Mood (`--radius`, tipografía, espaciado) — son ejes ortogonales, y esto es la
base de la compatibilidad que exige el encargo (sección 1).

---

## 1. Motor de 3 Moods — estrategia técnica

### 1.1 Mecanismo: atributo `data-mood` + capa de custom properties, compatible con el color por Tenant

**Propuesta:** un atributo `data-mood="contemporaneo" | "editorial" | "artesanal"` en `<html>`
(`app/layout.tsx:22-25`, junto al `className` que ya lleva las variables de Geist), resuelto **server-side**
por request desde el `Tenant` (igual disciplina que ya usa `getAccessibleBrandColors`: nunca en el cliente,
nunca con parpadeo de "flash sin estilo" porque el HTML sale del servidor ya con el atributo puesto — no hay
hidratación que espere a JS para decidir el Mood).

```css
/* globals.css — capa nueva, aditiva, mismo árbol :root/.dark que ya existe */
[data-mood="contemporaneo"] {
  --radius: 0.625rem;                 /* el valor actual, Contemporáneo = línea base, cero regresión */
  --font-mood-heading: var(--font-mood-contemporaneo);
  --space-scale: 1;                    /* multiplicador de densidad, ver 1.2 */
  --motion-duration-base: 200ms;
  --motion-ease-base: cubic-bezier(0.2, 0, 0, 1);
}
[data-mood="editorial"] {
  --radius: 1.25rem;
  --font-mood-heading: var(--font-mood-editorial);
  --space-scale: 1.25;
  --motion-duration-base: 300ms;
  --motion-ease-base: ease-in-out;
}
[data-mood="artesanal"] {
  --radius: 0.875rem;
  --font-mood-heading: var(--font-mood-artesanal);
  --space-scale: 1.1;
  --motion-duration-base: 220ms;
  --motion-ease-base: cubic-bezier(0.34, 1.2, 0.64, 1); /* overshoot 1-2%, solo aquí, per 16a tabla §4.1 */
  --radius-tl-accent: 0.25rem; /* asimetría deliberada — ver 4.3, no cubierto por el reescalado simple */
}
```

Por qué esto compone limpio con lo que ya existe, sin sustituirlo:

- `@theme inline` de Tailwind v4 (`globals.css:21-92`) ya expone `--radius-sm..4xl` como funciones de
  `--radius`. Redefinir `--radius` bajo `[data-mood="..."]` cambia TODA la escala de radios del sistema
  (`rounded-sm` a `rounded-4xl`) sin tocar una sola clase Tailwind en ningún componente — es el motivo por el
  que recomiendo este mecanismo en vez de, por ejemplo, variantes de config de Tailwind (que en v4, sin
  `tailwind.config.*`, ni siquiera es el patrón que el proyecto usa hoy).
- El color de marca (`--brand-primary`, `--brand-on-primary`, `--primary`, `--primary-foreground`) se
  inyecta hoy como `style` inline en el `<div>` del shell del dashboard (`app/(dashboard)/layout.tsx:56`), no
  como atributo de `<html>`. `data-mood` en `<html>` y el `style` de marca en un `<div>` interior son capas
  independientes que nunca colisionan — un tenant "Artesanal" con `primaryColor` azul corporativo sigue
  resolviendo `getAccessibleBrandColors(tenant.primaryColor)` exactamente igual, porque esa función no lee ni
  necesita saber qué Mood está activo. Esto es literalmente la regla no negociable que `16a` §4.2 pide
  ("el Mood decide la forma, el Tenant decide siempre el color") y el código actual ya la separa por
  construcción, no hace falta forzarla.
- El portal público (`app/(public)/[slug]/layout.tsx`, según `apps/web/CLAUDE.md`) resuelve su propio
  `getPortalBrandColors` de forma independiente del dashboard — el mismo atributo `data-mood` en `<html>`
  cubre ambas superficies sin duplicar lógica, porque vive por encima de ambos route groups.

### 1.2 Espaciado y densidad — el hueco real que el Blueprint ya señaló

`16a` §1.2 es honesto: "`globals.css` no define NINGÚN token de espaciado propio del sistema". Confirmado —
no hay `--space-*` en el archivo. A diferencia de los radios (donde ya existe una variable única que
escalarlo todo), el espaciado de cada componente hoy es una clase Tailwind suelta (`p-4`, `p-6`, `gap-3`)
elegida caso a caso. Un multiplicador `--space-scale` por Mood **no puede reescalar retroactivamente** esas
clases — Tailwind genera CSS estático, `p-4` es siempre `1rem`, nunca `1rem * var(--space-scale)`. Dos
caminos reales, ninguno gratis:

- **(a) Escala de espaciado con nombre, vía `@theme inline`** (`--spacing-sm`, `--spacing-md`, …, cada una
  `calc(var(--spacing-base) * N)`) y migrar los componentes de clases numéricas (`p-4`) a las nombradas
  (`p-spacing-md`) — coste real: tocar cada componente que hoy usa padding/gap numérico, no solo `globals.css`.
- **(b) Aceptar que la densidad por Mood en la v1 es más limitada** de lo que la tabla de `16a` §4.1 promete
  (solo afecta a componentes nuevos construidos ya con la escala nombrada, no a los existentes) hasta que (a)
  se ejecute como proyecto aparte.

Recomiendo (a) como la vía correcta, pero **es trabajo real y no trivial**, con superficie amplia (toca
virtualmente cada componente visual del Dashboard y el Portal) — no es "una variable más" como los radios.

### 1.3 Tipografía por Mood — la restricción de `next/font/google` es real, verificada en el código

`app/layout.tsx:5-13` importa `Geist`/`Geist_Mono` como llamadas literales de `next/font/google` en el
módulo raíz — es el único punto donde el sistema carga tipografía hoy. `next/font` funciona como una macro
de build: el compilador de Next necesita ver el nombre de la familia y las opciones como literales estáticos
para poder autohospedar el archivo de fuente y generar su CSS en build time; no admite un nombre de familia
que dependa de un valor resuelto en tiempo de petición (el Mood del tenant).

Esto quiere decir que la opción "cargar solo la fuente del Mood activo por request", que `16a` §6.1.3 pide
verificar como obligatoria, **no se puede hacer con `next/font/google` tal como el proyecto lo usa hoy**. Dos
caminos reales:

- **Autohospedar manualmente** los 3 tipos de letra elegidos para cada Mood como archivos estáticos en
  `public/fonts/` + `@font-face` propio en `globals.css` (o `next/font/local`, que si admite variables, pero
  sigue resolviéndose en build — las 3 quedan en el CSS generado, con `font-display: swap`, y el que decide
  cuál PINTA en pantalla es `data-mood`, no cuál se descarga). Esto **no evita que las 3 familias existan en
  el bundle de CSS/fuentes del despliegue**, solo evita que las 3 se pinten a la vez; el navegador seguirá
  precargando la fuente activa vía el `<link rel="preload">` que el servidor puede emitir condicionalmente
  según el Mood resuelto (esto sí es posible server-side, a diferencia de `next/font/google`).
- **Aceptar que las 3 familias entran en el bundle del cliente** (peso acumulado de 3 familias en vez de 1) y
  usar solo `font-display: swap` + subsetting agresivo (`latin` únicamente, variable fonts en vez de varios
  pesos estáticos) para acotar el coste. Es la opción más simple de construir pero es exactamente lo que el
  propio Blueprint identifica como inaceptable por rendimiento en §6.1.3.

**Ninguna de las dos es gratis, y ninguna es "ya lo tenemos"**: es trabajo de Fase 2 real, con una medición
de `next build` obligatoria antes de comprometerse, tal como el Blueprint ya pedía — pero partiendo de una
base distinta a la que `16a` describe.

---

## 2. Dónde vive la elección del Mood

`Tenant.configJson` existe ya en el esquema como `Json? @default("{}")` (`prisma/schema.prisma`, confirmado
por lectura directa) — coincide con la recomendación del propio Blueprint (`16a` §6.1.2). Propongo la clave
`configJson.mood: "contemporaneo" | "editorial" | "artesanal"`, con **cero migración de columna** necesaria.

Importante para el estándar de TypeScript estricto del proyecto (`/CLAUDE.md` §5, prohibido `any`):
`configJson` llega del cliente Prisma como `Prisma.JsonValue | null`, sin tipo útil. El patrón YA
establecido en este repo para el otro campo `Json` del mismo modelo (`businessHours`) es no confiar en el
tipo y parsear en el punto de uso — `apps/web/CLAUDE.md` documenta `TenantBrandingInfo.businessHours: unknown`
+ `parseBusinessHours`. La implementación futura de Mood debe seguir exactamente ese patrón: una función
`parseMood(configJson: unknown): Mood` (validación con un `zod` enum, ya que `zod` es dependencia existente
del proyecto — cero dependencia nueva) que cae a un Mood por defecto (`"contemporaneo"`, para no romper
visualmente ningún tenant existente) ante cualquier valor ausente o inválido, nunca un `as Mood` sin
verificar.

**Gate 4.1 futuro, explícitamente NO implementado ni aprobado aquí:** si en algún momento se decide que el
Mood necesita ser un campo tipado propio de la tabla `Tenant` (en vez de una clave dentro de `configJson`) —
por ejemplo, para poder indexarlo, filtrarlo en un panel de analítica interno, o validarlo a nivel de base de
datos con un `enum` de Postgres — eso es una alteración de esquema y requiere migración de Prisma. Por la
regla de gobernanza del `CLAUDE.md` raíz (sección 4, punto 1), **esto exige mi aprobación explícita
("Aprobado") del founder antes de que Developers la ejecute**. Este documento no la ejecuta, no la asume, y
no la recomienda como necesaria para la v1 — `configJson` basta para lanzar el sistema de Moods sin tocar el
esquema.

---

## 3. Límites técnicos para animación (CSS puro vs. librería)

**Recomendación de librería: ninguna, para v1.** El propio inventario del Blueprint (§5) — hover, foco,
carga con esqueleto, éxito, error, transición de paso, cambio de Mood — es enteramente expresable con
transiciones CSS (`transition`, `@keyframes`) sin necesitar una librería de animación (Framer Motion u
otra). Introducir una añadiría una dependencia nueva sujeta al gate 4.2 del `CLAUDE.md` raíz sin que el
alcance descrito la requiera; si más adelante aparece una necesidad real de coreografía compleja (animación
de entrada escalonada entre celdas Bento, por ejemplo), esa sería la única justificación legítima para
reabrir la conversación, con el gate correspondiente.

### 3.1 Permitido

- **Solo `transform` y `opacity`** para cualquier animación que se dispare con frecuencia (hover, entrada de
  celda, micro-confirmación de éxito, *shake* de error). Ambas propiedades se resuelven en la fase de
  composición del navegador — no fuerzan *layout* (reflow) ni *paint* completo de la página.
- **Duraciones acotadas al vocabulario que el propio Blueprint ya fija** (`16a` §5.2, tabla), como techo
  duro y no orientativo:
  - Hover: ≤120ms, sin curva de entrada.
  - Confirmaciones/transiciones base: 200-300ms según Mood (Contemporáneo 120-200ms, Editorial 250-400ms,
    Artesanal 180-280ms).
  - **Ninguna animación de UI recurrente (no decorativa, no de una sola vez) debe superar los 400ms** bajo
    ningún Mood — por encima de esa cifra un usuario que repite la interacción (p. ej. hover repetido en una
    lista) percibe la interfaz como lenta, no como elegante.
- `prefers-reduced-motion` **sin excepción**, exactamente como ya está resuelto hoy en dos sitios reales del
  código (`booking-agenda-view.tsx:130` en JS, `portal-header.tsx:111` con la variante `motion-reduce:` de
  Tailwind) — el futuro trabajo debe consolidar ambos patrones bajo los tokens de motion nuevos (sección
  1.1), pero la garantía de "cero movimiento" ya tiene precedente probado en navegador real (`12d` §3.2, per
  `apps/web/CLAUDE.md`).

### 3.2 Prohibido

- **Animar cualquier propiedad que dispare layout o reflow**: `width`, `height`, `top`, `left`, `margin`,
  `padding`, tamaño de fuente. Si una celda Bento necesita "crecer" en una interacción, se anima con
  `transform: scale()`, nunca con `width`/`height` reales.
- **Listas largas animadas sin virtualización.** El Blueprint propone (§3.2) una vista de tarjetas para
  listas de `Resource`/`Service`/`User` "cuando el negocio tiene pocos elementos (<20)" — es una condición
  correcta, pero necesita un límite EXPLÍCITO y no solo una expectativa: **por encima de ~30-40 filas
  visibles simultáneamente, ninguna entrada/salida de tarjeta debe animarse por defecto** (el coste de
  animar N elementos a la vez crece linealmente con N, y `@tanstack/react-table`, ya instalado y en uso en
  `resources/page.tsx`, no virtualiza por defecto). Un tenant con una lista inusualmente grande debe
  degradar automáticamente a la vista de tabla sin animación de fila, no forzar la vista de tarjetas
  animadas a cualquier tamaño.
- **`backdrop-filter` (glassmorphism) fuera de los usos que el propio Blueprint ya restringe** (§3.3: solo
  paneles flotantes transitorios tipo command palette, nunca celdas Bento permanentes). Confirmo la
  restricción del Blueprint como técnicamente correcta y añado: incluso en el uso "justificado", el
  compositor tiene que recalcular el desenfoque en cada frame de scroll de lo que hay detrás — en dispositivos
  Android de gama media es una causa conocida de caída de *frame rate*, y Safari/iOS ha tenido
  comportamientos inconsistentes de `backdrop-filter` dentro de contenedores con scroll propio. Antes de dar
  por bueno incluso el uso puntual, hace falta un prototipo medido en un dispositivo de gama media real, no
  solo en el simulador de escritorio.

### 3.3 Cómo se mediría

- **Core Web Vitals reales, no solo Lighthouse de laboratorio**: LCP, INP (sustituyó a FID) y CLS, con
  presupuestos distintos por superficie porque tienen audiencias distintas — el Portal público es la
  superficie orientada a móvil con métricas de campo reales de clientes finales (LCP objetivo <2.5s en 4G,
  igual que el estándar "bueno" de Core Web Vitals), el Dashboard es una herramienta interna autenticada
  donde INP durante interacciones repetidas (filtrar, cambiar de vista Bento) importa más que LCP.
- **Verificación de bundle con `next build` real** antes de aprobar cualquier Mood, tal como ya es la
  disciplina documentada del equipo (`apps/web/CLAUDE.md`, Hito 12 M2: "`API_ORIGIN` se evalúa en `next
  build`, no en `next start`" — el equipo ya tiene el hábito de no fiarse de `next dev` para medir esto).
- **Test de los 9 colores extremos** (metodología ya existente, `10a` §2.2) repetido por cada Mood antes de
  aprobar contraste — el propio Blueprint ya lo pide como riesgo honesto en §6.3, lo confirmo como
  obligatorio y no opcional.

---

## 4. Riesgos técnicos honestos, pieza por pieza

### 4.1 Split-screen editorial del Portal — el campo de imagen, confirmado

Confirmado por lectura directa de `prisma/schema.prisma`: el modelo `Tenant` tiene exactamente `logoUrl`
(`String?`), `primaryColor`, `secondaryColor` — **ningún campo de imagen de portada existe**. El Blueprint
(`16a` §2.2) ya lo señala correctamente; lo confirmo desde el esquema real, sin margen de duda. Dos
consecuencias técnicas que el Blueprint deja abiertas y que aquí concreto:

- Si se aprueba (gate 4.1 futuro) como `String?` con el mismo patrón que `logoUrl` (URL externa gestionada
  fuera del sistema), el riesgo de rendimiento se traslada íntegro al tenant: hoy `logoUrl` se pinta con un
  `<img>` nativo, no `next/image` (confirmado en `portal-header.tsx:70`, con el propio comentario del código
  explicando por qué: "arbitrary per-tenant external URL"). Una imagen de portada de media pantalla con el
  mismo patrón **no tiene optimización de formato/tamaño de Next** — el LCP en escritorio queda a merced de
  lo que el tenant suba. `next/image` con dominio externo arbitrario exige o bien `remotePatterns: [{hostname:
  "**"}]` (superficie de seguridad real: permite que Next haga fetch/proxy de cualquier host que un tenant
  ponga en su config) o una lista de dominios permitidos que un SaaS multi-tenant no puede mantener a mano.
  No hay atajo limpio aquí; es una decisión de producto (CDN propio vs. aceptar el riesgo) que este documento
  no resuelve, tal como el Blueprint tampoco lo resuelve.
- Si se aprueba como subida gestionada (almacenamiento propio), es una superficie nueva de endpoints públicos
  (gate 4.4 del `CLAUDE.md` raíz) además del gate de migración — dos aprobaciones, no una.

### 4.2 Glassmorphism en listas largas — confirmo el riesgo del Blueprint, con matiz técnico

El Blueprint restringe correctamente el glassmorphism a superposiciones transitorias (§3.3), citando una
razón real y verificada aquí: el color de marca es arbitrario por tenant y **no es calculable en build time**
(`getAccessibleBrandColors` se ejecuta server-side por request, `app/(dashboard)/layout.tsx:39`) — un panel
translúcido que compone con lo que hay detrás rompería esa garantía de contraste AA. Confirmo que esto es
correcto y añado el problema de rendimiento puro (sección 3.2 arriba): incluso descontando el riesgo de
contraste, `backdrop-filter` sobre una lista Bento con scroll (KPIs, agenda) fuerza recomposición continua
del desenfoque en cada frame de scroll — sería un doble motivo para rechazarlo en superficies permanentes,
no solo el de contraste que el Blueprint ya usa.

### 4.3 Mood "Artesanal" — asimetría de esquinas no cabe en el modelo `--radius` único

La tabla de `16a` §4.1 describe Artesanal como "irregulares deliberadamente asimétricos entre esquinas de un
mismo componente". El mecanismo de radios que hoy existe (`--radius` único → toda la escala derivada,
sección 1.1) es perfecto para Contemporáneo/Editorial (que solo necesitan un valor de radio distinto, no
asimetría), pero **no puede expresar por sí solo** "esquina superior-izquierda distinta de las otras tres en
el mismo botón" — eso requiere tokens nuevos por esquina (`border-radius: var(--radius-tl) var(--radius-tr)
var(--radius-br) var(--radius-bl)`) aplicados selectivamente, no un simple cambio de valor de la variable
existente. Es la pieza del sistema de Moods que **más se aleja de "solo cambiar 3 valores por variable"**
— coincide exactamente con la advertencia que el propio Blueprint hace en su riesgo honesto final (`16a`
§6.3, tercer punto: "el carácter tipográfico y la asimetría de Artesanal en particular requieren una
decisión de diseño real en el momento de picar código"). La confirmo desde el lado de implementación: es
trabajo de diseño de componente por componente, no de tokens.

### 4.4 Coste de mantenimiento: 3x superficie de verificación

Confirmado desde el código: hoy existe **un único** conjunto de pruebas de contraste con los 9 colores
extremos (`lib/public-contrast.test.ts`, mencionado en `apps/web/CLAUDE.md` M5, 40 casos). Con 3 Moods que
cambian radio/densidad/tipografía (variables que SÍ pueden afectar percepción de contraste en elementos
pequeños como badges o texto sobre `--brand-primary` en componentes más compactos), ese conjunto de pruebas
necesita repetirse por Mood — de 40 casos a un orden de ~120, más el trabajo de mantenerlos sincronizados
cuando cualquiera de los 3 cambie. Es trabajo real de QA/testing, no solo de implementación visual.

---

## 5. Secuencia de implementación futura por fases (no ejecutada)

**Fase 0 — Especificación de tokens (sin código).** Cerrar con Diseño el contrato exacto de cada Mood:
familias tipográficas reales (no solo "carácter descrito"), valores concretos de `--radius`/espaciado/
duración por Mood, y el patrón de esquina asimétrica de Artesanal. Sin esto, Developers estaría adivinando
valores, que es exactamente el riesgo que `16a` §6.3 (tercer punto) señala.

**Fase 1 — Wiring del atributo `data-mood`, sin cambio visual.** Añadir `[data-mood="contemporaneo"]` en
`globals.css` con los valores IDÉNTICOS a los actuales (`--radius: 0.625rem`, etc.) y el atributo fijo
(`"contemporaneo"` hardcodeado, sin leer `Tenant` todavía) en `app/layout.tsx`. Objetivo: probar que el
mecanismo compila y no rompe nada, con cero riesgo visual para ningún tenant existente.

**Fase 2 — Añadir Editorial y Artesanal como capas de tokens + estrategia de tipografía.** Definir y medir
(con `next build` real, per sección 1.3) el enfoque de autohospedado de fuentes elegido. Verificación de
contraste de los 9 colores extremos repetida para cada Mood nuevo (per §4.4).

**Fase 3 — Lectura real de `Tenant.configJson.mood`.** `parseMood()` validado con `zod`, wireado server-side
en el mismo punto que ya resuelve el color de marca (`app/(dashboard)/layout.tsx` y el layout del portal
público). Default `"contemporaneo"` para todo tenant sin la clave — cero regresión para clientes existentes.

**Fase 4 — Selector de Mood en el Dashboard (settings del tenant).** UI con vista previa en vivo usando el
color real del tenant, per `16a` §4.3. Requiere endpoint de escritura sobre `configJson` (a evaluar si ya
existe una ruta de actualización de `Tenant` reutilizable o si hace falta una nueva — gate 4.4 si es nueva).

**Fase 5 — Bloqueada por gate 4.1, NO iniciar sin aprobación explícita.** Migración del campo de imagen de
portada + decisión de almacenamiento/CDN (sección 4.1) + composición split-screen del Portal. Esta fase es
independiente de las Fases 1-4 (los Moods no dependen de que exista imagen de portada) y puede quedar
pospuesta indefinidamente sin bloquear el resto del sistema.

**Fase 6 — Escala de espaciado con nombre (sección 1.2).** Migración de clases Tailwind numéricas a la
escala nombrada, componente por componente — la pieza de mayor superficie de cambio de todo el proyecto,
recomendada como esfuerzo aparte y no como parte de las Fases 1-3.

---

## 6. Resumen para el founder (sin tecnicismos)

- Los Moods son viables sin romper el sistema de color de marca actual — son capas independientes por
  construcción, no hace falta forzar la compatibilidad.
- Dos afirmaciones del Blueprint de Diseño sobre "lo que ya existe" no son ciertas en el código real: no hay
  tokens de animación hoy, y la carga de tipografía por Mood no se puede resolver con la herramienta que el
  proyecto usa hoy (`next/font/google`) sin construir un mecanismo nuevo de autohospedado.
- El campo de imagen de portada del Portal, en efecto, no existe — confirmado. Necesita mi aprobación
  explícita antes de que Developers toque el esquema.
- El Mood en sí (tipografía, radios, densidad, movimiento) puede guardarse en el campo `configJson` que ya
  existe, sin ninguna migración — solo la imagen de portada necesita el gate de migración.
- La pieza más cara de construir bien no es la imagen ni el color — es el espaciado (no hay ningún token hoy,
  hay que tocar cada componente) y la asimetría de esquinas de "Artesanal" (no se resuelve con una variable).
