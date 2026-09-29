# Hito 16a — Blueprint de diseño: dirección premium para Core Reservas

Proyecto: Core Reservas (SaaS multi-inquilino, marca blanca)
Fase: Hito 16a (Diseño) — **visión de sistema, sin código de producción** (nada en `apps/` ha sido tocado; tarea de solo lectura)
Estado: Blueprint estratégico — Marketing y Developers arrancan a partir de este documento
Autor: VP de Diseño, Task Force Core Reservas
Fuentes leídas directamente (no de memoria): `CLAUDE.md` raíz, `apps/web/CLAUDE.md`, `docs/hitos/10a_portal_redesign_design.md` (íntegro), `docs/hitos/12d_m5_portal_v2.md`, `docs/hitos/13c_m6_future_dates.md`, `apps/web/app/globals.css`, `apps/web/lib/contrast.ts`, `apps/web/app/(dashboard)/page.tsx`, `apps/web/app/(dashboard)/layout.tsx`, `apps/web/app/(dashboard)/resources/page.tsx`, `apps/web/components/dashboard/sidebar.tsx`, `prisma/schema.prisma` (modelo `Tenant`).

Mandato del founder: el sistema es técnicamente impecable pero visualmente "software utilitario plano". Se pide competir estéticamente con Stripe, Linear y ganadores de Awwwards — sin fijar tipografías concretas, sin fijar grids de layout, sin tocar código.

---

## 0. Resumen ejecutivo

**El sistema actual no tiene un problema de gusto de color ni de componentes rotos — tiene un problema de ausencia de jerarquía deliberada.** Cada pantalla auditada usa exactamente el mismo peso visual para todo: un `KpiCard` es un rectángulo con borde de 1px y un número (`app/(dashboard)/page.tsx:389-396`), y la tarjeta de "Reservas de hoy" tiene el mismo peso que la de "Ingresos proyectados", que tiene el mismo peso que "Pendientes". Nada le dice al operador dónde mirar primero. Eso, no la tipografía ni el color de marca, es la firma visual de "utilitario": todo grita al mismo volumen, así que nada grita.

Esta propuesta **no sustituye la Dirección 1 "Recibo"** (`10a`, aceptada y en producción desde `12d`/`13c`) — la **evoluciona en dos ejes que `10a` dejó deliberadamente fuera de su alcance**: (1) una composición de escritorio más ambiciosa para el Portal Público, que hoy es solo un recibo con dos columnas (`10a` §3.3, "Escritorio ≥1024px"), y (2) una capa de personalización — los "Moods" — que hoy no existe en absoluto: todo tenant, tenga el negocio que tenga, ve exactamente la misma composición, solo con su color inyectado. Todo lo que `10a` construyó y verificó — el marco de accesibilidad R1-R8, el mecanismo `getAccessibleBrandColors`, el recibo persistente, la disciplina "la marca es relleno, nunca texto" — se **hereda intacto**. Nada de esto se replantea.

Para el Dashboard propongo la filosofía "Bento Box": no es un rediseño visual superficial, es sustituir la unidad de composición. Hoy la unidad es "la tarjeta con borde" repetida sin variación de tamaño ni de peso (KPIs) o "la fila de tabla" (`resources/page.tsx:5,157`, vía `DataTable`). La unidad Bento es una rejilla de celdas de tamaño DESIGUAL donde el tamaño de la celda es la jerarquía — nadie necesita leer el número para saber qué importa más, lo ve en el área que ocupa.

Introduzco un sistema de exactamente 3 "Moods" (Contemporáneo, Editorial, Artesanal) que cambian radicalmente carácter tipográfico, radios, densidad y ritmo con una sola elección del tenant — nunca pidiéndole que diseñe nada — y que siguen derivando el 100% de su color de `getAccessibleBrandColors()`, sin un solo hex nuevo hardcodeado.

**Riesgo más honesto de todo el documento:** el enfoque editorial de imagen inmersiva para el Portal choca con un hecho real del esquema — `Tenant` no tiene ningún campo de imagen (`prisma/schema.prisma`, modelo `Tenant`: solo `logoUrl`, `primaryColor`, `secondaryColor`). No es una decisión de diseño pendiente menor, es una migración de base de datos que hoy no existe y que el founder debe aprobar explícitamente (gate 4.1 de `/CLAUDE.md`) antes de que Developers pueda construir nada de la sección 2. Este documento no la asume resuelta.

---

## 1. Visión premium: por qué el sistema se siente "utilitario plano"

### 1.1 Principios que nos acercan a Stripe/Linear/Awwwards

No son principios abstractos — son cuatro decisiones concretas que Stripe y Linear toman una y otra vez y que este sistema, hoy, no toma en ningún sitio:

| Principio | Qué significa en la práctica | Dónde el sistema actual NO lo hace |
|---|---|---|
| **Jerarquía por tamaño, no por color** | Un elemento importa más porque ocupa más espacio o tiene más peso tipográfico, no porque lleve el color de marca encima. El color de marca en Stripe aparece en 2-3 sitios por pantalla; en Linear, casi ninguno. | Los 3 `KpiCard` de `page.tsx:336-351` son literalmente el mismo componente repetido 3 veces a igual tamaño (`grid gap-3 sm:grid-cols-3`) — cero jerarquía entre "Reservas de hoy" e "Ingresos proyectados", que no son igual de urgentes para un operador |
| **El espacio en blanco es una decisión, no un descuido** | Stripe deja aire deliberado alrededor del elemento que importa; Linear casi nunca llena el 100% del ancho disponible. | `globals.css` no define NINGÚN token de espaciado propio del sistema (ni `--space-*` ni una escala nombrada) — cada componente improvisa su propio padding con clases Tailwind sueltas (`p-4`, `p-6`), así que no hay ritmo compartido entre pantallas, solo coincidencia |
| **Un solo gesto de identidad, ejecutado sin miedo** | Stripe tiene su curva de gradiente animado; Linear tiene su tipografía condensada y sus atajos de teclado como superficie de marca. Un gesto, no tres tibios. | El único gesto propio que `10a` documenta es el hairline de progreso de 4px del recibo — real, pero es la ÚNICA pieza distintiva de todo el sistema; el Dashboard no tiene ninguna |
| **Los datos se presentan, no se listan** | Una métrica en Stripe lleva contexto (tendencia, comparación, unidad) en el mismo golpe de vista. Una tabla es la salida por defecto de "no decidí cómo presentar esto". | `resources/page.tsx:5,157` usa `DataTable` (columnas fijas, filas homogéneas) para una lista de tan solo `Resource`s — es la estructura de datos más neutra posible, cero curaduría visual |

### 1.2 Evidencia crítica adicional, con archivo real

- **`app/globals.css:94-180`**: la paleta es la paleta *por defecto* de `shadcn init` con hue 260 sustituido (documentado honestamente en el propio comentario del archivo, línea 95: "Cool neutral palette... instead of shadcn Nova's achromatic default"). Es una paleta neutra correcta, no una paleta con carácter — no hay ningún token que exprese una decisión de marca propia de Core Reservas, solo la infraestructura para que la marca del *tenant* se inyecte encima.
- **`components/dashboard/sidebar.tsx`**: es una lista de enlaces de texto con un badge ámbar, sin ninguna jerarquía visual entre "Panel" y "Ajustes" — funcionalmente perfecta (el JSDoc del archivo demuestra un razonamiento de permisos muy fino), estéticamente idéntica a cualquier admin panel generado por un CLI.
- **`lib/contrast.ts:199-240`**: el mecanismo `getAccessibleBrandColors` es honestamente brillante en su disciplina matemática (ajuste de luminosidad en pasos de HSL hasta 3:1, elección de texto negro/blanco por el mejor contraste) — pero es una función que resuelve *un* color de acento y para de pensar ahí. No hay ningún mecanismo equivalente que derive radios, densidad o carácter tipográfico de nada: esas tres dimensiones están fijas para todos los tenants por igual (ver sección 4 — es exactamente el hueco que los Moods llenan).

**El veredicto no es "el sistema tiene mal gusto".** Es que cada pieza fue construida para resolver un problema funcional concreto (accesibilidad, multi-tenencia, estado de reserva) y ninguna pieza fue construida para responder "¿qué es lo primero que debe ver este operador/cliente, y cómo hago que sea imposible no verlo primero?". Eso es jerarquía, y es gratis: no requiere una fuente nueva ni una librería nueva, requiere decidir qué pesa más.

---

## 2. Portal Público — enfoque editorial / split-screen

### 2.1 Marco: evolución de `10a`, no sustitución

`10a` ya resolvió, con evidencia medida, el problema más difícil del portal: que la marca del tenant nunca depende de la suerte cromática (sección 2, reglas R1-R8) y que el recibo persistente da estructura funcional donde antes no había nada. **Todo eso se mantiene sin cambios.** Lo que `10a` dejó explícitamente ligero fue el escritorio: hoy son "el recibo fijo a la derecha" sobre un contenedor de 960px (`10a` §3.3) — funcional, pero es la composición más conservadora de las tres que se evaluaron entonces, y a propósito: `10a` optimizaba para el caso más común, un cliente reservando desde el móvil en la calle.

El split-screen editorial **no reemplaza esa composición móvil** (en 360px de ancho no hay sitio para "mitad imagen, mitad formulario" sin sacrificar la eficiencia que `10a` midió pixel a pixel — 298-353px hasta la primera tarjeta accionable). Es una composición de **escritorio ancho** (≥1280px, el tramo que `10a` trató como "contenedor de 960px centrado con aire de sobra a los lados") donde hoy no se aprovecha nada del espacio extra — es precisamente el eje "Escritorio: 3/10" que `10a` §1.1 ya se autopuntuó como el peor de todo el portal actual.

**Idea:** en escritorio ancho, el viewport se divide en dos mitades verticales. La mitad izquierda es una superficie inmersiva de identidad del negocio (foto/imagen de portada, tratada con el tinte de marca). La mitad derecha contiene exactamente el mismo recibo y los mismos 4 pasos de `10a`, sin ningún cambio de estructura, copy ni lógica — el espacio en blanco de la mitad izquierda es lo que hace el trabajo de sentirse "hecho a medida", no un componente nuevo que aprender ni un flujo nuevo que mantener. Esto es deliberado: cuesta cero en `10a` §7 (inventario de componentes) y cero en accesibilidad, porque la mitad derecha es literalmente la misma Dirección 1 que ya está en producción.

### 2.2 El campo que no existe — decisión pendiente, no asumida

`prisma/schema.prisma`, modelo `Tenant`, tiene exactamente estos campos de identidad visual: `logoUrl`, `primaryColor`, `secondaryColor`. **No hay ningún campo de imagen de portada, galería o "hero image".** Cualquier maqueta de esta dirección que muestre una fotografía real de un negocio está mostrando un dato que hoy no existe en ningún tenant de producción.

Esto es una decisión de producto, no de diseño: añadir un campo de imagen implica (a) una migración de esquema (gate 4.1 del `CLAUDE.md` raíz — requiere "Aprobado" explícito del founder antes de que Developers la ejecute), (b) una decisión de almacenamiento/CDN que hoy no existe en la arquitectura (`logoUrl` es ya un `String?` — probablemente una URL externa gestionada fuera del sistema; ver si el mismo patrón basta o si hace falta subida de archivos, que es una superficie nueva de seguridad), y (c) un requisito operativo nuevo para el onboarding del tenant ("sube una foto de tu negocio" es fricción real que hoy `10a` deliberadamente evita — el portal actual funciona con cero imágenes salvo el logo opcional).

**Recomiendo tratar el split-screen como una dirección de Fase 2**, condicionada a que el founder apruebe explícitamente el campo nuevo, y diseñar desde ya la variante SIN foto como el caso por defecto, no como el "fallback feo" — porque va a ser, durante mucho tiempo, el caso más común (todo tenant existente hoy no tiene foto).

### 2.3 Cómo se degrada — el problema del logo pobre, ya documentado

`10a` §3.2 y §3.5 ya midieron esto para la placa de 48px del recibo: sin `logoUrl` se omite la placa y el nombre ocupa su sitio (nunca un icono genérico ni un monograma inventado — es una regla explícita); con error de carga (`onError`), la placa se oculta. El split-screen hereda exactamente la misma disciplina, pero la superficie es mucho más grande (media pantalla, no 48px), así que el fallback necesita más que "ocultar":

- **Sin imagen de portada ni logo:** la mitad izquierda no debe convertirse en un panel vacío ni en un degradado genérico de relleno (el propio founder ha marcado el "hero con gradiente" como rechazado por defecto en el resto de la organización, y es exactamente el cliché que este documento debe evitar). La propuesta es una **composición tipográfica a partir del propio nombre del tenant**: la inicial o las primeras palabras del nombre, tratadas a gran escala con el carácter tipográfico del Mood elegido (sección 4) y teñidas con `--brand-tint` (el token que `10a` §2.1 ya define: `color-mix(in oklab, var(--brand-primary) 8%, var(--surface))`, o una versión de mayor porcentaje para una superficie grande, a verificar contraste). Es "marca sin foto" honesto, no relleno decorativo — y funciona con el 100% de los tenants de hoy sin ninguna migración.
- **Con logo pero sin foto de portada:** el logo se centra en la mitad izquierda a una escala mucho mayor que los 48px del recibo, sobre la misma composición tipográfica de fondo — el logo pequeño y de baja resolución que `10a` §3.6 ya identificó como riesgo ("depende de logos de calidad") se agrava en una superficie grande: un PNG de 64×64px estirado a 400px de alto se pixela de forma visible. **Regla obligatoria:** el logo nunca se escala por encima de su resolución nativa; si la resolución es insuficiente, se mantiene a tamaño de placa (como hoy) sobre el fondo tipográfico, no se estira.
- **Con foto de portada (cuando exista el campo):** la imagen lleva un velo de superficie (`color-mix` con `--brand-primary` a baja opacidad, no un degradado negro genérico) para garantizar que cualquier texto superpuesto (nombre del tenant) siga siendo AA contra la foto real — que es un fondo de contraste impredecible por definición, así que el texto sobre foto **nunca** debería ser la única vía de leer el nombre del negocio (regla equivalente a R1 de `10a`: la foto es ambiente, no portador de información crítica).

### 2.4 Qué NO cambia respecto a `10a`

Todas las reglas R1-R8 de `10a` §2 siguen aplicando sin excepción a la mitad derecha (el formulario/recibo). El split-screen es exclusivamente una decisión de la mitad izquierda y del contenedor exterior; no reabre ninguna de las 5 correcciones de accesibilidad que `10a` §1.2 ya cerró (A1-A5), ni el mecanismo de color de `12d` (`getPortalBrandColors`, evaluado contra `--muted`).

---

## 3. Dashboard — filosofía "Bento Box"

### 3.1 La idea central

Bento no es "cajas con esquinas redondeadas" — eso es lo que cualquier generador de UI produce por defecto y es exactamente el "glassmorphism wall" que este departamento rechaza a la vista. Bento es que **el tamaño de cada celda de la rejilla es una afirmación de importancia relativa**, decidida por quien diseña la pantalla, no por una tabla que trata cada fila igual. Una métrica "hero" (la que el founder o Product Management decidan que manda hoy) ocupa una celda 2× más grande que las secundarias; una lista corta de próximas reservas ocupa una celda alargada; un estado vacío ocupa la misma celda que ocuparía si tuviera contenido, no desaparece del layout.

Comparado con los 3 `KpiCard` idénticos de `page.tsx:336-351`: la misma información (reservas de hoy, ingresos, pendientes) en Bento no son 3 rectángulos iguales — son 3 celdas de tamaño distinto donde la más urgente para el negocio (probablemente "Pendientes", porque requiere una acción humana) es visualmente la más grande, no la que casualmente está en tercera posición del grid.

### 3.2 Reglas de la rejilla (patrón, no medidas fijas)

- **Densidad alta, ruido bajo**: más información por pantalla que hoy, pero cada celda lleva exactamente un dato protagonista + un máximo de un dato de apoyo (tendencia, comparación) — nunca una celda con tres números compitiendo.
- **Sin tablas rígidas por defecto**: una lista de entidades homogéneas (recursos, servicios, clientes) no tiene que dejar de ser una lista — pero la fila deja de ser el átomo visual único. Proponer, para listas donde el negocio tiene pocos elementos (la mayoría de tenants de un SaaS de reservas tiene <20 recursos), una vista de tarjetas de densidad media como opción junto a la tabla, no como sustituto obligatorio — `resources/page.tsx` ya construyó un `DataTable` funcional y con permisos correctamente resueltos; no se tira, se ofrece una vista alternativa para cuando la tabla no es la mejor lente.
- **Avatares e identidad humana donde haya personas**: `Resource` (personal/sala) y `User` (cliente) son entidades con nombre — una iniciales-avatar con color determinista (derivado del nombre, no de la marca del tenant, para que sean distinguibles entre sí) da más superficie de reconocimiento visual que una celda de texto en una tabla.
- **El estado vacío es una celda de pleno derecho**: nunca una fila fantasma ni un mensaje genérico flotando — el mismo tamaño y posición que tendría con datos, con una llamada a la acción específica (mismo principio que `10a` §7 aplicó al portal: "cero UI muerta").

### 3.3 Glassmorphism — solo donde aporta valor real, nunca por defecto

Cada uso se justifica individualmente; si no hay justificación, es un panel opaco normal. Y hay una razón técnica seria, no solo estética, para ser así de restrictivo: **el sistema es multi-tenant con color de marca arbitrario.** Un panel de vidrio esmerilado por defecto compone su fondo con lo que sea que esté detrás — en un sistema donde ese "detrás" puede ser cualquier `primaryColor` que un tenant eligió, el contraste real en pantalla deja de ser calculable en build time y dejaría de poder garantizarse AA (rompería exactamente la garantía matemática que `getAccessibleBrandColors` existe para dar). Por eso:

- **Sí, justificado:** paneles flotantes *sobre* contenido con el que no compiten por lectura — un command palette o panel de acciones rápidas que se abre encima de la Agenda ya renderizada; aquí el desenfoque comunica "esto es temporal y está encima de tu contexto", que es información real, y el propio panel lleva su fondo (no depende del tenant) para no heredar el problema de contraste de arriba.
- **No, evitar:** cualquier tarjeta Bento permanente del dashboard (KPIs, lista de reservas, panel de un recurso). Esas ya tienen que leerse con datos reales, con `--ink`/`--ink-muted` a contraste garantizado sobre `--surface`; el vidrio no añade jerarquía ahí, solo riesgo de contraste y una estética que ya está sobreexplotada en el resto del ecosistema SaaS.

### 3.4 Cómo encajaría un panel de métricas denso (patrón, no contenido)

Otro equipo define en paralelo qué métricas se muestran; aquí solo el patrón de layout. Un panel tipo "financiero" (alta densidad de números, comparaciones, series temporales) encaja en Bento como una **región de la rejilla con su propia sub-rejilla interna**, no como una tabla aparte que rompe el ritmo del resto del dashboard: mismas unidades de espaciado, misma tipografía de datos (cifras tabulares, alineadas a la derecha, igual que `page.tsx:393` ya hace con `tabular-nums`), mismo radio de esquina que el resto de celdas Bento de esa pantalla. La diferencia con una celda normal es solo de densidad interna (más filas de datos por celda) y de tratamiento numérico (posible micro-gráfico tipo sparkline embebido), nunca de sistema de color ni de familia tipográfica distinta — un panel financiero no debería sentirse como una pantalla de otra aplicación insertada dentro del dashboard.

---

## 4. Sistema de "Moods"

### 4.1 Por qué 3, y por qué así

Un tenant de este SaaS puede ser una clínica de fisioterapia, una peluquería de barrio o un estudio de tatuajes — negocios reales con personalidades reales que hoy reciben exactamente la misma tipografía, los mismos radios y la misma densidad, distinguidos solo por un color. Eso es lo que hace que "un portal de cualquier tenant parezca la misma plantilla" (`10a` §1.1, fila "Marca blanca / identidad del tenant": puntuación 3/10). Los Moods resuelven esto sin pedirle a nadie que tome una decisión de diseño — el tenant elige un nombre con el que se identifica, el sistema cambia todo lo demás.

| Mood | Personalidad | Encaja mejor con | Carácter tipográfico | Radios | Densidad / espaciado | Motion |
|---|---|---|---|---|---|---|
| **Contemporáneo** | Preciso, confiado, ligeramente frío — la sensación de un producto fintech o de una clínica de alta gama. Es la evolución directa del carácter que `10a` ya construyó (Geist + Geist Mono para datos) | Servicios profesionales/técnicos: clínicas, consultorías, estudios de terapia, talleres técnicos — negocios donde el cliente valora precisión sobre calidez | Sans geométrica de trazo uniforme para todo (titulares y cuerpo comparten familia, se distinguen por peso), cifras tabulares SIEMPRE para datos (horas, precios, KPIs) | Pequeños y consistentes (la escala 6/8/10px que `10a` §3.1 ya define) — nada blando, todo definido | Compacta, alta densidad de información por pantalla, ritmo de 4/8/12/16/24/32 ya en uso | Rápido y directo: transiciones de 120-200ms, curvas `ease-out` sin rebote — el movimiento informa, no entretiene |
| **Editorial** | Cálido, pausado, con autoridad — la sensación de una revista bien maquetada o una clínica boutique. Es la evolución del carácter que la Dirección 3 "Sereno" de `10a` §5 ya exploró y el founder no eligió para el portal base, pero que sigue siendo válida como Mood opcional | Negocios donde la experiencia es la marca: spas, salones de belleza de gama alta, estudios de bienestar, espacios de retiro | Serif editorial de trazo con contraste (fino/grueso) para titulares, sans neutra para cuerpo y datos — la mezcla en sí es la idea distintiva, no una familia concreta | Grandes y generosos, casi sin esquinas duras en superficies extensas | Aireada, más espacio en blanco entre bloques, menos elementos por pantalla a la vez | Lento y suave: 250-400ms, curvas con ligera desaceleración (`ease-in-out` suave) — el movimiento tiene peso, como pasar una página |
| **Artesanal** | Humano, cálido, con textura — la sensación de un negocio hecho por personas para personas: un taller, un estudio creativo, un negocio de barrio con identidad fuerte. Es el Mood que hoy NO existe en ninguna de las 3 direcciones de `10a`, y es deliberado: cubre el hueco que faltaba | Negocios con fuerte identidad artesanal o creativa: barberías, estudios de tatuaje, talleres de reparación, escuelas de oficio, negocios familiares | Mono o slab de carácter marcado para titulares y datos por igual (la propia "imperfección" tipográfica es la voz de marca), cuerpo en sans legible sin pretensión | Irregulares deliberadamente asimétricos entre esquinas de un mismo componente (una esquina más marcada que las otras) — la única de las tres direcciones que rompe la simetría por principio | Media, con agrupaciones visuales claras (chips, etiquetas) más presentes que en Contemporáneo | Con un punto de carácter: 180-280ms pero con una curva `ease-out` con un pequeño *overshoot* (1-2%) en confirmaciones — un gesto casi imperceptible que da la sensación de "responde con personalidad", nunca rebote cómico |

### 4.2 Qué cambia y qué no cambia con el Mood

**Cambia radicalmente:** carácter tipográfico (familia real a elegir por Developers dentro del carácter descrito, nunca fijada aquí), escala de radios, escala de espaciado/densidad, personalidad del movimiento (duración y curva base).

**No cambia nunca, en ningún Mood:** el mecanismo `getAccessibleBrandColors()` y sus reglas derivadas (R1-R8 de `10a` §2) — la marca sigue siendo 100% el `primaryColor`/`secondaryColor` del `Tenant`, corregido matemáticamente por el mismo algoritmo, nunca un hex distinto por Mood. Un tenant "Artesanal" con `primaryColor` azul corporativo sigue viendo azul corporativo, solo que con carácter tipográfico de slab y esquinas asimétricas en vez de Geist y esquinas de 6-10px. Esto es la condición no negociable de marca blanca real: **el Mood decide la forma, el Tenant decide siempre el color.**

Tampoco cambia la arquitectura de accesibilidad, la lógica del embudo del portal ni el inventario de estados (`10a` §7) — un Mood es una capa de tokens (tipografía, radio, espaciado, timing), nunca una reestructuración de componentes o de copy. Esto es lo que hace que sea implementable como una variable de tenant (`configJson` ya existe en el esquema como `Json?` — candidato natural, sin migración de columna nueva) en vez de un proyecto de rediseño por Mood.

### 4.3 Selección — nunca "diseña tu portal"

El tenant elige un Mood de una lista de 3 con nombre y una vista previa en vivo con SU PROPIO color de marca ya inyectado (no una vista previa genérica) — la misma disciplina que `10a` documentó para su propia maqueta de decisión (`docs/hitos/assets/10a_portal_directions_prototype.html`, que porta 1:1 el algoritmo de `contrast.ts` para mostrar resultados reales, no estimados). Cero controles de radios, tipografía o espaciado sueltos expuestos al tenant — eso sería pedirle que diseñe, exactamente lo que el mandato prohíbe.

---

## 5. Capa táctil — microinteracciones y animación de estado

### 5.1 Punto de partida: ya existe una base, se extiende, no se duplica

`10a` §7.2 ya define tokens de movimiento reales y en producción: `--duration-fast: 120ms`, `--duration-base: 200ms`, `--ease-out: cubic-bezier(0.2, 0, 0, 1)`, con soporte de `prefers-reduced-motion` verificado en navegador real (`12d` §3.2: spinner sustituido por texto, sin fade, sin pulso). Esta sección extiende ese vocabulario a todo el sistema (Dashboard incluido, donde hoy no hay ningún token de movimiento propio) y lo hace variable por Mood (sección 4), no lo reemplaza.

### 5.2 Principios de duración y curva (sin implementación, por diseño del encargo)

| Momento | Principio | Por qué |
|---|---|---|
| **Hover** | Instantáneo a casi instantáneo (≤120ms), sin curva de entrada perceptible | Un hover que "llega tarde" se siente pesado antes de que el usuario termine de mover el ratón; es la interacción más frecuente del sistema y la que menos debe notarse como animación |
| **Foco** | Instantáneo, sin transición de opacidad ni de posición — solo el `outline` aparece o desaparece | `10a` R4 ya fija esto por accesibilidad (el foco debe sobrevivir a `forced-colors`, que no anima transformaciones); una entrada animada del foco es la clase de decoración que compite con la información, no la que la sirve |
| **Carga** | Nunca un spinner como única señal — un esqueleto que ocupa el espacio real del contenido final (ya el patrón de `10a` §7, `ServiceRow` "C: 3 filas esqueleto de 64px") evita el salto de layout cuando el contenido llega | Un spinner centrado que desaparece de golpe es la causa número uno de "salto" percibido — el usuario tenía la mirada en un punto que deja de existir |
| **Éxito** | Una sola confirmación clara, nunca una celebración ruidosa (sin confetti, sin rebote grande) — el Mood "Artesanal" es el único que se permite un *overshoot* de 1-2%, y solo ahí | Este es un sistema de reservas de negocios reales (citas médicas, servicios profesionales); una animación de éxito extravagante desentona con la seriedad del contexto en la mayoría de los tenants |
| **Error** | Aparece sin animación de entrada (el usuario necesita verlo YA, no seguirlo con la mirada) pero con una pista de movimiento sutil si reaparece el mismo error dos veces seguidas (un leve *shake* de ≤4px, una sola vez) para diferenciar "primer intento" de "sigues sin acertar" sin añadir texto nuevo | Diferenciar reintento fallido de primer error es información real que hoy se pierde |
| **Transición entre pasos (portal)** | Sin scroll animado (`10a` §7.2 ya lo fija: `scrollTo(0,0)` inmediato + foco programático al H2) — el "movimiento" es el ancho de la barra de progreso, no la página entera desplazándose | Animar el desplazamiento de página en un flujo de reserva de 4 pasos en móvil añade latencia percibida a la tarea más urgente (completar la reserva), sin aportar orientación que la barra de progreso y el H2 no den ya |
| **Cambio de Mood/tenant (raro, pero ocurre en onboarding)** | Cross-fade breve (~200-300ms) entre el estado de tokens antiguo y el nuevo, nunca un parpadeo de "flash sin estilos" | Es la única transición de todo el sistema donde literalmente cambia la identidad visual completa; merece un puente suave una vez, no una animación recurrente |

### 5.3 Regla de reduced-motion, sin excepción

Todo lo anterior se degrada exactamente como `12d` §3.2 ya verificó en navegador real para el portal: bajo `prefers-reduced-motion: reduce`, cero transiciones de opacidad/posición, cero *overshoot*, el estado final aparece directo. Esta regla se extiende sin excepción al Dashboard y a cualquier Mood — el Mood cambia la personalidad del movimiento, nunca si el movimiento puede desactivarse.

---

## 6. Inventario de riesgos y preguntas abiertas

### 6.1 Para Developers

1. **Migración de imagen de portada (sección 2.2):** ¿se aprueba el campo nuevo en `Tenant` (gate 4.1)? Si sí, ¿URL externa (mismo patrón que `logoUrl`) o subida gestionada (nueva superficie de almacenamiento/seguridad, gate 4.4 de endpoints)? Este documento no lo decide.
2. **Dónde vive la configuración del Mood:** ¿`Tenant.configJson` (ya existe, sin migración) con una clave `mood: "contemporaneo" | "editorial" | "artesanal"`, o un campo tipado nuevo? Recomiendo `configJson` para evitar el gate de migración por ahora, pero es una decisión de Developers con el CTO.
3. **Coste real de 3 familias tipográficas cargadas condicionalmente:** `10a` §4.1/§5.1 ya midió que las Direcciones 2 y 3 requerían `next/font/google` nuevo (con su propio peso a medir en build) — con 3 Moods, el sistema necesita decidir si carga solo la fuente del Mood activo del tenant (variable por request, como ya hace `getAccessibleBrandColors`) o las 3 en el bundle. Lo primero es obligatorio por rendimiento; verificarlo con `next build` real antes de comprometerse, como ya es la disciplina del equipo.
4. **El panel de métricas densas (sección 3.4)** necesita coordinarse con el equipo que define su contenido para no construir dos veces el mismo patrón de sub-rejilla.
5. **Verificación de contraste del glassmorphism justificado (sección 3.3)** con primarios extremos, siguiendo exactamente la metodología de `10a` §2.2 (los 9 colores de prueba) antes de aprobar cualquier uso, aunque sea puntual.

### 6.2 Para Marketing

1. **Copy y expectativa de "Mood"**: el nombre que vea el tenant al elegir (Contemporáneo/Editorial/Artesanal son propuesta de este documento, no texto firmado) necesita la misma disciplina de `10b`/`13b` — sin terminología de nicho, coherente con "Core Reservas" como marca agnóstica de negocio.
2. **Fricción de onboarding de la imagen de portada** (sección 2.2, punto (c)): si se aprueba el campo, alguien tiene que escribir la microcopy que explica a un tenant sin foto profesional cómo funciona el fallback tipográfico sin que se sienta "el plan barato" — es un problema de percepción de producto, no solo de diseño.
3. **Mensaje de venta del sistema de Moods** hacia clientes potenciales de tipos de negocio distintos (clínica vs. estudio de tatuajes) — hoy el pitch de "marca blanca" solo habla de color; con Moods hay una historia más fuerte que contar ("tu reserva se ve como tu negocio, no como un formulario"), pero necesita validarse con los datos reales de `docs/hitos/15a_analisis_competitivo.md`/`15b_precios_monetizacion.md` que Marketing ya tiene.

### 6.3 Riesgos honestos que este documento no resuelve

- El sistema de Moods multiplica por 3 la superficie de verificación visual y de contraste que hoy `10a`/`12d` ya cubrieron para una sola dirección — cualquier implementación necesita repetir el ejercicio de "9 colores extremos" (`10a` §2.2) para cada Mood, no asumir que lo que es AA en Contemporáneo lo sigue siendo en Editorial con radios y densidad distintos.
- El split-screen del Portal, en su variante CON foto de portada, introduce la primera dependencia de calidad de contenido subido por el tenant que el sistema no controla (a diferencia del logo, que ya tiene un patrón de degradación probado en producción) — el riesgo de que un tenant suba una foto de mala calidad, mal encuadrada o con texto ilegible encima es real y no tiene aún una respuesta de producto.
- Tres Moods es una promesa de "radicalmente distinto" que solo se cumple si Developers resiste la tentación de implementarlos como una sola paleta de tokens con 3 valores por variable — el carácter tipográfico y la asimetría de "Artesanal" en particular requieren una decisión de diseño real en el momento de picar código, no solo sustituir un `--font-family`.
