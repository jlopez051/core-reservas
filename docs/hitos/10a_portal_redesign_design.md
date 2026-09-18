Documento de decisión: Hito 10 — Blueprint de Diseño del rediseño visual del Portal Público de Reservas

Proyecto: Core Reservas (SaaS Multi-Tenant, marca blanca)
Fase: Hito 10a (Diseño) — **blueprint de decisión, sin código de producción** (nada en `apps/` ha sido tocado)
Estado: Propuesta de Diseño — el founder lee este documento junto a `docs/hitos/10b_portal_redesign_marketing.md`
y elige dirección **antes** de que Developers escriba nada.
Autor: VP de Diseño, Task Force Core Reservas
Fuentes leídas directamente (no de memoria): `CLAUDE.md` raíz, `apps/web/CLAUDE.md`,
`docs/hitos/08d_fase3_design_spec.md`, `docs/hitos/09a_blueprint_design.md`, `docs/hitos/10b_portal_redesign_marketing.md`,
`apps/web/app/globals.css`, `apps/web/lib/contrast.ts`, `apps/web/app/layout.tsx`,
`apps/web/app/(public)/[slug]/{layout,page}.tsx`, todos los `apps/web/components/public/*`,
`apps/web/components/ui/button.tsx`, `apps/web/lib/business-hours.ts`, `apps/web/types/public.ts`.

**Maqueta de decisión (ejecutable, fuera de `apps/`):** `docs/hitos/assets/10a_portal_directions_prototype.html`.
Se abre con doble clic. Permite alternar Portal ACTUAL / Dirección 1 / 2 / 3, los 4 pasos, 8 colores primarios
extremos + selector libre, nombre corto/largo/XL, con/sin logo y móvil/escritorio. Lleva **portado 1:1** el
algoritmo de `lib/contrast.ts`, así que lo que se ve es lo que el portal real producirá con ese color.
Muestra en vivo los ratios de contraste. Las medidas en píxeles de este documento salen de ella (Chromium
headless, 360 px de ancho, fuentes reales), no de estimaciones.

---

## 0. Resumen ejecutivo

**Recomendación: Dirección 1 "Recibo".** El portal pasa a ser *un recibo que se va rellenando*: una tarjeta
"Tu solicitud" (servicio, horario, contacto) que crece con cada paso, tipografía de datos en Geist Mono
(ya cargada, cero fuentes nuevas), una barra de progreso de marca de 4 px en el borde superior y, en escritorio,
un layout de 2 columnas con el recibo fijo a la derecha. La marca del tenant vive en el relleno (progreso,
CTA, selección), nunca en el texto, así que **sigue siendo AA con cualquier color primario**.

Por qué no las otras dos: la Dirección 2 "Cartel" (banda de marca a sangre) da la máxima presencia de marca
pero es la única cuyo resultado depende de la suerte cromática del tenant (medido: un primario casi blanco se
convierte en una banda lavanda `#8d8db9`; uno amarillo pastel, en una banda mostaza `#a89100`). La Dirección 3
"Sereno" (serif, una decisión por pantalla) es la más calmada pero la que peor usa el móvil (rejilla de horarios
de 550 px frente a 200 px) y la menos distintiva.

Además de elegir dirección, este blueprint destapa **5 fallos de accesibilidad reales del portal actual**
(sección 1.2) que hay que corregir sea cual sea la dirección elegida — incluido uno que nace de mi propio `08d`
(sección 1.3). Y reconcilia el blueprint de Marketing (sección 9): 11 puntos de decisión (K1–K11), ninguno bloqueante.

---

## 1. Auditoría visual crítica del portal actual

Método: lectura línea a línea del código + medición en la maqueta con la réplica fiel del portal actual
("Actual" en la maqueta) + ratios WCAG calculados con la misma fórmula que `lib/contrast.ts`.

### 1.1 Puntuación por eje

| Eje | /10 | Veredicto | Evidencia principal |
|---|---|---|---|
| Jerarquía | 5 | El H1 de marketing manda demasiado y a la vez empuja la acción fuera de pantalla; dos titulares apilados en el paso 1 (H1 + H2) | `portal-header.tsx:47-56` (H1 28/36 px solo en el paso 1) + `step1-service.tsx:37-40`. Con un nombre de 68 caracteres el H1 ocupa 5 líneas y **la primera tarjeta empieza a 526 px** (medido; ver 1.4) |
| Espaciado y ritmo | 6 | Escala 4/8/12/16/24/32 coherente; pero la cabecera cambia de altura entre pasos (el H1 solo existe en el paso 1, el contenido "salta") y hay 112 px muertos al final | `portal-header.tsx:47` (condicional por paso); `layout.tsx:61` `pb-16` **+** `page.tsx:192` `pb-12` |
| Contraste y accesibilidad | 5 | Los tokens de texto son excelentes (ink 18,59:1, ink-muted 5,81:1) pero hay 5 fallos reales (1.2) | ver 1.2 |
| Tipografía | 5 | Una sola familia sin voz propia; **9 tamaños** (12, 13, 14, 15, 16, 20, 24, 28, 36) con casi-duplicados 13/14/15; la frase más importante del embudo a 12 px | `step3-contact.tsx:198` `text-xs`; `text-[13px]` en 11 sitios; `time-slot-grid.tsx:47` `text-[15px]` |
| Componentes | 6 | Semántica sólida (`<button>`, `aria-pressed`, labels visibles, `inputMode`); estética = tarjetas outline de shadcn sin carácter | `service-card.tsx:26`; `resource-chip.tsx:29-33` |
| Estados | 7 | Buena cobertura (skeletons, vacío, 7 errores inline, `aria-busy`); faltan el día en el resumen y un error de carga distinto de "sin servicios" | `step1-service.tsx:23-32` vs. `page.tsx:78,85` (`.catch(() => setServices([]))`); `step3-contact.tsx:94` |
| Marca blanca / identidad del tenant | **3** | El color del tenant aparece en 3 sitios diminutos (hairline de 3 px, texto "Elegir", chips/CTA); el logo es opcional y de 44 px. Un portal de cualquier tenant parece la misma plantilla | `portal-header.tsx:30-38, 75-80`; `layout.tsx:61` fondo neutro |
| Escritorio | **3** | Una columna de 640 px flotando en una página vacía; cabecera dentro de la columna; nada aprovecha el ancho | `page.tsx:192` `max-w-[640px]`; `portal-header.tsx:28` |
| Distintividad (anti-genérico) | 4 | Geist + tarjetas con borde + acento de marca = el look por defecto de shadcn. La única idea propia (hairline de progreso de marca) mide 3 px | `08d` §4 |
| **Media** | **4,9 / 10** | Correcto y honesto; no memorable, no "de" ningún negocio | |

### 1.2 Cinco fallos de accesibilidad verificados (bloquean el envío a producción según el estándar del departamento)

| # | Fallo | Evidencia | Medida | Criterio WCAG | Arreglo |
|---|---|---|---|---|---|
| A1 | **La marca se usa como texto sobre la superficie.** `getAccessibleBrandColors` solo garantiza 3:1 (componente de UI), no 4,5:1 (texto). En 6 de 9 colores probados el texto "Elegir" no llega a AA | `service-card.tsx:33` `text-brand-primary` a 14 px | 3,02:1 a 3,68:1 con naranja, magenta, cian, amarillo, pastel y casi blanco (tabla 2.2) | 1.4.3 | Regla R1: la marca es **relleno**, nunca texto sobre superficie |
| A2 | **Foco de teclado casi invisible en los botones.** El `Button` de shadcn usa `focus-visible:ring-3 ring-ring/50` sin offset; `PrimaryButton` y el botón del `ErrorBanner` no lo sustituyen | `components/ui/button.tsx:7`; `primary-button.tsx:37-42`; `error-banner.tsx:55-79` | `--ring` al 50 % sobre superficie = **1,67:1** (necesita 3:1) | 1.4.11 / 2.4.7 | Regla R4: `outline: 2px solid var(--ink)` + offset 2 px |
| A3 | **Bordes de campos y chips de 1,31:1.** Los inputs, chips de hora, chips de recurso y tarjetas se identifican solo por `--border` | `step3-contact.tsx:124,147,173`; `time-slot-grid.tsx:51`; `resource-chip.tsx:33`; `service-card.tsx:26` | `--border` sobre `--surface` = **1,31:1** (necesita 3:1 para el límite de un control) | 1.4.11 | Token nuevo `--border-strong` (3,56:1), sección 3 |
| A4 | **`<html lang="en">`** en un portal 100 % en español: los lectores de pantalla lo leerán con voz inglesa | `app/layout.tsx:23` | — | 3.1.1 | `lang="es"` (afecta también al dashboard, que está en español) |
| A5 | **Foco basado en `box-shadow` (`ring-*`)** desaparece en el modo de alto contraste de Windows (`forced-colors`) | todos los `focus-visible:ring-*` del portal | — | 2.4.7 | `outline` en vez de `ring` (R4) |

Menores, mismo lote: la microcopy de expectativa a 12 px (`step3-contact.tsx:198`, `text-xs`; contraste 5,81:1 pero
tamaño por debajo de cualquier umbral razonable de legibilidad, y es la frase que evita que el cliente crea que ya
está reservado — Marketing lo marca como C2 en su §1.4); `hover:border-brand-primary/40` da 1,5:1 con primarios pálidos
(`service-card.tsx:26`, `time-slot-grid.tsx:51`), es decir, invisible; el alto fijo `h-11` de los chips
(`time-slot-grid.tsx:47`) no crece con el zoom de texto (usar `min-h-11`).

### 1.3 Corrección de mi propio `08d` (honestidad de auditoría)

`08d` §2.2 y el código que lo implementó (`error-banner.tsx:49`) ponen el **título** del banner de error en
`--destructive` sobre `--error-surface` argumentando "AA para texto en negrita/grande". Ese razonamiento es
incorrecto: WCAG define texto grande como ≥ 24 px, o ≥ 18,66 px en negrita. Un título de **16 px semibold no es
texto grande**, y el ratio real es **4,22:1** (< 4,5:1). Es un fallo AA. Corrección para cualquier dirección: el
título del banner va en `--ink` (18:1); la señal de error la llevan la barra lateral `--destructive` (no-texto,
4,65:1) y el icono. Esto cambia la regla de composición de `08d` §2.2 y §10.2.

### 1.4 Medidas en la maqueta (Chromium, 360 px de ancho; y de la primera acción por encima del pliegue)

Posición vertical (px desde el tope de la página) del primer elemento accionable del paso 1. Menos es mejor.
Criterio de Marketing (`10b` §8.5): la primera tarjeta debe empezar dentro del primer viewport 360×640 incluso con nombre de 60+ caracteres;
con barra del navegador móvil el viewport útil real ronda 540 px.

| Nombre del tenant | Actual | D1 Recibo | D2 Cartel | D3 Sereno |
|---|---|---|---|---|
| corto (12) | 430 | **298** | 386 | 340 |
| largo (54) | 494 | **326** | 443 | 410 |
| XL (68) | **526** (roza el límite útil) | **353** | 443 | 443 |
| XL con H1 sin nombre (opción de contingencia) | 397 | 271 | 357 | 309 |

Aviso de método: las tres direcciones nuevas aplican además las correcciones de copy de `10b` (una sola nota "Se
paga en el negocio", sin subtítulo duplicado, sin "Elegir"). Parte de la ganancia es de copy, no de estilo; no
se aisló. En el paso 2 la Dirección 1 **cuesta** píxeles (primera hora a 459 px frente a 357 px del actual,
por el recibo persistente y la línea de confianza); la rejilla de horas de 4 columnas lo compensa (sección 3.1: 200 px frente a 252 px del actual con 15 huecos).

---

## 2. Marco común de marca blanca (aplica a las tres direcciones)

El único contrato de color que tiene el portal es `getAccessibleBrandColors()`: `--brand-primary` ≥ 3:1 contra la
superficie y `--brand-on-primary` ≥ 4,58:1 contra `--brand-primary` (propiedad matemática de la función). Todo lo
demás se deriva de ahí con estas reglas:

| Regla | Enunciado | Motivo medido |
|---|---|---|
| **R1** | La marca es **relleno o trazo no-textual**, nunca color de texto sobre la superficie ni sobre un tinte | 6 de 9 primarios fallan como texto (3,02–3,68:1) |
| **R2** | El texto sobre relleno de marca es siempre `--brand-on-primary` **al 100 % de opacidad**. Prohibido "texto secundario al 78 %" sobre marca | Con `#2F5BFF` el 78 % da 3,76:1 (falla); con magenta 4,70:1 |
| **R3** | Superficies tintadas de marca solo con `color-mix(in oklab, var(--brand-primary) ≤8%, var(--surface))` y solo con texto `--ink`/`--ink-muted` | Con un primario negro, el 8 % deja `--ink-muted` en 4,87:1 (pasa) y el 12 % en 4,44:1 (falla) |
| **R4** | Foco = `outline: 2px solid var(--ink); outline-offset: 2px` sobre superficie; sobre un área de marca (banda) = `var(--brand-on-primary)`. Nunca `box-shadow`/`ring` | `--ink` 18,59:1; el offset garantiza que el contraste se mide contra la superficie, no contra el relleno (ink sobre navy sería 1,02:1). `outline` sobrevive a `forced-colors` |
| **R5** | Todo control cuyo único identificador visual sea su borde usa `--border-strong` (nuevo) | `--border` = 1,31:1; `--border-strong` = 3,56:1 sobre `--surface` y 3,26:1 sobre `--muted` |
| **R6** | El portal es **solo claro**: `color-scheme: light` en el contenedor raíz | Ver sección 6.3 |
| **R7** | Nada de hover que dependa de la marca con alfa (`/40`) | 1,5:1 con primarios pálidos; el hover usa `--brand-tint` (≤8 %) o `--border-strong` |
| **R8** | Selección y estados jamás solo por color: check + relleno (chips/slots), punto + borde (badge) | `08d` §11, se mantiene |

### 2.1 Tokens nuevos comunes (aditivos, mismo bloque `:root` de `globals.css`, nunca un archivo local del portal)

| Token | Valor | Ratio | Uso |
|---|---|---|---|
| `--border-strong` | `oklch(0.62 0.014 260)` ≈ `#81868f` | 3,56:1 vs `--surface`; 3,26:1 vs `--muted` | Borde de inputs, chips, slots, tarjetas de servicio (R5) |
| `--brand-tint` | `color-mix(in oklab, var(--brand-primary) 8%, var(--surface))` | ink ≥ 15,7:1; ink-muted ≥ 4,87:1 en el peor caso (primario negro) | Hover/pressed de tarjeta y slot; cabeceras suaves. Derivado: **cero hex nuevos** |
| `--focus-ink` | `var(--ink)` | 18,59:1 | Color del `outline` de foco (R4) |

Sin variante `.dark` (R6): un token sin valor en `.dark` cae al de `:root`, que es el comportamiento deseado.

### 2.2 Test de colores extremos (mecanismo real de `lib/contrast.ts`, superficie `#fcfcfe`)

| Primario de entrada | Resultado del mecanismo | Texto sobre él | ¿Marca como texto? (R1) | Tinte 8 %: ink-muted |
|---|---|---|---|---|
| **Muy claro** `#FFF3A8` | **ajustado** → `#a89100` (mostaza oscuro), 3,05:1 vs superficie | negro 6,72:1 | ✗ 3,05 | 5,36 ✓ |
| **Casi blanco** `#F2F2F7` | **ajustado** → `#8d8db9` (**lavanda**), 3,09:1 | negro 6,64:1 | ✗ 3,09 | 5,39 ✓ |
| **Muy oscuro** `#0A0F2C` | sin ajuste, 18,34:1 | blanco 18,79:1 | ✓ 18,3 | 4,92 ✓ |
| **Negro** `#000000` | sin ajuste, 20,49:1 | blanco 21,0:1 | ✓ 20,5 | 4,87 ✓ |
| **Saturado magenta** `#FF0080` | sin ajuste, 3,68:1 | **negro** 5,56:1 | ✗ 3,68 | 5,11 ✓ |
| **Saturado cian** `#00D5FF` | **ajustado** → `#0099b8` (teal), 3,28:1 | negro 6,25:1 | ✗ 3,28 | 5,32 ✓ |
| **Saturado amarillo** `#FFD400` | **ajustado** → `#ad9000`, 3,03:1 | negro 6,77:1 | ✗ 3,03 | 5,37 ✓ |
| **Naranja** `#FF6A00` | **ajustado** → `#f56600`, 3,02:1 | negro 6,78:1 | ✗ 3,02 | 5,33 ✓ |
| **Azul medio** `#2F5BFF` | sin ajuste, 5,05:1 | blanco 5,17:1 | ✓ 5,04 | 5,21 ✓ |

Lecturas que gobiernan el diseño:
1. **El mecanismo garantiza accesibilidad, no fidelidad.** Un pastel se oscurece hasta 3:1 y **conserva el matiz pero
   cambia de carácter** (amarillo pastel → mostaza). Un casi-blanco/gris claro conserva su saturación HSL al bajar
   la luminosidad y **deriva a lavanda**: un tenant cuya marca es "blanco roto" verá periwinkle en todo lo que sea
   marca. Cuanto más área de marca, más se nota (Dirección 2).
2. **Sobre marcas saturadas el texto del botón sale NEGRO** (magenta, naranja, cian, amarillo). Es AA correcto
   (5,56–6,78:1) y a veces sorprende visualmente; no es un bug.
3. Ningún primario extremo rompe AA en ninguna de las tres direcciones **siempre que se cumplan R1–R5**.

---

## 3. Dirección 1 — "Recibo" (recomendada)

**Idea distintiva (una):** la solicitud es un recibo que se imprime línea a línea. Reemplaza al hairline de 3 px
como pieza única del portal: el recibo *es* el indicador de progreso, el resumen (que hoy no existe en el paso 2 ni
lleva día en el 3) y, en el paso 4, el comprobante. Conserva del `08d` la idea del hairline de marca, ahora como
barra de 4 px a sangre en el borde superior.

### 3.1 Sistema de tokens

| Dimensión | Especificación |
|---|---|
| **Color** | Fondo de página `--muted`; tarjetas y recibo `--surface`; texto `--ink`/`--ink-muted`; marca solo en: relleno de progreso (4 px), borde superior del recibo (4 px), CTA, chip/slot seleccionado. Cuota de marca ≈ 3–5 % del primer viewport (deliberadamente baja: es la dirección que menos depende del color) |
| **Tipografía** | **Geist** (UI) + **Geist Mono** (horas, precios, duración, teléfono, etiquetas del recibo). Ambas ya se cargan en `app/layout.tsx:5-13` → **cero fuentes nuevas, cero decisión de `next/font` que declarar**. Escala de 6 tamaños (vs 9 hoy): 13 · 14 · 16 · 18 · 24 (móvil) / 32 (≥1024) + mono 15. Mínimo absoluto 13 px (elimina el 12 px). H1 700 con `-0.01em`; H2 18/24 600; cuerpo 16/24; datos mono 500 |
| **Radios** | 6 px en chips/slots/inputs/botones (`--radius-sm`), 8 px en tarjetas (`--radius-md`), 10 px en el recibo (`--radius-lg`). Solo tokens existentes |
| **Sombras** | Ninguna. La elevación es borde (`--border` en recibo; `--border-strong` en controles) |
| **Densidad** | Compacta: filas 44–48 px, gap 8 px; rejilla de horas de **4 columnas** (chips ≈ 80×44 px a 360 px de ancho; hasta 66 px a 320 px, sigue cabiendo `✓ 11:00` en mono 15 px) |
| **Espaciado** | Escala 4/8/12/16/24/32. Gutter 16 px móvil, 24 px ≥640, contenedor 960 px ≥1024 |
| **Movimiento** | Un único movimiento: el ancho de la barra de progreso, 200 ms `ease-out`; las líneas del recibo aparecen con fade de 120 ms de opacidad (sin animar layout). Ambos `motion-reduce:transition-none` |

### 3.2 Logo y cabecera del tenant

- Barra superior, blanca, con `border-bottom: 1px solid var(--border)`: **placa de logo 48×48 px** (fondo blanco fijo,
  `border-radius: 6px`, `border: 1px solid var(--border)`, `object-fit: contain`, `padding: 4px`) + nombre en 600/15 px,
  `line-clamp-2` con `title` completo. Placa 48 px (sube de 44 px; dentro del máximo de 56 px de Marketing).
- **Tamaño reservado** aunque el logo falle o tarde: la placa fija 48×48 evita saltos de layout. Si `logoUrl` es `null`
  → se omite la placa y el nombre ocupa su sitio (nunca icono genérico ni monograma inventado). Si la imagen da error
  de carga (`onError`) → se oculta la placa (evita el icono de imagen rota); hoy `PortalHeader` se renderiza desde `page.tsx` (cliente), así que `onError` funciona; si se moviese
  al `layout.tsx` (servidor) habría que aislar un `<TenantLogo>` como isla cliente.
- Pasos 2–4: bajo el nombre, una línea de confianza (13 px, `--ink-muted`), según `10b` `header.trustLine`; a la derecha
  "Paso n de 3" (13 px, `--ink-muted`; ver 9.K1).
- El logo **no** es interactivo (sin foco, sin enlace): no hay a dónde volver que no sea la misma pantalla.

### 3.3 Composición de los 4 pasos

Wireframes a 360 px. `▇` = relleno de marca; `░` = pista neutra. Copy tomado de `10b` §4 (claves entre corchetes).

**Paso 1 — Servicio** (el recibo se oculta en móvil: sin nada que mostrar sería UI muerta)
```
▇▇▇▇▇▇▇▇░░░░░░░░░░░░░░░░░░░░░░░░   <- barra 4px, 1/3, role=progressbar "Paso 1 de 3"
┌──────────────────────────────────┐
│ ┌────┐ Centro Integral de        │  <- placa 48px + nombre 2 líneas máx.
│ │LOGO│ Atención y Bienestar Los… │     (sin trust line: la dice el H1)     Paso 1 de 3
│ └────┘                           │
├──────────────────────────────────┤  <- 1px --border, fondo página --muted debajo
│ Reserva en {tenant.name} con     │  <- H1 24/28 700  [step1.h1]
│ solo 2 datos: tu nombre y tu     │
│ teléfono                         │
│ Elige tu servicio y tu horario   │  <- 14 --ink-muted [step1.subtitle]
│ de hoy. Te confirmamos en cuanto │
│ lo revisemos.                    │
│                                  │
│ ¿Qué quieres reservar?           │  <- H2 18/24 600 [step1.listLabel]
│ Se paga en el negocio, no aquí.  │  <- 13 --ink-muted, UNA vez [step1.payNote]
│ ┌──────────────────────────────┐ │
│ │ Sesión completa con revisión │ │  <- fila = <button> completo, min 64px
│ │ de seguimiento (modalidad… 35,00 €│     nombre 16/600 (2 líneas), precio mono 15 dcha.
│ │ 60 min                       │ │     duración mono 13 --ink-muted; borde --border-strong
│ └──────────────────────────────┘ │     r=8; gap 8px; SIN texto "Elegir" (la fila entera es el control)
│ ┌──────────────────────────────┐ │
│ │ Sesión express       15,00 € │ │
│ │ 20 min                       │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```
Precio 0 → solo `30 min` (S4 de `10b`). Sin servicios → `EmptyState`; fallo de carga → `LoadError` con "Reintentar" (ambos en la sección 7).

**Paso 2 — Horario** (recibo con 1 línea)
```
▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇░░░░░░░░░░░░░░░░   <- 2/3
┌ ┌────┐ Centro Integral Los Alpes… ┐  Paso 2 de 3
│ │LOGO│ Sin registro. Sin contra-  │
│ └────┘ seña. Solo tu nombre y…    │
└──────────────────────────────────┘
┌▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇┐  <- recibo: borde sup. 4px marca, r=10
│ TU SOLICITUD                     │  <- mono 13 uppercase --ink-muted [ticket.title]
├ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┤  <- perforación: línea discontinua + 2 muescas
│ Servicio  Sesión completa con    │  <- etiqueta mono 13 / valor 600 (2 líneas máx., title=)
│ Cambiar   revisión de…   35,00 € │  <- "Cambiar" 44px de alto, vuelve al paso 1
└──────────────────────────────────┘
 Elige tu horario de hoy            <- H2 [step2.h2]
 Comprobaremos que siga libre en el
 momento de enviar tu solicitud.
 Hoy, viernes 18 de septiembre      <- 14/600 [step2.dayLabel]
 ¿Con quién o dónde?                <- 13 --ink-muted [step2.resourceLabel]
 [Marta R.] [Sala 2] [Andrés]       <- chips 44px, scroll-x con snap
 [10:00][10:30][11:00✓][11:30]      <- 4 columnas, mono 15, h min 44, gap 8
 [12:00][12:30][13:00][13:30]
 [14:00][14:30][15:00][15:30]
 [16:00][16:30][17:00]
 ─────────────────────────────────
 ⓘ Estos horarios son los del horario del negocio. Al enviar tu solicitud
   comprobamos que siga libre; si alguien se adelanta, podrás elegir otro
   al momento.                      <- [step2.honestyNote], 13 --ink-muted
```
**Paso 3 — Contacto** (recibo con 2 líneas; sustituye al cuadro gris "resumen" de hoy)
```
 recibo: Servicio [Cambiar→paso 1] · Horario "Marta R. · hoy 11:00" [Cambiar→paso 2]
 Casi listo — solo dos datos        <- H2
 Tu nombre        [ input 48px, borde --border-strong, r=6 ]
 Tu teléfono      [ input 48px ]   Te contactaremos a este número si…
 Tu email (opcional) [ input 48px ] Te avisamos por aquí en cuanto…   <- subordinado: mismo estilo, etiqueta con "(opcional)"
 No necesitas crear ninguna cuenta. Tu teléfono es cómo {tenant.name} te identifica.
 Tu número solo lo verá {tenant.name} para gestionar tu reserva.
 ┌ Al enviarla, tu horario queda solicitado. {tenant.name} la confirmará
 │ después de revisarla.            <- [step3.expectation] 14/1.4 --ink (18:1) **ENCIMA** del CTA
 ├──────────────────────────────────┐
 │  Enviar solicitud de reserva     │  <- CTA 52px full-width, bg marca, texto on-primary
 └──────────────────────────────────┘
```
**Paso 4 — Envío** (recibo completo; barra de progreso **neutra sin relleno**: no sugiere "completado", `10b` E3)
```
 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   <- pista neutra, sin relleno, sin "Paso n"
 recibo: Servicio · Horario "hoy 11:00" · Contacto "+34 600 123 456"
 ¡Solicitud enviada!                <- H2 20/26 700, alineado a la izquierda
 ● Pendiente de confirmación        <- badge ámbar existente (status-pending + ring), sin cambios
 {tenant.name} ha recibido tu solicitud para … hoy a las 11:00.
 Un responsable del negocio la revisará y se pondrá en contacto contigo al
 +34 600 123 456 en cuanto quede confirmada.      [+ step4.emailLine si hay email]
 No hace falta que hagas nada más por ahora.
```
**Escritorio (≥1024 px)**: contenedor de 960 px, dos columnas (`minmax(0,1fr) 320px`, gap 24 px); el recibo es
`position: sticky; top: 16px` a la derecha y muestra las 3 líneas desde el paso 1 (con `—` como marcador de línea
por rellenar); el H1 pasa a 32/36 y ocupa el ancho completo sobre las columnas. Rejilla de horas de 5 columnas.

**Recibo — especificación:** `<aside aria-label="Tu solicitud">` con `<ol>`; línea rellenada = valor 600 `--ink`;
línea pendiente = `—` `--ink-muted` (solo en escritorio; en móvil se ocultan las pendientes para no gastar altura).
No es una región `aria-live` (no anuncia cada cambio; el foco ya se mueve al H2 del paso). Las muescas de la
perforación se implementan con `mask: radial-gradient(...)` (no con círculos del color de fondo, para que no se
rompan si cambia el fondo). Los "Cambiar" tienen `aria-label` específico y 44 px de alto (el enlace se coloca bajo la
etiqueta mono de la línea para no añadir filas).

### 3.4 Microcopy nuevo (requiere firma de Marketing; claves propuestas)
`ticket.title` = "Tu solicitud" · `ticket.service` = "Servicio" · `ticket.time` = "Horario" · `ticket.contact` = "Contacto" ·
`ticket.change` = "Cambiar" (ya existe). Nada más: el resto es copy de `10b` sin tocar.

### 3.5 Comportamiento con colores extremos

| Primario | Qué se ve | Veredicto |
|---|---|---|
| Muy claro `#FFF3A8` → `#a89100` | Barra de 4 px y borde del recibo mostaza; CTA mostaza con texto negro 6,72:1 (verificado en la maqueta) | AA. Deriva de pastel a mostaza, pero en áreas pequeñas |
| Muy oscuro `#0A0F2C` | Barra y recibo navy; CTA navy con texto blanco 18,79:1; foco `--ink` visible gracias al offset | AA. **El mejor caso**: sobrio |
| Saturado `#FF0080` | Barra/borde magenta; CTA magenta con texto **negro** 5,56:1 | AA. El botón con texto negro sorprende pero es correcto |
| Casi blanco `#F2F2F7` → `#8d8db9` | Barra y CTA lavanda con texto negro 6,64:1 | AA. Deriva a lavanda, contenida por la baja cuota de marca |
| Cian `#00D5FF` → `#0099b8` | teal con texto negro 6,25:1 | AA |

Sin logo: la barra muestra solo el nombre. Logo oscuro con fondo transparente: legible sobre la placa blanca.
Logo horizontal muy ancho: `object-contain` en 48×48 lo reduce (sección 8, punto 5). Nombre XL (68 caracteres): 2 líneas
con elipsis + `title`; el H1 sigue en 5 líneas (ver 9.K7).

### 3.6 Coste de implementación
≈ 11 archivos de `apps/web`: `portal-header.tsx` (barra + logo + progreso), **1 componente nuevo** `ticket-summary.tsx`,
`page.tsx` (grid 2 col + fondo `--muted`), `layout.tsx` (quitar `pb-16` duplicado, `color-scheme`), steps 1–4,
`service-card.tsx`, `time-slot-grid.tsx` (4 columnas, `min-h-11`), `resource-chip.tsx`, `primary-button.tsx` y
`error-banner.tsx` (foco R4, título en `--ink`), `globals.css` (`--border-strong`), `app/layout.tsx` (`lang`). 0 dependencias,
0 fuentes, 0 endpoints, 0 migraciones.

---

## 4. Dirección 2 — "Cartel" (marca protagonista)

**Idea distintiva:** el color del tenant pinta el horizonte. Una banda de marca a sangre con el nombre como titular
y una hoja blanca de esquinas redondeadas que la solapa 26 px (patrón "bottom sheet"), con sombra teñida de marca.
En el paso 1 la banda es plena; en los pasos 2–4 se comprime a 64 px para devolver altura al contenido.

### 4.1 Sistema de tokens

| Dimensión | Especificación |
|---|---|
| **Color** | Banda `--brand-primary` con texto `--brand-on-primary` al 100 % (R2); hoja `--surface`; tarjetas de servicio `--brand-tint` (8 %); selección = relleno de marca; sombra de la hoja `0 -12px 32px color-mix(in oklab, var(--brand-primary) 22%, transparent)` (decorativa). Cuota de marca ≈ 25–30 % del primer viewport |
| **Tipografía** | **Bricolage Grotesque** (display: nombre del tenant, H1/H2, nombre de servicio; 600–700, `-0.02em`) + Geist (cuerpo y datos, `tabular-nums`). Requiere `next/font/google` con `Bricolage_Grotesque` (verificado disponible en Next 16.3.5, ejes `opsz`/`wdth`/`wght`) → **decisión a declarar** (sin npm). Peso a medir en `next build`; no se estima aquí. Bricolage no garantiza cifras tabulares → las horas van en Geist |
| **Radios** | Hoja 26 px (`--radius-4xl`); tarjetas 18 px (`--radius-2xl`); chips/slots píldora (`rounded-full`); inputs y CTA 14 px (`--radius-xl`) |
| **Sombras** | Sombra de hoja y CTA teñidas de marca (30 %); las demás sin sombra |
| **Densidad** | Aireada: tarjetas ≥88 px, chips 48 px, inputs 56 px, CTA 56 px; rejilla de horas de 3 columnas → 272 px para 15 huecos (vs 200 px en D1) |
| **Movimiento** | Progreso por 3 "pips" (relleno instantáneo); sin animación de banda (evita salto de layout al comprimirla) |

### 4.2 Logo y cabecera
Placa blanca 56 px (40 px comprimida), radio 16 px, sobre la banda: ratio de la placa contra la banda 3,10–3,77:1 con
los primarios ajustados/saturados probados (≥3:1) y 5,17–21:1 con los oscuros. Nombre en la banda como titular
(`line-clamp-2`). Sin logo: solo el nombre (sin monograma). "Paso n de 3" visible en la banda (14 px, peso 600, 100 %
de opacidad) + 3 pips.

### 4.3 Composición
```
┌──────────────────────────────────┐  <- banda: bg --brand-primary, texto --brand-on-primary
│ ┌─────┐ Centro Integral de       │  <- placa 56 + nombre Bricolage 22/700
│ │LOGO │ Atención y Bienestar…    │
│ └─────┘                          │
│ Paso 1 de 3  ▬▬ ▭▭ ▭▭            │  <- texto + 3 pips (relleno=currentColor)
├──────────────────────────────────┤
│╭────────────────────────────────╮│  <- hoja --surface, solapa 26px, sombra teñida
│ Reserva en {tenant.name} con     │  <- H1 Bricolage 26/1.1
│ solo 2 datos: …                  │
│ ¿Qué quieres reservar?           │
│ ┌────────────────────────────┐   │
│ │ Sesión completa con revi…  (→)│  <- tarjeta tinte 8 %, sin borde; círculo 40px marca con flecha
│ │ 60 min · 35,00 €           │   │     (el círculo es el identificador ≥3:1 del control)
│ └────────────────────────────┘   │
```
Pasos 2–4: banda comprimida (logo 40 + nombre 1 línea + "Paso n de 3" + trust line); hoja con `← Cambiar servicio`
arriba; horas en píldoras de 48 px en 3 columnas; el CTA con sombra teñida. Paso 4: banda comprimida sin
"Paso n" ni pips (no celebra; el badge ámbar existente mantiene el tono "pendiente").
Escritorio: banda a sangre (padding 40/72), hoja centrada de 640 px con esquinas completas.

### 4.4 Comportamiento con colores extremos (medido en la maqueta)

| Primario | Banda (≈ 190 px en el paso 1) | Veredicto |
|---|---|---|
| Muy claro `#FFF3A8` | **mostaza `#a89100`**, texto negro 6,72:1. El tenant eligió un pastel y ve un ocre | AA ✓; **fidelidad ✗** |
| Casi blanco `#F2F2F7` | **lavanda `#8d8db9`** a sangre. Un tenant con marca "blanco roto" recibe una banda morada que nunca eligió | AA ✓; **fidelidad ✗✗** (el peor caso de toda la propuesta) |
| Muy oscuro `#0A0F2C` | navy, texto blanco 18,79:1 | AA ✓; **el mejor caso** |
| Magenta `#FF0080` | banda magenta con texto **negro** 5,56:1: muy intensa sobre 190 px a sangre | AA ✓; fuerte |
| Cian `#00D5FF` → `#0099b8` | teal, texto negro 6,25:1 | AA ✓ |
| Azul `#2F5BFF` | texto secundario al 78 % daría **3,76:1** → prohibido por R2 | AA solo si se respeta R2 |

**Guardarraíl G-B1 (obligatorio si se elige D2):** `layout.tsx` ya dispone de `accessible.adjusted`. Si es `true`
y el primario original tiene luminosidad >0,6 (pastel/blanco roto), inyectar `data-band="neutral"` y pintar la
banda en `--ink` con texto blanco, dejando la marca solo en el CTA y la selección. Es una rama de ~6 líneas en un
Server Component; sin dependencias. Con el guardarraíl, D2 degrada a "D1 con banda oscura" para esos tenants.

### 4.5 Coste y contras
Fuente nueva (decisión a declarar; y ver 9.K2), banda + hoja + compresión por paso + guardarraíl, `secondaryColor`
opcional como segundo acento (vía una segunda llamada a `getAccessibleBrandColors`; ver 9.K3). Contras: pliegue
(primera tarjeta a 443 px con nombre largo, sin margen frente a los 540 px útiles), depende de logos de calidad
(placa 56 px con un logo de baja resolución se ve peor que en 48 px) y de la suerte cromática.

---

## 5. Dirección 3 — "Sereno" (una decisión por pantalla)

**Idea distintiva:** editorial y calmada. Titulares en serif (Fraunces), lista de servicios sin tarjetas (filas con
línea fina), horas como "tarjetas de hora" con su hora de fin ("11:00 · hasta 11:45", calculada en cliente con
`durationMin`, sin endpoint) agrupadas en Mañana/Tarde, y un CTA sujeto al borde inferior en el paso 3.

### 5.1 Sistema de tokens

| Dimensión | Especificación |
|---|---|
| **Color** | Neutro casi total. Marca solo en: línea de progreso de 2 px, relleno de selección, CTA. Cuota ≈ 2–3 % |
| **Tipografía** | **Fraunces** (variable: `opsz` automático, `wght` 400–600; H1 30/34 500, H2 26/30 500) + Geist (cuerpo, 16–17 px, datos `tabular-nums`). Requiere `next/font/google` `Fraunces` (verificado disponible, ejes `SOFT`/`WONK`/`opsz`/`wght`) → **decisión a declarar** |
| **Radios** | 10 px en tarjetas de hora, inputs y CTA (`--radius-lg`); filas de servicio sin radio (línea `--border`) |
| **Sombras** | Ninguna |
| **Densidad** | Aireada en lista, media en formulario: filas 76 px; slots 60 px en 2 columnas → **550 px + 2 rótulos** para 15 huecos (2,75× la rejilla de D1) |
| **Movimiento** | Línea de progreso 200 ms; sin más |

### 5.2 Logo y cabecera
Fila fina: placa 32 px + nombre 14/600 (2 líneas máx.) y línea de confianza 13 px (pasos 2–4). Debajo, fila de
navegación de 44 px: "← Atrás" (pasos 2–3) a la izquierda y "Paso n de 3" a la derecha; barra de 2 px. Es la
dirección con menos presencia del tenant: en los pasos 2–4 la identidad es una placa de 32 px.

### 5.3 Composición
```
 ┌────┐ Centro Integral Los Alpes S.L.
 │LOGO│ — Atención y Bienestar
 └────┘ Sin registro. Sin contraseña. …
 ← Atrás                     Paso 2 de 3
 ━━━━━━━━━━━━━━━━━━━━━━━━░░░░░░░░░░░░   <- 2px, marca
 Elige tu horario de hoy            <- Fraunces 26/30
 Hoy, viernes 18 de septiembre
 MAÑANA
 ┌───────────┐ ┌───────────┐
 │   10:00   │ │   10:30   │      <- 60px alto, hora 18/600 + "hasta 11:00" 13
 │ hasta 11:00│ │ hasta 11:30│
 └───────────┘ └───────────┘
 TARDE  …
 ── paso 3: el CTA queda pegado al borde inferior (position: sticky, NO fixed,
    para no pelear con el teclado virtual de iOS) con la frase de expectativa encima ──
```
Paso 1: filas de servicio a ancho completo con `›` (28 px, `--ink-muted` 5,81:1) como affordance; sin tarjetas.
Paso 4: H2 Fraunces 32 alineado a la izquierda + badge ámbar; sin recibo.
Escritorio: columna centrada de 560 px, H1 40 px; mucho aire.

### 5.4 Microcopy nuevo (firma de Marketing)
"← Atrás" · "Mañana" / "Tarde" · "hasta {HH:mm}". (Y "Paso n de 3", ya propuesto por Marketing.)

### 5.5 Comportamiento con colores extremos
La más robusta: al no haber banda ni tintes, ningún primario cambia el carácter de la pantalla; el único efecto
cromático es el relleno de la hora seleccionada, el CTA y una línea de 2 px. Pastel → CTA mostaza (texto negro
6,72:1); casi blanco → CTA lavanda; oscuro → CTA navy 18,79:1; saturado → CTA con texto negro. Todo AA.

### 5.6 Coste y contras
Fuente nueva (decisión a declarar), reagrupación Mañana/Tarde, cálculo de hora de fin, CTA sticky. Contras: la
rejilla de horas ocupa 2,75× más altura que D1 (más scroll en el paso más denso); primera tarjeta a 443 px con
nombre XL; es la evolución más cercana al portal actual en estructura, con lo que **pasa el "quiero cambiarlo
visualmente" menos que las otras**.

---

## 6. Recomendación y tabla comparativa

Puntuación /10, ponderada. Los pesos son criterio mío; el método es transparente para que el founder los cambie.

| Criterio (peso) | Actual | D1 Recibo | D2 Cartel | D3 Sereno |
|---|---|---|---|---|
| Robustez marca blanca / AA con cualquier color (25 %) | 4 (fallos A1–A3) | **9** | 5 (fidelidad; requiere G-B1) | **9** |
| Presencia de marca del tenant (20 %) | 3 | 6 | **9** | 4 |
| Distintividad / anti-genérico (15 %) | 4 | **8** | **8** | 6 |
| Eficiencia móvil: primera acción y densidad de horas (15 %) | 5 | **9** (298–353 px; horas 200 px) | 6 (386–443; 272 px) | 5 (340–443; 550 px) |
| Coste y riesgo de implementación (15 %) | — | **8** (0 fuentes, 1 componente) | 5 (fuente + guardarraíl + banda) | 6 (fuente + sticky + agrupación) |
| Mejora funcional: resumen con día, "Cambiar" por línea, uso del escritorio (10 %) | 2 | **9** | 5 | 6 |
| **Total ponderado** | ≈3,7 (sin coste) | **8,1** | 6,4 | 6,2 |

Argumento (en orden de peso):
1. **Es la única cuyo resultado no depende de la suerte cromática del tenant.** La marca blanca significa que cada
   tenant llega con el color que tiene; D1 usa la marca en áreas pequeñas de relleno donde cualquier primario es
   AA y ninguna deriva (pastel→mostaza, blanco→lavanda) llega a molestar. D2 amplifica esa deriva a un 25 % de la pantalla.
2. **El cambio visual es estructural, no cosmético**: el recibo persistente, la tipografía de datos en mono y el
   layout de 2 columnas hacen que el portal deje de parecer una plantilla, sin depender de logos buenos ni de fuentes nuevas.
3. **Resuelve carencias funcionales que hoy ningún estilo tapa**: día en el resumen, "Cambiar" por línea (vuelve al
   servicio o al horario, como pide `10b` H3), escritorio útil, precio 0.
4. **Cero fuentes nuevas ni decisiones de gate**; encaja con el criterio de Marketing de que la dirección
   segura por defecto sea la que menos depende de datos del tenant (`10b` §3).
5. **Precio honesto:** el recibo persistente cuesta ~100 px en los pasos 2–3 (medido) y añade una pieza de copy
   nueva ("Tu solicitud", etc.). Mitigación: en móvil solo se muestran las líneas rellenas; fallback "D1-lite" =
   la misma dirección con la franja de resumen de una línea de hoy (sin recibo).

**Qué cambiaría la recomendación:** si el founder pesa la presencia de marca claramente por encima de la robustez, gana D2 **con el guardarraíl G-B1** y aceptando que un tenant de marca pálida vea su color oscurecido a
3:1. Si los datos de `10b` §5 (instrumentación) muestran caída fuerte en el paso 2 por densidad de horas, D1 ya es
la de rejilla más compacta; D3 empeoraría ese síntoma.

---

## 7. Inventario de componentes y estados (Dirección 1)

Convención de estados: **V** vacío · **C** carga · **E** error · **F** foco · **D** deshabilitado · **X** éxito.
Todos los objetivos táctiles ≥ 44×44 px con ≥ 8 px entre adyacentes. Foco = R4 en todos.

| Componente | Estados y especificación |
|---|---|
| `TopBar` (logo + nombre + trust + "Paso n de 3") | default; sin logo (solo nombre); logo con error de carga (placa oculta); nombre largo (2 líneas + `title`). No interactivo → sin F |
| `ProgressBar` (4 px, a sangre) | 1/3 · 2/3 · 3/3 · **paso 4 = pista neutra sin relleno**; `role="progressbar"` `aria-valuemax=3` `aria-label="Paso n de 3"`; se oculta en estado vacío y error de página. Transición de ancho 200 ms; `motion-reduce:transition-none` |
| `TicketSummary` (recibo) | 1–3 líneas rellenas; en escritorio con marcadores `—`; C: no aplica (datos de estado local); E: no aplica; línea con valor largo → `line-clamp-2` + `title`. `Cambiar` F: outline 2 px ink |
| `ServiceRow` | default (`border --border-strong`); hover (desktop) `bg --brand-tint`; **F** outline; active `bg --muted`; **C** 3 filas esqueleto de 64 px (`bg --muted`, `animate-pulse motion-reduce:animate-none`); **V** ver `EmptyState`; **E** ver `LoadError`; precio 0 → solo duración |
| `ResourceChip` | default / hover tinte / **F** / selected (relleno marca + `aria-pressed`); oculto si ≤1 recurso; scroll-x con snap y `scroll-margin` 16 px |
| `TimeSlot` (4 col) | default (`--border-strong`, mono 15) / hover tinte / **F** outline offset 1 px / selected (relleno + check 12 px + `aria-pressed`, `aria-label "{hora}, {recurso}"` si >1 recurso); **C** 12 esqueletos del mismo tamaño; no-renderizado si fuera de horario |
| `TextField` (nombre, teléfono, email) | default; hover `border --ink-muted`; **F** outline 2 px ink + `border-color` marca; **E** `border --destructive` + mensaje 13 px `--destructive` (4,65:1 sobre superficie ✓) + `aria-invalid` + `aria-describedby`; **V** placeholder ≠ label (labels siempre visibles); email opcional no valida hasta que se rellena |
| `HoneypotField` | **Se conserva tal cual** (`clip-path`, `tabIndex=-1`, `aria-hidden`, `name` no autorrellenable). El `<form>` debe ser `position: relative` para que el `absolute` no se ancle a `.a-body`/recibo sticky |
| `PrimaryButton` (CTA) | default; hover `brightness(0.94)` (desktop); **F** outline ink offset 2; **D** `bg --muted` `text --ink-disabled` (neutro, no marca; exento de contraste por WCAG); **C** "Enviando…" + spinner `--brand-on-primary`, `aria-busy`, `pointer-events:none`; **E** vuelve a default (el error vive en el banner); **X** no aplica (navega al paso 4) |
| `SecondaryButton` / `TertiaryButton` | jerarquía de recuperación de `08d` §10.1 sin cambios; solo foco R4 |
| `ErrorBanner` | 7 variantes de copy sin cambios; **título en `--ink`** (1.3), barra izquierda 4 px `--destructive`/`--ink-muted`, `role="alert"`, foco al montar, siempre inline |
| `LoadError` (nuevo, `10b` S1) | Fallo de red/5xx al cargar servicios: banner con `step1.loadError.*` y botón primario "Reintentar" (relanza la carga; estado **C** en el botón). Nunca reutiliza el estado vacío |
| `EmptyState` (3 causas, `10b` H2/S5) | Tres variantes visuales idénticas (texto centrado 16 px `--ink` + 14 px `--ink-muted`, sin icono, sin barra de progreso): `closed`, `pastLast`, `noFit`, con su copy propio y su acción cuando exista. Mismo tratamiento calmado que hoy |
| `StatusBadge` "Pendiente de confirmación" | Sin cambios (`status-pending` + `--status-pending-ring` + punto). No interactivo |
| `BackLink` "Cambiar servicio" (paso 2) | Vive en el recibo (línea Servicio); `min-h-11`; F outline |

### 7.1 Mobile-first (reglas)
Diseño primario 360 px (mínimo soportado 320 px sin scroll horizontal). Gutters 16 px; sin rejilla de 12 columnas hasta
≥1024 px. Cambios por breakpoint: ≥640 px gutters 24 px y rejilla de horas 5 columnas; ≥1024 px contenedor 960 px,
2 columnas, recibo sticky. `env(safe-area-inset-*)` en el CTA si se pega abajo (solo D3). Teléfono `type=tel
inputmode=tel autocomplete=tel`; email `type=email inputmode=email`; nombre `autocomplete=name` (sin cambios).
Zoom/reflow 400 %: una columna en móvil, sin anchos fijos (`min-h-*`, no `h-*`).

### 7.2 Movimiento y `prefers-reduced-motion`
Tokens: `--duration-fast: 120ms`, `--duration-base: 200ms`, `--ease-out: cubic-bezier(0.2, 0, 0, 1)`.
Solo hay tres movimientos: ancho del progreso (base), fade del recibo (fast) y `animate-pulse` de los esqueletos.
Bajo `prefers-reduced-motion: reduce`: progreso instantáneo, sin fade, sin pulso (bloque estático), y el spinner del
CTA se sustituye por el texto "Enviando…" (que ya lleva el significado). El cambio de paso no hace scroll animado:
`scrollTo(0,0)` inmediato y foco programático al H2.

### 7.3 Modo oscuro — **no aplica en este hito**
Verificado: ningún código de `app/`, `components/`, `lib/` ni `hooks/` de `apps/web` activa la clase `.dark` (el
`@custom-variant dark` es por clase, no por `prefers-color-scheme`) y `<html>` no la lleva. Los tokens `.dark` de
`globals.css` existen pero son inalcanzables. Además `getAccessibleBrandColors()` se llama solo contra la superficie
CLARA (`layout.tsx:50`): un primario oscuro (`#0A0F2C`) sería 1,1:1 contra una superficie oscura, es decir, **activar
dark mode sin una segunda llamada `getAccessibleBrandColors(color, DARK_SURFACE_HEX)` rompería AA**. Decisión: R6
(`color-scheme: light`). Cuando se quiera dark, el diseño de D1 lo soporta (todo son tokens), pero exige esa
segunda llamada y `--brand-primary-dark`, es decir un cambio pequeño de `layout.tsx` que hoy no se pide.

---

## 8. Preguntas abiertas y riesgos para Developers

1. **Copy en diccionario, no en componentes** (`10b` T3 y §8.14): el rediseño toca casi todos los textos. Diseño exige
   que ninguna cadena nueva se incruste en JSX; un solo módulo con las claves de `10b` §4 + las 4 del recibo.
2. **`PortalHeader` no lleva `"use client"` pero se renderiza desde `page.tsx` (cliente)**, así que hoy `onError` del logo y el
   "Paso n de 3" (estado del cliente) funcionan. Si Developers quisiera llevar la barra superior al `layout.tsx` (servidor)
   para evitar re-render, tendría que aislar `<TenantLogo>` y la barra de progreso como islas cliente.
3. **Herencia de `ring` del `Button` de shadcn.** `components/ui/button.tsx` es compartido con el dashboard (`06`). El
   arreglo R4 debe hacerse en `PrimaryButton`/`ErrorBanner` (clases locales que anulen `ring-*` y añadan `outline-*`),
   **sin editar `button.tsx`** salvo que se decida arreglarlo también para el dashboard (recomendado; es un cambio de una línea, mismo PR).
4. **El foco mueve el scroll:** al cambiar de paso el foco va al H2 (`.focus()`); con el recibo sticky en escritorio, el
   H2 puede quedar tapado por una cabecera fija. D1 no tiene cabecera fija; D2/D3 sí (banda/nav) → usar `scroll-margin-top`.
5. **Logos reales:** probar (a) PNG transparente oscuro (OK sobre placa blanca), (b) logo horizontal 4:1 (queda diminuto
   en 48×48; considerar `max-width: 96px` de placa con altura fija 48 px — decisión pendiente y afecta al ancho de la fila del nombre), (c) logo blanco sobre transparente (**invisible sobre la placa blanca**: riesgo real, sin solución
   sin un dato nuevo `logoBackground`; requeriría gate 4.1/4.4 → no propuesto), (d) URL rota.
6. **Zona horaria:** `business-hours.ts:62,74,89-94` usa la hora del dispositivo, no `tenant.timezone`. El recibo
   pondrá "hoy 11:00" con más protagonismo que hoy; un cliente con el móvil en otra zona vería un día/hora erróneos con
   más claridad. Hallazgo compartido con `10b` H8 (producto/CTO, no de estilo). No bloquea este blueprint.
7. **`secondaryColor`** (ver 9.K3): no lo usa D1.
8. **Impresión/PDF del recibo:** no es requisito; no se ha diseñado un `@media print`.
9. **Medidas en dispositivo real:** todas las cifras de píxeles son de Chromium de escritorio en un viewport de 360 px.
   Antes de dar por cerrado el criterio del primer viewport (`10b` §8.5), verificar en iOS Safari y Android Chrome
   (barras del navegador, fuentes reales de sistema y `next/font` ya self-hosted).
10. **Rendimiento:** D1 no añade peso de fuentes. D2/D3 añaden una familia variable (Bricolage/Fraunces) cuyo peso hay que
    medir con `next build` y `display: swap`; riesgo de FOUT con el H1 grande.

### 8.1 Restricciones verificadas
| Restricción | D1 | D2 | D3 |
|---|---|---|---|
| Cero dependencias npm | ✓ | ✓ (`next/font` ya disponible) | ✓ (`next/font` ya disponible) |
| Fuentes nuevas vía `next/font` | ninguna | Bricolage Grotesque (**declarar**) | Fraunces (**declarar**) |
| Cero endpoints / migraciones | ✓ | ✓ | ✓ |
| Flujo de 4 pasos y todos los campos (nombre, teléfono, email opcional, honeypot) | ✓ | ✓ | ✓ |
| Promesa "solo 2 datos" | email subordinado y opcional | ídem | ídem |
| Terminología agnóstica / cero "Core Reservas" visible | ✓ | ✓ | ✓ |
| Cero colores de tenant hardcodeados | ✓ (`--brand-*`) | ✓ | ✓ |
| Gates CLAUDE.md 4.1–4.4 | ninguno | ninguno (guardarraíl G-B1 no toca auth ni schema) | ninguno |

---

## 9. Reconciliación con `10b_portal_redesign_marketing.md` (leído íntegro al cerrar este documento)

### 9.1 Coincidencias
- **El mismo diagnóstico de fondo:** marca casi invisible (`10b` T1 ≈ mi eje "Marca blanca 3/10"), duplicación en la primera
  pantalla (T6), frase de expectativa a 12 px (C2), estado seleccionado y foco (§8.9), resiliencia ante logos pobres (§8.10).
- **Recomendaciones compatibles:** la "A Directo" de Marketing (acción primero, tenant discreto, funciona sin logo,
  la que menos depende del tenant) es la **contraparte de mensaje** de mi D1: D1 es la forma visual de A. Marketing y Diseño
  convergen en "la opción segura por defecto" con argumentos independientes (ellos por datos que el tenant no aporta,
  yo por la suerte cromática).
- **Préstamos de C que Marketing pide, incorporados:** contador visible "Paso n de 3" (D1: barra de 4 px + texto en la barra
  superior) y "qué pasa después" junto al CTA (D1: la frase de expectativa, 14 px `--ink`, **encima** del botón).
- **Criterios no negociables de `10b` §8 satisfechos por D1:** §8.1 léxico (no se toca copy de botones), §8.2 solo 2 datos,
  §8.3 pendiente ámbar y progreso sin relleno en el paso 4, §8.4 expectativa legible junto al CTA, §8.6 atrás sin perder
  datos (recibo con "Cambiar" por línea), §8.7 toda hora con "hoy", §8.8 estados vacío/error con causa real (7),
  §8.9 tokens (un solo token nuevo, `--border-strong`), §8.10 resiliencia, §8.11 sin urgencia ni prueba social inventada,
  §8.12 44 px, §8.14 diccionario de copy, §8.15 cero endpoints/migraciones.
- **§8.5 (primera tarjeta en el primer viewport):** D1 pasa con holgura (353 px con nombre XL); D2 y D3 pasan sin margen
  (443 px); el actual, con el nombre XL, cae a 526 px, sin margen. **Verificar con captura real** (sección 8, punto 9).
- **Marketing añade hallazgos que Diseño no había visto** y que se aceptan íntegros (S1 error de red disfrazado de "sin
  servicios", H1 falta "hoy", H2 tres vacíos distintos, H3 sin "atrás"): D1 les da hueco visual (`LoadError`, `EmptyState` ×3, `BackLink`).
  Diseño añade lo que Marketing no cubre: los cinco fallos de accesibilidad A1–A5 (sección 1.2) y la corrección
  del propio `08d` (1.3).

### 9.2 Conflictos y decisiones (K = "conflicto")

| # | Conflicto | Postura de Diseño | Quién decide |
|---|---|---|---|
| **K1** | **Nº de pasos.** `08d` §4 contaba 4 ("Paso n de 4", barra al 100 % en el 4). `10b` propone "Paso n de 3", sin contador en el paso 4 (E3) | **Diseño cede:** 3 pasos numerados, el 4 sin contador y con la pista neutra. Cambia `aria-label` a "Paso n de 3" y modifica `08d` §4 | Resuelto (cede Diseño) |
| **K2** | **Fuentes.** `10b` §8.13 trata cualquier fuente nueva como dependencia con gate 4.2. El encargo del founder dice que las fuentes por `next/font` ya disponible son una decisión a declarar, no un gate | D1 **no usa fuentes nuevas**, así que no hay conflicto si se elige D1. Si el founder elige D2/D3, debe arbitrar entre ambas lecturas | **Founder** |
| **K3** | **`secondaryColor`.** `10b` T2/§3 propone usarlo (con contraste corregido). D1 no lo usa | El mecanismo existe (una 2ª llamada a `getAccessibleBrandColors(secondary)`), así que es viable. Diseño lo omite por la regla de "un solo acento por pantalla" y porque no hay garantía de que el tenant lo haya configurado con criterio (es un `String` obligatorio sin valor por defecto en `prisma/schema.prisma:18`, y no se ve en el portal hoy, así que nadie sabe qué contiene). Solo lo usaría D2 | Founder (con Marketing) |
| **K4** | **Logo y nombre.** Marketing: "logo ≤56 px + nombre en **una** línea". D1: placa 48 px + nombre hasta **2** líneas | Con un nombre de 54–68 caracteres, una línea a 360 px trunca la identidad ("Centro Integral Los Alpes S.L. — Aten…"). Diseño mantiene 2 líneas con `title` | Marketing acepta / founder |
| **K5** | **Recibo persistente.** El "resumen que crece" es la prueba de confianza de la dirección C de Marketing y **no** figura entre los dos préstamos que recomiendan. D1 lo adopta como pieza distintiva | Coste medido: +~100 px en los pasos 2–3. Ganancia: día en el resumen, "Cambiar" por línea (H3), escritorio útil. Fallback "D1-lite" (franja de resumen de una línea) si Marketing lo rechaza | Marketing + founder |
| **K6** | **Microcopy nuevo del recibo** (`ticket.*`, sección 3.4) y de D3 ("Atrás", "Mañana/Tarde", "hasta HH:mm") | Diseño no escribe copy: Marketing firma las cadenas o Diseño las retira | Marketing |
| **K7** | **H1 con el nombre del tenant, "intacto".** Con un nombre XL ocupa 5 líneas incluso a 24 px y es el mayor consumidor de pliegue | Diseño respeta el H1 ganador de 08c. Contingencia medida si la captura real falla el §8.5: H1 sin nombre baja la primera acción **129 px** en el actual y **82 px** en D1 (`Reserva con solo 2 datos…`). Solo con firma de Marketing | Marketing |
| **K8** | **Frase de expectativa: encima, no debajo del CTA.** `10b` §8.4 dice "junto al CTA" | D1 la coloca **encima** (14 px, `--ink`): se lee antes de pulsar, que es el momento en que evita la creencia "ya está reservado" | Marketing acepta |
| **K9** | **Línea de confianza en pasos 2–4** (`10b` `header.trustLine`). Cuesta 18–36 px de altura en cada paso | Diseño preferiría mostrarla solo en el paso 3, donde nace la duda por los datos personales. Acepta la versión de Marketing si prefiere consistencia | Marketing |
| **K10** | **Email colapsado (T-4).** `10b` lo plantea como hipótesis | D1 lo soporta como variante: enlace "Añadir email (opcional)" (44 px, `aria-expanded`), formulario visible de 2 campos. Por defecto se mantiene visible, como está | Founder tras datos |
| **K11** | **Nota "Se paga en el negocio" una sola vez** (S2/T-3): reverso de la decisión de 08c/08d de ponerla en cada tarjeta | Diseño acepta (acorta cada tarjeta ~20 px y elimina "Elegir"). Es hipótesis a testear; el riesgo (pérdida de la garantía junto al precio) es de Marketing | Marketing |

Ningún conflicto bloquea la elección de dirección. K2 y K3 son las dos decisiones que el founder puede querer arbitrar
personalmente.

---

## 10. Próximos pasos propuestos (sin escribir código hasta la aprobación)

1. El founder abre la maqueta, compara Actual / 1 / 2 / 3 con sus propios colores y elige dirección (y arbitra K2/K3 si
   no es la 1).
2. **Lote P0 independiente de la dirección** (A1–A5, título del banner, `lang="es"`), ejecutable antes de cualquier
   rediseño: son arreglos de 1–3 líneas cada uno, no requieren gate y no dependen de la estética.
3. Marketing firma o retira el microcopy de la sección 3.4 (K6) y responde K4, K5, K8, K9.
4. Tras la aprobación: `frontend-design` construye D1 por fases (tokens → cabecera y progreso → recibo → pasos), con
   Developers y verificación de contraste con los 9 colores de la tabla 2.2 como fixture.

---

## Checklist de calidad de este documento

- [x] Auditoría con evidencia archivo/línea y puntuación /10 por eje (sección 1.1); ratios calculados, no estimados.
- [x] 3 direcciones distintas en color, tipografía, radio, sombra, densidad, composición y tratamiento de logo, con wireframe
  en texto y maqueta ejecutable.
- [x] Marca blanca: todo color deriva de `Tenant.primaryColor` vía `getAccessibleBrandColors`; probado con 9 primarios
  (muy claro, casi blanco, muy oscuro, negro, 3 saturados, naranja, medio) y resultado documentado por dirección.
- [x] Una sola recomendación argumentada con tabla comparativa y qué la cambiaría (sección 6).
- [x] Inventario de componentes con estados V/C/E/F/D/X, mobile-first, modo oscuro (no aplica, justificado) y
  `prefers-reduced-motion` (sección 7).
- [x] Restricciones: cero dependencias npm, cero endpoints, flujo de 4 pasos, campos y honeypot conservados, "solo 2 datos"
  intacto; fuentes de D2/D3 marcadas como decisión a declarar (y ver K2).
- [x] Terminología agnóstica en todo el documento y la maqueta (contenido de ejemplo neutro; sin paciente/corte/doctor/mesa).
- [x] Cero cambios en `apps/`; ningún `git add`/commit; `project.json` intacto.
- [x] Reconciliado con `10b` (sección 9): coincidencias y 11 conflictos señalados con decisor.
- [x] Auto-crítica: se corrige una regla de mi propio `08d` (sección 1.3) y se declara qué parte de las medidas es de copy y no de estilo (1.4).
