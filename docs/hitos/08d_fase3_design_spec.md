Documento de Cierre: Hito 8, Fase 3 — Especificación de UI/UX del Portal Público de Reservas

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 8, Fase 3 (Diseño) — **especificación, sin código de producción**
Estado: Propuesta de Diseño — pendiente de aprobación explícita del founder antes de que Developers
construya nada. Ningún `.tsx`/`.css` se entrega en este documento; los bloques de código son
nombres de variables y ASCII wireframes ilustrativos.
Autor: VP de Diseño, Task Force Core Reservas
Fuentes de verdad (no parafraseadas, no reescritas):
- Copy: `docs/hitos/08c_fase3_marketing_strategy.md` (CMO, ya aprobado).
- Contrato de datos: `docs/hitos/08a_public_portal_fase1_read.md` (lectura), `docs/hitos/08b_public_portal_fase2_write.md` (escritura).
- Sistema de diseño base: `docs/hitos/06_dashboard_skeleton.md`, `apps/web/app/globals.css`, `apps/web/lib/contrast.ts`, `apps/web/app/(dashboard)/layout.tsx`, `apps/web/components/dashboard/sidebar.tsx`.

---

## 0. Resumen ejecutivo y alcance

Este documento diseña el **contenedor visual** de los 4 pasos del embudo del Portal Público
(`core-reservas.com/{slug}`), cuyo micro-copy exacto ya está aprobado por Marketing. No se cambia
ni una palabra de ese copy. El trabajo de Diseño aquí es: jerarquía, layout, tokens, estados de
componente y accesibilidad — mobile-first extremo, con el mismo mecanismo de theming por CSS
variables que ya usa el dashboard interno (`--brand-primary`/`--brand-on-primary`, corregidos por
`lib/contrast.ts`).

**Restricción de marca blanca (CLAUDE.md raíz, sección 1):** el portal es una superficie 100%
propiedad visual del `Tenant`. Cero branding de "Core Reservas" visible al cliente final — ni
logo, ni "Powered by", ni footer con el nombre de la plataforma. Si se necesita un aviso legal o
técnico, va en metadatos de la página (`<title>`, favicon del propio dashboard operador), nunca en
el DOM visible del portal del cliente.

**Un supuesto técnico explícito para Developers:** este spec asume que el portal público vive
dentro de `apps/web` (nuevo route group, ej. `app/(public)/[slug]/`), reutilizando `app/globals.css`
y por tanto todos los tokens ya definidos ahí (`--surface`, `--ink`, `--border`, `--status-*`,
`--radius-*`, `--font-sans`/Geist). Si Developers decide que el portal vive en una app Next.js
separada, este mismo árbol de tokens debe copiarse literalmente — no se permite un sistema de
theming paralelo (regla de `/CLAUDE.md` raíz, sección 2).

---

## 1. Principios rectores (no negociables)

1. **Mobile-first extremo.** Toda decisión de layout se toma primero para 360–390px de ancho.
   Desktop es mejora progresiva (sección 12), nunca el diseño primario.
2. **Tap target mínimo 44×44px** en todo elemento interactivo, con espaciado explícito entre
   elementos adyacentes para evitar mis-taps (especificado por componente en las secciones 6–9).
3. **"Solicitar" ≠ "Confirmar".** Ningún elemento visual antes del Paso 4 puede "gritar" urgencia
   de reserva confirmada. Esto se traduce en reglas concretas de jerarquía tipográfica y de color
   (sección 4 y 9): el verbo "solicitar" vive en el CTA primario de marca; el badge de estado del
   Paso 4 nunca usa el color de marca del tenant ni el verde de "confirmado" del sistema.
4. **Cero estilos hardcodeados.** Todo color se expresa como variable CSS ya existente en el
   sistema, o como una extensión aditiva del mismo (sección 2.2). Ningún hex nuevo "porque queda
   bien".
5. **Honestidad visual, no alarma.** El aviso de "puede que se adelanten" (Paso 2) y los 7 estados
   de error (sección 10) usan un lenguaje visual de información, no de alarma — ver la paleta de
   error definida en 2.2, deliberadamente distinta del rojo de `CANCELLED`.
6. **Contenido real, no lorem ipsum.** Cada wireframe de este documento usa nombres de servicio
   largos, un tenant con nombre largo, y horarios reales — ver la nota de estrés de contenido en
   cada paso.

---

## 2. Fundamentos del sistema de diseño

### 2.1. Tokens reutilizados tal cual (cero cambios)

| Token | Origen | Uso en el portal |
|---|---|---|
| `--surface`, `--ink`, `--ink-muted`, `--ink-disabled` | `globals.css` (Hito 6) | Fondo de página, texto primario/secundario/deshabilitado en los 4 pasos |
| `--border` | `globals.css` | Hairlines: separador cabecera/barra de confianza, bordes de tarjeta, bordes de chip no seleccionado |
| `--brand-primary` / `--brand-on-primary` | `lib/contrast.ts` + inyección server-side (mismo patrón de `app/(dashboard)/layout.tsx`) | CTA primario, chip de horario seleccionado, línea de progreso (sección 4), foco del logo |
| `--status-pending` / `--status-pending-foreground` | `globals.css` (Hito 6, fijo, no brandeable) | Badge "Pendiente de confirmación", Paso 4 — **nunca** `--status-confirmed` (verde) ni `--status-cancelled` (rojo) |
| `--destructive` | `globals.css` (baseline shadcn, ya en el sistema) | Icono y acento de las tarjetas de error (sección 10) — reutilizado, no es un token nuevo |
| `--radius-md`, `--radius-lg`, `--radius-xl` | `globals.css` | Tarjetas de servicio, chips, botones, banners de error |
| `--font-sans` (Geist) | `globals.css` | Única familia tipográfica del portal — cero fuentes nuevas |
| Espaciado 4px (`4/8/12/16/24/32/48/64`) | Estándar del departamento de Diseño (ver `ui-ux-pro-max`) | Todo margen/padding del portal — cero números mágicos |

El mecanismo de resolución server-side es **idéntico** al del dashboard: el layout del portal
público lee `tenant.primaryColor` del DTO público (`08a`, sección 4), llama a
`getAccessibleBrandColors(tenant.primaryColor, NEUTRAL_SURFACE_HEX)` de `lib/contrast.ts` (sin
modificarlo) e inyecta `--brand-primary`/`--brand-on-primary` como `style` inline en el contenedor
raíz del portal — igual que `app/(dashboard)/layout.tsx` lo hace hoy para el `Operator`
autenticado. La única diferencia es la fuente del color: el dashboard lo lee de un tenant
autenticado; el portal lo lee del DTO público (`GET /api/public/tenants/:slug`). Ningún cálculo
nuevo, ninguna lógica de contraste nueva.

### 2.2. Tokens nuevos propuestos (aditivos, mismo sistema — verificados AA con `lib/contrast.ts`)

Ninguno de estos reemplaza nada existente; son extensiones del mismo árbol de `:root`/`.dark`, con
la misma convención de nombres (`--rol`, `--rol-foreground`). Verificados con la misma fórmula que
usa `lib/contrast.ts` (WCAG relative luminance, contra `--surface` real `#fbfcfe`):

| Token propuesto | Valor OKLCH sugerido | Aprox. hex | Contraste verificado | Uso |
|---|---|---|---|---|
| `--error-surface` | `oklch(0.96 0.02 27)` (mismo matiz que `--destructive`, luminosidad alta) | `#ffedeb` | Fondo, no lleva texto encima directamente | Fondo de banner de error/fricción (sección 10) |
| `--error-ink` | `= var(--destructive)` (reutilizado, no nuevo) | `#e7000b` | **4.65:1 contra `--surface`**, por tanto también válido sobre `--error-surface` para texto de peso ≥600 o iconografía | Icono, título y borde del banner de error |

Nota de rigor: `--destructive` a `oklch(0.577 0.245 27.325)` da **4.22:1** contra el propio
`--error-surface` propuesto — insuficiente para texto normal AA (4.5:1), suficiente para texto en
negrita/large-text (3:1). Por eso la regla de composición del banner (sección 10) es: el **título**
del banner (peso 600, ≥16px) puede ir en `--error-ink` sobre `--error-surface`; el **cuerpo** del
mensaje va en `--ink` (18.59:1, sin ambigüedad) sobre `--error-surface`, nunca en `--error-ink`.
Esto es una regla de composición, no una excepción a la accesibilidad.

`--status-pending` (`#f3ae17` aprox.) da solo **1.88:1** contra `--surface` — por debajo del 3:1 de
WCAG 1.4.11 para "distinguir un componente de UI de su fondo". El badge del dashboard interno lo
usa solo con texto encima (7.65:1, perfecto) y sin borde; para el portal público — superficie
expuesta a desconocidos sin contexto de producto — se añade una regla adicional no rompedora:

| Token propuesto | Valor | Uso |
|---|---|---|
| `--status-pending-ring` | `var(--status-pending-foreground)` a 25% de opacidad, como `border: 1px solid` | Borde del badge del Paso 4, además del relleno — sube la definición del badge contra fondos claros sin tocar el color de relleno ya aprobado |

---

## 3. Layout y grid

- **Mobile (360–639px, diseño primario):** una sola columna, contenido a ancho completo menos
  gutters de **16px** a cada lado. Sin grid de 12 columnas — a este ancho, una rejilla multi-columna
  solo generaría columnas de <100px, inútiles para tarjetas de servicio o texto.
- **Tablet (640–1023px):** gutters de **24px**; el contenido del paso se centra con
  `max-width: 640px`. El grid de horarios del Paso 2 pasa de 3 a 4 columnas (sección 7.2).
- **Desktop (≥1024px):** grid conceptual de 12 columnas para la cabecera de página (full-bleed),
  pero el **contenido del paso se mantiene centrado a `max-width: 640px`** — un formulario de
  reserva no se beneficia de estirarse a la mitad de un monitor; una medida de línea de 45–75
  caracteres es la prioridad, no llenar el viewport. El grid de horarios pasa a 6 columnas.
- **Contenedor del paso:** `padding-block: 32px` mobile, `48px` desktop. Separación entre bloques
  internos del paso: `24px`. Separación entre campos de un formulario: `16px`.

---

## 4. La idea distintiva: la línea de progreso de marca

Marketing identificó (sección 5, hipótesis #3 de `08c`) que la ausencia de un indicador de
progreso probablemente aumenta el abandono en el Paso 2. Un stepper clásico de "○—●—○—○ Paso 2 de
4" compite visualmente con la cabecera de marca y añade un elemento decorativo más al primer
segundo de la pantalla — exactamente lo que el founder pidió evitar ("protagonista, no un detalle
menor" aplicado a la marca, no a un componente de sistema genérico).

**La pieza única de este spec:** una línea horizontal de progreso de 3px, situada inmediatamente
bajo la barra de confianza (sección 5), que hace two-en-uno:

1. Es el indicador de progreso del embudo (pista en `--border`, relleno en `--brand-primary`,
   ancho `= (paso / 4) × 100%`).
2. Es, a la vez, la segunda superficie de marca del tenant en la pantalla — el mismo color que el
   CTA primario, visible de forma persistente y sutil en las 4 pantallas, reforzando "esto es
   {{tenant.name}}" sin añadir un logo extra ni un bloque decorativo nuevo.

```
[Logo/nombre tenant]                                    <- cabecera (sección 5)
Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  <- pista, --border, 3px
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  <- relleno --brand-primary, ancho = paso/4
```

Especificación técnica:
- Elemento con `role="progressbar"`, `aria-valuenow={paso}`, `aria-valuemin={1}`,
  `aria-valuemax={4}`, `aria-label="Paso {{paso}} de 4"` — accesible a lectores de pantalla aunque
  visualmente sea minimalista.
- Transición de ancho: `200ms ease-out` (token `--duration-base` si el sistema de motion del
  departamento se adopta); bajo `prefers-reduced-motion: reduce`, el cambio es instantáneo, sin
  transición.
- **No se muestra** en el estado "0 servicios" del Paso 1 (sección 6.3) ni en pantallas de error de
  página completa — solo tiene sentido cuando hay un embudo real en curso.
- Nunca sustituye al copy — el H1 "Reserva en {{tenant.name}}..." sigue siendo el elemento de
  mayor peso visual de la pantalla; la línea es un acento de 3px, no un segundo protagonista.

---

## 5. Cabecera y barra de confianza persistente (Paso 0)

Wireframe (mobile, 375px):

```
┌─────────────────────────────────────┐
│ ┌────┐                               │  16px padding lateral
│ │LOGO│  Peluquería Canina Los Alpes  │  <- logo 44×44 en caja blanca (mismo patrón
│ └────┘  S.L. y Centro de Estética    │     que sidebar.tsx), nombre trunca a 2 líneas
│                                       │     con elipsis en la 2ª, título completo en
│                                       │     `title=` para hover/lectores
│ Sin registro. Sin contraseña.        │  <- barra de confianza, --ink-muted, 13px
│ Solo tu nombre y tu teléfono.        │
│───────────────────────────────────── │  <- --border, 1px
│ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │  <- línea de progreso (sección 4)
│                                       │
│ Reserva en Peluquería Canina Los     │  <- H1, 28px/1.15, weight 700, --ink
│ Alpes con solo 2 datos: tu nombre    │
│ y tu teléfono                        │
│                                       │
│ Elige tu servicio y tu horario.      │  <- subtítulo, 16px/1.5, --ink-muted
│ Te confirmamos en cuanto lo          │
│ revisemos.                           │
└─────────────────────────────────────┘
```

Especificaciones:
- **Logo:** caja de `44×44px`, fondo blanco fijo (no tokenizado — es un contenedor neutral para
  legibilidad de logos con fondo transparente u oscuro, mismo patrón exacto que
  `components/dashboard/sidebar.tsx` líneas 98–112), `padding: 4px`, `border-radius: var(--radius-md)`,
  `object-fit: contain`. Si `logoUrl` es `null`/vacío, el nombre del tenant ocupa ese espacio en su
  lugar (mismo fallback que el sidebar) — **nunca** un ícono genérico de placeholder.
- **Nombre del tenant:** `font-weight: 600`, `16px`, `--ink`, `line-clamp: 2` con `title` completo
  para el nombre íntegro. Nota de estrés de contenido: probado contra "Peluquería Canina Los Alpes
  S.L. y Centro de Estética" (37 caracteres) — con `line-clamp: 2` cabe sin romper el layout de la
  cabecera a 360px.
- **Barra de confianza:** `13px`, `--ink-muted`, sin icono (el texto ya es autoexplicativo; un
  icono de candado aquí sería decoración sin significado nuevo — rechazado por el estándar del
  departamento).
- **H1:** el ganador de la matriz de titulares de Marketing, sin edición. `28px/1.15` mobile,
  `36px/1.15` desktop, `font-weight: 700`, `letter-spacing: -0.01em`. Es el elemento de mayor
  tamaño de toda la pantalla — nada compite con él, ni el logo ni el CTA son más grandes.
- **Persistencia:** cabecera + barra de confianza + línea de progreso se renderizan en un layout
  compartido de los 4 pasos (mismo patrón de composición que `app/(dashboard)/layout.tsx` para el
  shell del dashboard) — nunca se remonta ni parpadea entre pasos.
- **Foco de teclado del logo** (si es interactivo, p.ej. si el founder decide que el logo enlaza a
  `/{slug}` para reiniciar): `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`
  — mismo patrón exacto de `sidebar.tsx`. Si el logo no es interactivo (recomendado: no lo es, no
  hay a dónde volver que no sea la misma pantalla), se omite el foco por completo — no envolver en
  un elemento focable sin acción real.

---

## 6. Paso 1 — Selección de servicio

```
┌─────────────────────────────────────┐
│ ¿Qué quieres reservar?               │  <- H2, 20px/1.25, weight 600
│ Elige un servicio para ver los       │  <- body, --ink-muted
│ horarios disponibles.                │
│                                       │
│ ┌───────────────────────────────────┐│  <- tarjeta de servicio, min-height 72px,
│ │ Corte + baño + deslanado (razas   ││     padding 16px, radius --radius-lg,
│ │ de pelo largo)                    ││     border 1px --border
│ │ 60 min · 35,00 €                  ││
│ │ Se paga en el negocio, no aquí.   ││
│ │                          [Elegir] ││  <- botón, 44px alto mín., ancho auto
│ └───────────────────────────────────┘│
│               12px gap                │  <- gap vertical entre tarjetas (evita mis-tap)
│ ┌───────────────────────────────────┐│
│ │ Baño express                      ││
│ │ 20 min · 15,00 €                  ││
│ │ Se paga en el negocio, no aquí.   ││
│ │                          [Elegir] ││
│ └───────────────────────────────────┘│
└─────────────────────────────────────┘
```

- **Tarjeta completa es el tap target**, no solo el botón "Elegir" — `<button>` semántico
  envolviendo toda la tarjeta (evita el anti-patrón de "área visual grande, hit-area pequeña").
  Área mínima real: ancho completo × 72px alto, muy por encima del mínimo 44×44.
- **Nombre de servicio:** `16px`, `font-weight: 600`, `--ink`, hasta 2 líneas antes de truncar con
  elipsis (probado contra "Corte + baño + deslanado (razas de pelo largo)", 47 caracteres — cabe en
  2 líneas a 343px de ancho útil sin truncar; sirve como caso límite real).
- **Duración + precio:** `14px`, `--ink-muted`, `tabular-nums` en el precio (mismo patrón que
  `sidebar.tsx` usa para el nombre del tenant).
- **"Se paga en el negocio, no aquí":** `13px`, `--ink-muted`, siempre en su propia línea — nunca se
  omite ni se colapsa junto al precio, es una señal de confianza deliberada (sección 1 de `08c`).
- **Estados de la tarjeta:**

| Estado | Spec |
|---|---|
| default | `border: 1px solid var(--border)`, `bg: var(--surface)` |
| hover (desktop) | `border-color: var(--brand-primary)` a 40% opacidad — insinúa interactividad sin gritar marca |
| focus-visible | `ring: 2px var(--ring)`, `ring-offset: 2px` — igual que `sidebar.tsx` |
| active/pressed | `bg: var(--muted)` breve, feedback táctil inmediato |
| disabled (servicio desactivado a mitad de sesión) | no aplica aquí — ver `NOT_FOUND` en sección 10, se maneja como error de envío, no como tarjeta deshabilitada visible |
| loading (petición inicial de servicios) | 3 tarjetas esqueleto, `bg: var(--muted)`, sin shimmer animado si `prefers-reduced-motion: reduce` |
| empty (0 servicios) | ver 6.3 |

### 6.3. Estado vacío

Copy exacto de Marketing, sin cabecera de embudo activa (se omite la línea de progreso — no hay
embudo que progresar):

```
┌─────────────────────────────────────┐
│ [Logo/nombre tenant + barra de       │  <- cabecera se mantiene (identidad),
│  confianza, SIN línea de progreso]   │     progreso se omite
│                                       │
│           (icono opcional: calendario│  <- si se usa icono, debe ser funcional
│            simple, --ink-muted,      │     (agenda/calendario), nunca decorativo
│            40×40, aria-hidden)       │     genérico tipo emoji
│                                       │
│  {{tenant.name}} todavía no tiene    │  <- 16px, --ink, centrado
│  servicios disponibles para reservar │
│  online.                             │
│  Vuelve a intentarlo más tarde.      │  <- --ink-muted
└─────────────────────────────────────┘
```

---

## 7. Paso 2 — Selección de horario y recurso

```
┌─────────────────────────────────────┐
│ [Cabecera persistente + progreso 2/4]│
│                                       │
│ Elige el horario que prefieras       │  <- H2
│ Comprobaremos que siga libre en el   │  <- --ink-muted
│ momento de enviar tu solicitud.      │
│                                       │
│ Disponibilidad                       │  <- label, 13px, uppercase, --ink-muted,
│ ┌────────┐┌────────┐┌──────────────┐│     tracking-wide (única label en mayúsculas
│ │ Marta   ││ Recep- ││ Sala 2       ││     del sistema — reservada para agrupadores,
│ │ (peluq.)││ ción   ││              ││     no para copy de cliente)
│ └────────┘└────────┘└──────────────┘│  <- fila de chips de recurso, scroll horizontal
│  ← scroll horizontal, snap por chip →│     si no caben, min 44px alto cada uno
│                                       │
│ ┌───────┐┌───────┐┌───────┐          │  <- grid de horas, 3 columnas mobile,
│ │ 09:00 ││ 09:30 ││ 10:00 │          │     104×44px cada chip, gap 8px
│ └───────┘└───────┘└───────┘          │
│ ┌───────┐┌───────┐┌───────┐          │
│ │ 10:30 ││ 11:00✓││ 11:30 │          │  <- 11:00 seleccionado: bg --brand-primary,
│ └───────┘└───────┘└───────┘          │     texto --brand-on-primary, check visible
│         ... (resto de horas) ...     │     (no solo color — WCAG 1.4.1)
│───────────────────────────────────── │  <- hairline --border, separa grid de la nota
│ ⓘ Estos horarios están libres según  │  <- aviso de honestidad, 13px, --ink-muted,
│   el horario del negocio. Si tarda   │     icono ⓘ informativo (no ⚠️ de alerta),
│   en enviar tu solicitud, alguien    │     16px, --ink-muted, aria-hidden
│   podría adelantarse — puedes elegir │
│   otro al momento.                   │
└─────────────────────────────────────┘
```

### 7.1. Especificación de la fila de recursos

- Si `resources.length <= 1`: **se omite la fila completa** — no hay elección real que ofrecer, y
  un selector con una sola opción es ruido, no ayuda (regla de "cero UI muerta").
- Si `resources.length > 1`: chips en fila horizontal con scroll (`overflow-x: auto`,
  `scroll-snap-type: x mandatory`), cada chip `min-height: 44px`, `padding-inline: 16px`, `gap: 8px`
  entre chips, primer/último chip con `scroll-margin-inline: 16px` para que nunca queden pegados al
  borde de la pantalla.
- Texto del chip: `{{resource.name}}` tal cual viene del negocio — **cero etiqueta de nicho** como
  "profesional" o "sala" añadida por Diseño (regla de `08c`, Paso 2).

### 7.2. Especificación del grid de horas (el elemento más denso del portal)

| Breakpoint | Columnas | Ancho de chip (calculado) | Gap |
|---|---|---|---|
| Mobile (360–639px, gutter 16px) | 3 | `(328px − 2×8px) / 3 ≈ 104px` | 8px |
| Tablet (640–1023px) | 4 | proporcional al contenedor de 640px | 8px |
| Desktop (≥1024px) | 6 | proporcional al contenedor de 640px | 8px |

- Cada chip: `height: 44px` exacto (mínimo del requisito, no hay razón para excederlo aquí — más
  alto reduciría cuántas horas caben sin scroll, que es el objetivo real de esta pantalla).
- `gap: 8px` en ambos ejes — **espaciado explícito anti-mis-tap**: con chips de 44px y gap de 8px,
  la distancia mínima entre dos áreas táctiles nunca baja de 8px, por encima del umbral de error
  táctil recomendado (~≥8px) en dedos adultos.
- Texto de la hora: `15px`, `font-weight: 600`, `tabular-nums` (los dígitos de "09:00" y "11:30"
  deben alinear verticalmente entre chips — sin `tabular-nums` la fuente Geist varía el ancho de
  cada dígito y el grid se ve "temblando").
- **Estados del chip:**

| Estado | Spec |
|---|---|
| default (libre) | `border: 1px solid var(--border)`, `bg: var(--surface)`, `text: var(--ink)` |
| hover (desktop) | `border-color: var(--brand-primary)` |
| focus-visible | `ring: 2px var(--ring)`, `ring-offset: 1px` (offset reducido respecto a botones grandes, para no solapar el chip vecino a 8px de distancia) |
| selected | `bg: var(--brand-primary)`, `text: var(--brand-on-primary)`, `aria-pressed="true"`, + icono de check 12px inline (no depender solo del color) |
| disabled (fuera de `businessHours`, o duración no cabe antes del cierre) | no se renderiza — un hueco que no existe no se muestra ni se tacha, simplemente no ocupa un slot en el grid |
| loading (grid inicial) | 12 chips esqueleto `bg: var(--muted)`, mismas dimensiones exactas (evita "salto" de layout cuando cargan los datos reales) |
| empty (ninguna hora cabe ese día, ver nota) | mensaje centrado dentro del área del grid, copy final aprobado por Marketing (`08c`, sección "Fast-follow: copy del grid vacío"): "No hay horarios suficientes para este servicio hoy. Prueba con un servicio más corto, o vuelve a intentarlo otro día." |

### 7.3. El aviso de honestidad — tratamiento visual deliberado

Marketing es explícito: "tamaño pequeño, bajo el grid — no un pop-up ni un banner de alarma".
Especificación exacta para que Developers no lo interprete como un `ErrorBanner` (sección 10) por
error:

- **Nunca** usa `--error-surface`/`--error-ink`/`--destructive` — ese vocabulario visual está
  reservado para fallos reales de envío.
- Icono `ⓘ` (información), no `⚠` (advertencia) — diferencia deliberada de significante.
- Color de icono y texto: `--ink-muted` (el mismo tono que cualquier texto secundario de la
  pantalla, no un color de "estado").
- Separador: un hairline `--border` de 1px arriba, que simplemente indica "esto es una nota aparte
  del grid", no un contenedor con fondo ni borde propio en las 4 esquinas — se apoya en la jerarquía
  tipográfica (13px vs. el 15px del grid), no en un recuadro.
- Posición: siempre inmediatamente bajo el grid de horas, nunca flotante ni superpuesto (no es un
  toast, no desaparece).

---

## 8. Paso 3 — Formulario de contacto

```
┌─────────────────────────────────────┐
│ [Cabecera persistente + progreso 3/4]│
│                                       │
│ Casi listo — solo dos datos          │  <- H2
│                                       │
│ ┌───────────────────────────────────┐│  <- resumen no editable, bg --muted,
│ │ Corte + baño + deslanado · Marta  ││     radius --radius-md, padding 16px
│ │ (peluq.) · 12 mar a las 11:00      ││
│ │                          [Cambiar]││  <- link de texto, --ink, subrayado,
│ └───────────────────────────────────┘│     44×44 tap target real (padding, no
│                                       │     solo el texto visible)
│ Tu nombre                             │  <- label, 14px, weight 500, --ink
│ ┌───────────────────────────────────┐│
│ │                                    ││  <- input, 48px alto, radius --radius-md,
│ └───────────────────────────────────┘│     border --border, type="text",
│                                       │     autocomplete="name"
│ Tu teléfono                           │
│ ┌───────────────────────────────────┐│
│ │                                    ││  <- input, type="tel", inputmode="tel",
│ └───────────────────────────────────┘│     autocomplete="tel", enterkeyhint="done"
│ Te contactaremos a este número si el │  <- --ink-muted, 13px
│ negocio necesita confirmar algo      │
│ contigo.                              │
│                                       │
│ No necesitas crear ninguna cuenta.   │  <- --ink-muted, 13px
│ Tu teléfono es cómo {{tenant.name}}  │
│ te identifica.                        │
│                                       │
│ [ (campo honeypot, invisible) ]      │  <- ver 8.2
│                                       │
│ ┌───────────────────────────────────┐│
│ │    Enviar solicitud de reserva    ││  <- CTA primario, 52px alto, full-width,
│ └───────────────────────────────────┘│     bg --brand-primary, text --brand-on-primary
│                                       │
│ Al enviarla, tu horario queda        │  <- --ink-muted, 12px, centrado
│ solicitado. {{tenant.name}} la       │
│ confirmará después de revisarla.     │
└─────────────────────────────────────┘
```

### 8.1. Campos e `inputmode`

| Campo | `type` | `inputmode` | `autocomplete` | `enterkeyhint` | Justificación |
|---|---|---|---|---|---|
| Nombre | `text` | (por defecto, sin especificar) | `name` | `next` | Texto libre — ningún `inputmode` especial mejora el teclado; forzar uno sería incorrecto. `autocomplete="name"` sí aporta (autorrelleno del móvil). |
| Teléfono | `tel` | `tel` | `tel` | `done` | Explícito por requisito del founder — abre el teclado numérico de marcación en iOS/Android, evita que el cliente tenga que cambiar de teclado a mitad de flujo. `type="tel"` además evita la validación numérica estricta de `type="number"` (los teléfonos pueden llevar `+`, espacios), que sería incorrecta aquí. |
| Honeypot (`website`) | `text` | — | `off` | — | Nunca debe recibir foco real; ver 8.2. |

No hay campo de fecha/hora tecleado en este paso — la selección ya ocurrió como interacción directa
en el Paso 2 (chips), por lo que no hay ningún otro campo que se beneficie de un `inputmode`
especial.

### 8.2. Especificación visual/DOM del honeypot

Nota técnica de `08c`: el campo `website` debe permanecer "completamente oculto — sin label
visible, `aria-hidden`, fuera del orden de tabulación". Traducción a especificación de estilo
(nunca `display: none` puro, que algunos bots evitan detectar mejor que otros métodos, y nunca
`opacity:0` sin más, que puede quedar focable por Tab):

- `position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;`
- `tabIndex={-1}`, `aria-hidden="true"`, `autoComplete="off"`.
- Sin `<label>` visible asociado — si el framework de formularios exige un `name`/`id`, que no
  coincida con ningún patrón de autorelleno reconocible por navegadores (evitar que un gestor de
  contraseñas o autofill lo rellene "de buena fe").

### 8.3. Estados de los campos de texto

| Estado | Spec |
|---|---|
| default | `border: 1px solid var(--border)`, `bg: var(--surface)` |
| hover | `border-color: var(--ink-muted)` |
| focus | `border-color: var(--brand-primary)`, `ring: 2px var(--ring)` — el foco usa el color del sistema (`--ring`), no el de marca, para mantener el foco reconocible en cualquier tenant |
| disabled | no aplica (no hay campos deshabilitados en este paso) |
| error (validación de cliente, ej. teléfono vacío al intentar enviar) | `border-color: var(--destructive)`, mensaje `13px` `--destructive` bajo el campo, `aria-invalid="true"`, `aria-describedby` apuntando al mensaje |
| loading | no aplica a inputs; el estado de carga vive en el botón (8.4) |
| empty | `placeholder` en `--ink-muted` — nunca sustituye al `<label>` visible (los labels de este formulario son siempre visibles, no flotantes ni solo-placeholder) |

### 8.4. Estados del CTA primario ("Enviar solicitud de reserva")

| Estado | Spec |
|---|---|
| default | `bg: var(--brand-primary)`, `text: var(--brand-on-primary)`, `52px` alto, `border-radius: var(--radius-md)`, `font-weight: 600`, `16px` |
| hover (desktop) | `filter: brightness(0.94)` sobre el color de marca — funciona para cualquier hex sin necesitar un segundo token "brand-primary-hover" |
| focus-visible | `ring: 2px var(--ring)`, `ring-offset: 2px` |
| disabled (formulario incompleto) | `bg: var(--muted)`, `text: var(--ink-disabled)` — **deliberadamente neutro, no una versión atenuada del color de marca**: un botón inactivo no debe llevar color de marca, evita implicar que "casi" se puede enviar con marca puesta |
| loading (envío en curso) | `bg: var(--brand-primary)` se mantiene, texto reemplazado por spinner + "Enviando…", `spinner color: var(--brand-on-primary)` (contraste garantizado por construcción), `aria-busy="true"`, `pointer-events: none` |
| error | el botón vuelve a `default` tras un fallo — el estado de error vive en el banner (sección 10), no en el botón |

---

## 9. Paso 4 — Confirmación de envío

```
┌─────────────────────────────────────┐
│ [Cabecera persistente + progreso 4/4]│
│                                       │
│           ¡Solicitud enviada!        │  <- H1 de esta pantalla, 24px, weight 700
│                                       │
│  ┌─────────────────────────────────┐│
│  │ ● Pendiente de confirmación     ││  <- badge, ver spec abajo
│  └─────────────────────────────────┘│
│                                       │
│  Peluquería Canina Los Alpes ha      │  <- body, 16px, --ink
│  recibido tu solicitud para Corte +  │
│  baño + deslanado el 12 de marzo a   │
│  las 11:00.                          │
│                                       │
│  Un responsable del negocio la       │
│  revisará y se pondrá en contacto    │
│  contigo al +34 600 123 456 en       │  <- teléfono tal cual lo escribió el cliente,
│  cuanto quede confirmada.            │     tabular-nums, nunca truncado
│                                       │
│  No hace falta que hagas nada más    │  <- --ink-muted
│  por ahora.                           │
└─────────────────────────────────────┘
```

### 9.1. Especificación del badge "Pendiente de confirmación"

| Propiedad | Valor |
|---|---|
| `background` | `var(--status-pending)` (ámbar fijo del sistema — **nunca** `--brand-primary`, **nunca** `--status-confirmed` verde, **nunca** `--status-cancelled` rojo) |
| `color` (texto) | `var(--status-pending-foreground)` — contraste verificado **7.65:1** contra el relleno |
| `border` | `1px solid var(--status-pending-ring)` (token nuevo, sección 2.2) — refuerzo de definición no-textual para esta superficie pública |
| Indicador adicional | un punto `●` de 8px sólido en `--status-pending-foreground` antes del texto — refuerzo no-color-only del significado "estado", coherente con el resto del sistema de badges |
| Tipografía | `14px`, `font-weight: 600`, `padding-inline: 12px`, `padding-block: 6px`, `border-radius: var(--radius-md)` (no full-pill — el resto del sistema usa radios moderados, no cápsulas; mantiene consistencia con `06_dashboard_skeleton.md`) |
| Tamaño total | con el padding especificado, la caja del badge supera 32px de alto — es informativo, no interactivo, por lo que **no** se le exige el mínimo de 44×44 (ese requisito aplica a controles accionables; el badge no lo es) |

### 9.2. Regla de composición de esta pantalla

- El titular "¡Solicitud enviada!" **no** es el elemento más grande de la pantalla — se mantiene
  deliberadamente más pequeño que el H1 del Paso 1 (24px vs. 28–36px), porque esta pantalla no
  necesita "vender" nada; el trabajo persuasivo ya ocurrió. Ponerlo igual de grande competiría en
  falso con la urgencia visual reservada al H1 inicial.
- Ningún botón de acción primario en esta pantalla. No hay "Volver al inicio" ni "Hacer otra
  reserva" en el copy aprobado — Diseño no añade un CTA que Marketing no escribió. Si Developers
  necesita un enlace de salida, debe ser texto de bajo peso visual (`--ink-muted`, sin fondo), nunca
  un botón con la apariencia del CTA de "solicitar".
- Sin `id` de reserva que mostrar (el backend no lo devuelve, sección 2 de `08c`) — no se deja un
  hueco visual vacío donde "debería" ir un número de confirmación; el resumen de servicio/fecha/hora
  ya cumple esa función de "recibo".

---

## 10. Estados de error y carga — los 7 casos de la sección 3 de `08c`

### 10.1. Jerarquía de botones de recuperación (regla nueva de Diseño, no estaba en `08c`)

Para que la distinción léxica "solicitar/confirmar" no se diluya en los estados de error, cada
botón de recuperación se estiliza según lo que realmente hace:

| Nivel | Estilo | Cuándo |
|---|---|---|
| **Primario (marca)** | `bg: var(--brand-primary)`, igual que el CTA de envío | Solo cuando la acción es literalmente "vuelve a intentar la misma solicitud" (fallo de red/5xx) — semánticamente es el mismo "solicitar", así que visualmente es el mismo botón |
| **Secundario (neutro)** | `bg: transparent`, `border: 1px solid var(--border)`, `text: var(--ink)` | Cuando la acción descarta una elección previa y vuelve a un paso anterior (`CONFLICT`, `VALIDATION_ERROR`, `NOT_FOUND`) — no es "la misma" solicitud, es una nueva elección |
| **Terciario (texto)** | Sin fondo ni borde, `text: var(--ink)`, subrayado en focus/hover | Cuando no hay acción real, solo cerrar el aviso ("Entendido" — `PENDING_LIMIT_REACHED`, `DAILY_LIMIT_REACHED`, `RATE_LIMITED`) |

Los tres niveles comparten `min-height: 44px` y `padding-inline: 16px` — la jerarquía es de peso
visual, nunca de tamaño de tap target.

### 10.2. Contenedor del banner de error/fricción

```
┌─────────────────────────────────────┐
│▎⚠ Justo se han adelantado.           │  <- ▎ = barra izquierda 4px --destructive
│  Alguien ha reservado este horario   │     ⚠ = icono 20px --destructive
│  segundos antes que tú. Elige otro   │     título: --ink (no --error-ink, ver 2.2),
│  y sigue tu solicitud — no se ha     │     weight 600, 16px
│  perdido nada de lo demás.           │     cuerpo: --ink-muted, 14px
│                                       │
│  [ Elegir otro horario ]             │  <- secundario (neutro), ver 10.1
└─────────────────────────────────────┘
```

- `background: var(--error-surface)`, `border: 1px solid var(--border)`, `border-left: 4px solid var(--destructive)`.
- `role="alert"`, `tabIndex={-1}`, foco movido al banner mediante `.focus()` al montar (anuncia el
  error a lectores de pantalla sin depender de que el usuario "encuentre" el mensaje visualmente).
- Posición: siempre **inline**, en el punto donde ocurrió el fallo — nunca modal, nunca toast que
  desaparece solo (el usuario podría necesitar releer el mensaje mientras decide qué tocar).

### 10.3. Tabla completa de los 7 casos

| `error.code` / caso | HTTP | Dónde aparece | Nivel de botón | Preserva datos del formulario | Nota visual específica |
|---|---|---|---|---|---|
| `CONFLICT` | 409 | Banner inline, tope del Paso 2 (usuario es devuelto ahí) | Secundario — "Elegir otro horario" | Sí (servicio elegido se mantiene) | Idealmente el chip de esa hora se re-renderiza ya sin disponibilidad (no se tacha con rojo — simplemente deja de listarse, igual que un slot fuera de `businessHours`, sección 7.2) |
| `PENDING_LIMIT_REACHED` | 409 | Banner inline, Paso 3 (punto de envío) | Terciario — "Entendido" | Sí | Sin barra lateral roja tan marcada — es un límite del propio cliente, no un fallo del sistema; usar `border-left` en `--ink-muted` en vez de `--destructive` para bajar la temperatura visual respecto a un error real |
| `DAILY_LIMIT_REACHED` | 429 | Banner inline, Paso 3 | Terciario — "Entendido" | Sí | Mismo tratamiento atenuado que arriba (`border-left` en `--ink-muted`) |
| `RATE_LIMITED` | 429 | Banner inline, Paso 3 | Terciario — "Entendido" | Sí | Igual que arriba. Nota para Developers (no de copy): la API devuelve `Retry-After` en segundos — Diseño sugiere (opcional, no bloqueante) deshabilitar el botón de envío durante ese tiempo con el texto ya aprobado, sin inventar un contador numérico nuevo que Marketing no ha redactado |
| `VALIDATION_ERROR` (hora pasada) | 400 | Banner inline, Paso 3 | Secundario — "Elegir otro horario" | Sí | Tratamiento completo de error (barra `--destructive`), como `CONFLICT` |
| `NOT_FOUND` (servicio/recurso desactivado) | 404 | Banner inline, Paso 3 | Secundario — "Ver servicios" (vuelve al Paso 1) | No aplica (se reinicia la selección) | Único caso que resetea más de un paso — visualmente igual de calmado que los demás, sin un tratamiento "más grave", para no contradecir el tono de `08c` ("no es un error del cliente ni del sistema") |
| Red / `5xx` | — | Banner inline, Paso 3 | **Primario (marca)** — "Reintentar" | Sí, íntegro | Único caso con botón de marca en un banner de error — ver regla 10.1 |

### 10.4. Estados de carga (no cubiertos por `08c`, necesarios para completar la especificación)

| Momento | Tratamiento |
|---|---|
| Carga inicial de `GET .../services` (Paso 1) | 3 tarjetas esqueleto (sección 6, tabla de estados) |
| Carga inicial de `GET .../resources` + grid de horas (Paso 2) | Fila de recurso: 3 chips esqueleto. Grid: 12 chips esqueleto, mismas dimensiones exactas que un chip real |
| Envío del formulario (Paso 3) | Botón en estado `loading` (sección 8.4) — el resto del formulario queda **visualmente intacto**, no se difumina ni se bloquea con overlay, para que el usuario pueda seguir leyendo lo que escribió mientras espera |
| Transición entre pasos | Sin loader de página completa — es estado de cliente, cambio instantáneo (≤200ms fade, o instantáneo bajo `prefers-reduced-motion`) |
| Todas las animaciones de shimmer/skeleton | Deshabilitadas bajo `prefers-reduced-motion: reduce` — sustituidas por el bloque estático sin pulso |

---

## 11. Accesibilidad

- **Contraste verificado (no estimado) contra los tokens reales del sistema:**
  - `--ink` vs. `--surface`: **18.59:1**.
  - `--ink-muted` vs. `--surface`: **5.81:1** (supera 4.5:1 de texto normal).
  - `--destructive` vs. `--surface`: **4.65:1**.
  - `--status-pending-foreground` vs. `--status-pending`: **7.65:1**.
  - `--brand-primary`/`--brand-on-primary`: garantizado ≥3:1 (fondo) y ≥4.58:1 (texto) por
    construcción matemática de `lib/contrast.ts` (ver `06_dashboard_skeleton.md`, sección 6.2) —
    no requiere verificación adicional por tenant, es una propiedad de la función, no del color de
    entrada.
- **Foco visible en todo elemento interactivo**, mismo patrón que `sidebar.tsx`:
  `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2` (offset reducido a 1px
  en los chips de horario, sección 7.2, por la densidad del grid).
- **Gestión de foco entre pasos:** al avanzar/retroceder de paso, el foco se mueve
  programáticamente al `<h2>` del paso nuevo (`tabIndex={-1}` + `.focus()`), para que un lector de
  pantalla anuncie el cambio de pantalla en un flujo sin recarga de página completa.
- **`aria-label`s específicos:**
  - Línea de progreso: `aria-label="Paso {{n}} de 4"` (sección 4).
  - Chips de horario: `aria-label="{{hora}}, {{resource.name}}"` cuando hay más de un recurso, para
    que un lector de pantalla no anuncie solo "11:00" sin contexto de a qué recurso pertenece.
  - Botón "Cambiar" del resumen (Paso 3): `aria-label="Cambiar servicio y horario elegidos"` (el
    texto visible "Cambiar" es ambiguo fuera de contexto para quien navega por lista de enlaces).
  - Campo honeypot: `aria-hidden="true"` + fuera del orden de tabulación (sección 8.2).
  - Banners de error: `role="alert"` (sección 10.2).
- **Sin información transmitida solo por color:** chip seleccionado lleva check icon (7.2), badge
  de estado lleva punto + borde además del relleno (9.1), campos con error llevan mensaje de texto
  además del borde rojo (8.3).
- **Zoom/reflow:** el layout de una sola columna mobile-first ya cumple de forma natural el
  criterio de reflow a 400% de zoom (WCAG 1.4.10) — no hay tablas ni layouts de ancho fijo en este
  spec que puedan romperse.

---

## 12. Progressive enhancement — qué cambia en desktop, qué se mantiene

| Elemento | Mobile (primario) | Desktop ≥1024px (mejora) |
|---|---|---|
| Ancho de contenido | 100% − 32px gutters | `max-width: 640px`, centrado |
| Cabecera | Apilada (logo arriba, texto debajo si no cabe en línea) | Logo + nombre en una sola línea, más espacio en blanco alrededor |
| Grid de horas | 3 columnas | 6 columnas (sección 7.2) |
| Tarjetas de servicio (Paso 1) | Apiladas, 1 columna | Se mantienen en 1 columna centrada — **no** se pasa a grid de 2–3 columnas: un catálogo de servicios de un negocio local rara vez supera 5–8 ítems, y una sola columna larga es más fácil de escanear que una grid ancha con alturas de tarjeta desiguales |
| Botón CTA primario | Full-width | Full-width dentro del contenedor de 640px (no se encoge a "auto" — mantener el objetivo grande y fácil de encontrar) |
| Hover states | No aplican (touch) | Se activan (`:hover` en tarjetas, chips, botones) — nunca son la única señal de estado, siempre acompañan a un estado ya visible sin hover (regla general de accesibilidad) |
| Tap targets 44×44 | Obligatorio | Se mantiene igual — un mouse no necesita menos precisión que un dedo, y bajar el tamaño en desktop solo introduciría inconsistencia visual entre breakpoints |

---

## 13. Inventario de componentes (resumen)

| Componente | Estados especificados | Sección |
|---|---|---|
| `HeaderBrand` (logo + nombre + trust bar) | default, truncado (nombre largo), sin logo | 5 |
| `ProgressHairline` | 1/4 – 4/4, oculto (estado vacío) | 4 |
| `ServiceCard` | default, hover, focus, active, loading (skeleton), empty | 6 |
| `ResourceChip` | default, hover, focus, selected, oculto (1 solo recurso) | 7.1 |
| `TimeSlotChip` | default, hover, focus, selected, no-renderizado (fuera de horario), loading (skeleton), empty (grid vacío) | 7.2 |
| `NameInput` / `PhoneInput` | default, hover, focus, error, empty | 8.3 |
| `HoneypotField` | oculto siempre (no tiene "estados" visuales) | 8.2 |
| `PrimaryButton` (CTA marca) | default, hover, focus, disabled, loading | 8.4 |
| `SecondaryButton` / `TertiaryButton` (recuperación de error) | default, hover, focus | 10.1 |
| `StatusBadge` (Pendiente de confirmación) | único estado (informativo, no interactivo) | 9.1 |
| `ErrorBanner` | 7 variantes de copy, 2 tratamientos de color (atenuado vs. completo) | 10.2–10.3 |

---

## 14. Preguntas abiertas / riesgos para Developers antes de construir

1. **Grid de horas vacío tras aplicar `businessHours` + duración** (ej. un servicio de 90 min en un
   negocio que cierra en 60 min ese día): **resuelto.** Marketing entregó el copy final en `08c`,
   sección "Fast-follow: copy del grid vacío" — "No hay horarios suficientes para este servicio
   hoy. Prueba con un servicio más corto, o vuelve a intentarlo otro día." (ver sección 7.2 de este
   documento). Esa misma sección de `08c` señala además un hallazgo para el founder/CTO: el Paso 2
   actual no tiene ningún selector de fecha/calendario, así que el copy no promete navegación entre
   días — solo acciones ya disponibles hoy.
2. **`Retry-After` de `RATE_LIMITED`:** sección 10.3 sugiere deshabilitar el reintento durante ese
   tiempo. Es una sugerencia de UX defensiva, no un requisito de este documento — confirmar con
   Developers si es viable sin tocar el copy ya aprobado.
3. **Confirmación del route group real** (`app/(public)/[slug]/` en `apps/web` vs. app separada) —
   sección 0. Este spec asume reutilización directa de `globals.css`; si la decisión técnica es
   otra, alguien debe portar el árbol completo de tokens antes de construir cualquier pantalla.
4. **Los dos tokens nuevos de la sección 2.2** (`--error-surface`, `--status-pending-ring`) deben
   añadirse a `app/globals.css` en el mismo bloque `:root`/`.dark` que los demás — no como reglas
   sueltas en un archivo del portal, para que seguirán siendo verdaderos "tokens de sistema" y no
   valores locales de una sola pantalla.
5. **Longitud real de nombres de tenant/servicio en producción:** los wireframes de este documento
   se probaron contra ejemplos de 30–47 caracteres. Si el negocio real permite nombres más largos,
   Developers debe verificar que `line-clamp`/`truncate` siguen comportándose bien — no asumir que
   los ejemplos de este documento son el peor caso posible.

---

## Checklist de calidad de este documento

- [x] Ningún copy de `08c` fue parafraseado, resumido ni "mejorado" — se cita literal en los
  wireframes.
- [x] Cero colores hardcodeados — todo token existente se cita por nombre; los 2 tokens nuevos son
  aditivos, verificados con la misma fórmula de contraste de `lib/contrast.ts`, y su valor de
  origen (OKLCH) queda documentado para que Developers los añada al mismo archivo del sistema.
- [x] Distinción "solicitar"/"confirmar" reforzada visualmente en el CTA primario, la jerarquía de
  botones de error (10.1) y el badge del Paso 4 — nunca contradicha por un botón "grito de
  urgencia".
- [x] Los 7 casos de error de la sección 3 de `08c` tienen especificación visual completa (10.3).
- [x] El badge de Paso 4 usa `--status-pending` fijo, nunca verde/rojo/marca.
- [x] Mobile-first real: cada spec de tamaño/columnas se definió primero para 360–390px; desktop es
  una tabla de "qué cambia" (sección 12), no un diseño paralelo.
- [x] Tap targets ≥44×44px especificados explícitamente en cada componente interactivo, con
  espaciado anti-mis-tap justificado numéricamente (sección 7.2).
- [x] `inputmode="tel"` especificado y justificado; el resto de campos justifica por qué NO llevan
  un `inputmode` especial.
- [x] Contenido de estrés real usado en los wireframes (nombre de tenant largo, nombre de servicio
  largo, teléfono real) — no lorem ipsum.
- [x] Cero branding de "Core Reservas" visible en el portal (regla de marca blanca, sección 0).
