# Hito 16b — Revisión de Marketing (CRO) al Blueprint de Diseño

**Autor:** Departamento de Marketing (CMO), Task Force Core Reservas
**Estado:** Documento de revisión, solo lectura. No modifica código ni `apps/`. No dispara ningún gate del `CLAUDE.md` raíz.
**Objeto de la revisión:** `docs/hitos/16a_design_blueprint.md` (propuesta de Diseño, íntegra), contrastada contra los criterios de conversión ya establecidos en `docs/hitos/10b_portal_redesign_marketing.md` (no se reinventan) y el posicionamiento competitivo de `docs/hitos/15a_analisis_competitivo.md`.
**Encargo:** el founder quiere un contraste real de visiones antes de dar luz verde, no una aprobación automática. Este documento firma donde `16a` acierta y objeta con alternativa concreta donde no.
**Métrica que gobierna esta revisión (heredada de `10b` §0, sin cambios):** conversión del Portal = solicitudes enviadas con éxito ÷ visitas únicas, con guardarraíl % `PENDING`→`CONFIRMED`. El Dashboard (Bento, sección 3 de `16a`) no mueve esta métrica directamente — se comenta más ligero, sin veto de Marketing, porque no es mi superficie de conversión.

---

## 0. Resumen ejecutivo

`16a` es un documento serio: reconoce sus propios huecos (el campo de imagen que no existe, el coste de 3 familias tipográficas, la superficie de QA que se triplica) en vez de venderlos como resueltos. Eso me hace confiar en el resto del razonamiento. Dicho esto, tengo tres desacuerdos concretos, no genéricos:

1. **El riesgo real del split-screen no es "bajo el pliegue" (eso lo evita bien, al ser un split horizontal y no un hero apilado) — es que la columna del recibo se queda más estrecha que los 960px que `10b` ya dio por sentados, sin que `16a` fije un mínimo.** Ver §1.2.
2. **Los Moods no diluyen el agnosticismo de código (estructura y léxico quedan intactos, correcto) pero sí crean un riesgo real en la capa de posicionamiento/venta** si el mapeo "Contemporáneo → clínicas, Artesanal → tatuajes" de la propia tabla de `16a` §4.1 se filtra a un picker visible por el tenant o a copy de venta — eso reintroduce exactamente la lógica de nicho que `15a` usa como argumento contra Booksy/Fresha. Ver §2.
3. **La disciplina de `10b` (léxico, "solo 2 datos", ausencia de urgencia fabricada) no está en riesgo por el diseño visual en sí — está en riesgo por la tentación de llenar el aire nuevo con más palabras.** Ver §3.

Veredicto agregado: **aprobar la dirección con 4 ajustes concretos y 1 objeción con alternativa** (detalle en §4). Ninguno bloquea el trabajo de Developers si se incorporan antes de picar código de producción.

---

## 1. Revisión del Portal Público — fricción de conversión, punto por punto

### 1.1 Lo que el mandato del founder temía, y por qué no ocurre como se temía

El encargo de esta revisión asume que "el enfoque editorial/split-screen con espacio en blanco puede... empujar el CTA/formulario bajo el pliegue". Con la lectura literal de `16a` §2.1, esto **no es el riesgo que realmente corre esta propuesta**, y vale la pena decirlo con precisión en vez de repetir la preocupación genérica:

- `16a` divide el viewport en **dos mitades verticales** (izquierda/derecha, lado a lado), no en un hero apilado encima del formulario. Un split horizontal no consume altura de viewport — la mitad derecha (el recibo) empieza en `y=0`, igual que hoy. El "pliegue" es un problema de eje vertical; esta composición no lo toca.
- Esto es distinto, y mejor, que la Dirección B "Anfitrión" que **`10b` §2 ya evaluó y rechazó** precisamente por "empuja los servicios bajo el pliegue en móvil (riesgo directo para la conversión)". `16a` evita ese error concreto porque (a) escala el split-screen exclusivamente a escritorio ≥1280px y (b) dice explícitamente que en móvil "no hay sitio... sin sacrificar la eficiencia que `10a` midió pixel a pixel" — o sea, no lo intenta. La regla no negociable #5 de `10b` §8 ("la primera tarjeta debe empezar dentro del primer viewport móvil, 360×640") queda intacta porque el split-screen **nunca se renderiza en ese viewport**.

**Mi criterio:** el riesgo de "pliegue" tal como lo plantea el encargo es bajo y en gran parte ya mitigado por el propio diseño de `16a`. Sería un error objetar por un problema que la propuesta ya resolvió; hay que señalar el riesgo que sí es real.

### 1.2 El riesgo real que `16a` no cuantifica: ancho de columna, no altura de viewport

`10b` §3.3 (citado por `16a` §2.1) fija el contenedor de escritorio actual en **960px centrado**. La disciplina de contraste, la longitud de las líneas de `step3.privacy`/`step3.expectation` (`10b` C2, C3 — ya señaladas como demasiado pequeñas/poco jerárquicas en el diseño actual, un problema que un rediseño premium debería *resolver*, no heredar en una columna más estrecha) y el ancho de los campos de `step3-contact.tsx` fueron pensados, aunque sea implícitamente, contra ese ancho.

`16a` §2.1 no fija ningún ancho mínimo para la mitad derecha. Si el split es 50/50 sobre un viewport de 1280px (el propio umbral que `16a` usa), la columna del recibo queda en **~640px de mitad de pantalla, menos aún restando el padding interior** — muy por debajo de los 960px que el sistema actual ya usa hoy en el mismo rango de escritorio. Esto no es un problema estético: es el tipo de regresión que produce exactamente lo que `10b` C1-C3 ya diagnosticó como fricción (líneas de texto que se rompen mal, campos que se sienten apretados, la frase de expectativa —ya frágil hoy— peor todavía en una columna angosta).

**Esto es fricción real, no aceptable tal cual, y tiene una causa concreta y verificable — no una sensación.** Ver veredicto en §4.

### 1.3 Riesgo real #2: el panel izquierdo compite por la primera lectura, no por el espacio

`16a` §2.3 resuelve bien el caso "sin foto ni logo" con una composición tipográfica del nombre del tenant a gran escala, teñida con `--brand-tint`. El problema no es la existencia de esa pieza — es que **no hay ninguna regla que subordine su peso visual al H1 + CTA de la derecha**. `10b` §0 nombra al lector único: alguien que "cree hoy que si le piden cuenta, tarjeta o muchos datos, se va" y que llega con ganas de actuar ya. El elemento más grande y de más contraste en la composición completa debería ser siempre la ruta de acción (H1 → lista de servicios → CTA), no un tratamiento decorativo del nombre, por bonito que sea. Un panel izquierdo a media pantalla con tipografía a gran escala es, por definición de área, el elemento más grande de la pantalla — eso es jerarquía "por tamaño" (el propio principio que `16a` §1.1 defiende para el Dashboard) trabajando en contra del embudo si nadie fija un techo.

Esto también conecta con la regla `10b` §8.5 sobre nombres de tenant de 60+ caracteres: esa regla se escribió para la franja de identidad de 44-56px del recibo. `16a` §2.3 no extiende esa misma disciplina de resiliencia a la composición tipográfica de media pantalla — un nombre largo tratado a gran escala tiene mucho más riesgo de desbordar, partirse mal o dominar la pantalla que el mismo nombre a 16-20px.

### 1.4 Riesgo real #3, menor: el Mood "Editorial" y la velocidad percibida del embudo, en la única superficie donde de verdad importa

`16a` §4.1 describe el movimiento de Editorial como "lento y suave: 250-400ms... el movimiento tiene peso, como pasar una página" — el polo opuesto del vocabulario "rápido y directo, 120-200ms" que `10a`/`10b` ya establecieron para el portal como una decisión deliberada de conversión (el lector quiere actuar ya). `16a` §5.2 sí protege la transición entre pasos del portal (sin scroll animado, solo el ancho de la barra), lo cual es tranquilizador, pero no dice explícitamente si el *hover*, el estado de carga del botón o el cross-fade del split-screen heredan la personalidad lenta de Editorial dentro del propio flujo de reserva. Si un tenant "Editorial" (spa, salón de gama alta) hereda transiciones de 250-400ms en elementos interactivos del formulario, eso es fricción de latencia percibida directamente en la superficie que `10b` optimizó para lo contrario.

### 1.5 Lo que `16a` sí hace bien y no debería tocarse

- Escalar el split-screen a Fase 2 condicionado a aprobación del founder para el campo de imagen (§2.2) es exactamente la disciplina de gates que `10b` §6/§8.15 exige. No hay atajo de "foto de stock" ni migración asumida.
- Diseñar el caso "sin foto" como el caso **por defecto**, no como fallback de segunda (§2.2, último párrafo) es la decisión correcta dado que hoy el 100% de los tenants no tiene ese campo.
- La regla de que el logo nunca se escala por encima de su resolución nativa (§2.3) hereda correctamente el riesgo ya documentado en `10a` §3.6 y evita el caso más humillante para un tenant con activos pobres (un logo pixelado a 400px de alto).
- Mantener las 8 reglas R1-R8 de `10a` intactas en la mitad derecha (§2.4) es, sencillamente, lo correcto — no había ninguna razón de conversión para tocarlas y `16a` no las toca.

---

## 2. Revisión del sistema de "Moods" — ¿diluye o refuerza la marca blanca de `10b`?

**En el mecanismo, refuerza. En la superficie de venta y de producto, tiene un riesgo real que `16a` no ve porque no es su trabajo verlo — es el mío.**

### 2.1 Por qué el mecanismo refuerza el posicionamiento

`10a` §1.1 (citado por `16a` §4.1) ya se autopuntuó 3/10 en "marca blanca / identidad del tenant" — hoy todo tenant ve exactamente la misma composición, distinguida solo por un color. Ese es un hueco real, y es precisamente el argumento que `15a` usa contra Booksy/Fresha ("marca blanca real, sin exposición del cliente a otros negocios") — pero un argumento de marca blanca "de verdad" pierde fuerza si en la práctica cada tenant se ve idéntico salvo el hex. `16a` §4.2 fija la condición correcta: el Mood cambia forma (tipografía, radios, densidad, movimiento), el `Tenant` decide siempre el color, y la estructura/léxico del embudo no se toca nunca. Eso es coherente con `10b` §8.9 ("todo color, logo y texto de marca viene del Tenant por tokens") y no abre ningún gate nuevo si vive en `configJson` (§4.2, sin migración). Bien ejecutado, esto es exactamente lo que le falta a la propuesta de valor de `15a`: "tu reserva se ve como tu negocio, no como un formulario" deja de ser un eslogan y empieza a ser cierto.

### 2.2 El riesgo real: la tabla de "encaja mejor con" de `16a` §4.1, si se filtra fuera del documento interno

`16a` §4.1 mapea cada Mood a un tipo de negocio explícito: Contemporáneo → "clínicas de fisioterapia... consultorías"; Editorial → "spas, salones de belleza de gama alta"; Artesanal → "barberías, estudios de tatuaje". Como razonamiento de diseño interno, es útil y honesto. Como copy o interfaz **visible para el tenant o el prospecto**, es exactamente la lógica de nicho que `CLAUDE.md` raíz §2 prohíbe en el código ("estrictamente prohibido el uso de terminología de nicho... paciente, corte, doctor, mesa") y que `15a` §2 (frente a Booksy) usa como diferenciador: *"Booksy está construido alrededor de 'profesional de belleza'... un negocio que no es un salón no tiene que encajar su lenguaje en un molde de belleza."*

Si el picker de Mood, la landing de ventas o el onboarding llegan a decir "Artesanal — recomendado para estudios de tatuaje", el producto ha vuelto a construir moldes de sector con nombres bonitos — la misma jugada que hace que Booksy/Fresha no sean agnósticos, solo que con 3 moldes en vez de uno. `16a` §4.3 no lo hace (la selección es "una lista de 3 con nombre y vista previa en vivo con SU PROPIO color", sin lenguaje de sector), y eso está bien — pero el documento tampoco lo prohíbe explícitamente para el futuro, y la tabla de §4.1 es exactamente el material que alguien de ventas usaría para escribir ese copy si nadie se lo impide antes.

### 2.3 Riesgo secundario, de secuencia, no de diseño

`15a` §3 confirma que el producto no se ha probado con ningún cliente real, sin línea base de conversión. `10b` §1.6 tiene una lista P0 de correcciones de conversión (decir "hoy", navegación atrás, error de red mal etiquetado como "sin servicios") que no dependen de ninguna dirección estética — son arreglos de contenido y lógica, no de Mood ni de split-screen. Construir 3 sistemas de tokens tipográficos completos antes de confirmar que esos P0 están resueltos sería invertir en diferenciación no validada por encima de fricción medible y ya diagnosticada. No es una objeción al diseño de Moods en sí — es una recomendación de secuencia que Marketing debe dejar en acta.

---

## 3. Qué debe pasar SIEMPRE con el copy, sea cual sea el Mood elegido

No reescribo el diccionario — eso es implementación futura. Esto es la disciplina que cualquier copy nuevo o heredado debe cumplir para "respirar el mismo aire premium" que el sistema visual de `16a`, en los 3 Moods sin excepción:

1. **El copy no varía por Mood. Nunca.** `16a` §4.2 ya lo dice para tokens visuales ("el Mood decide la forma, el Tenant decide siempre el color") — la extensión obligatoria es: el Mood **nunca** decide el tono de la frase. Un diccionario, un tono, para los 3 Moods. Si "Artesanal" necesita sentirse cálido, ese calor lo llevan la tipografía, los radios asimétricos y el motion con *overshoot* (`16a` §4.1, §5.2) — nunca signos de exclamación nuevos, diminutivos, ni frases más largas y amables. La calidez es visual, no léxica.
2. **Techo de longitud de frase.** El copy actual ya lo hace bien en sus mejores líneas ("Al enviarla, tu horario queda solicitado. {{tenant.name}} la confirmará después de revisarla." — dos frases cortas, `10b` §4) — ese es el techo, no el suelo. Ninguna cadena nueva debería superar una frase principal + una subordinada corta. Las marcas que `16a` cita como referencia (Stripe, Linear) transmiten autoridad recortando, no explicando más.
3. **Cero adjetivos de autoelogio.** Nada de "fácil", "rápido", "sencillo", "increíble" como decoración de una acción que ya es fácil por diseño. Si algo es rápido, que se demuestre con la interacción (esto ya es la doctrina de `16a` §5: "el movimiento informa, no entretiene"); el copy no necesita afirmarlo.
4. **Cero jerga, también la de producto, no solo la de nicho.** `CLAUDE.md` raíz §2 prohíbe "paciente/corte/doctor/mesa"; la misma disciplina aplica a "plataforma", "sistema", "gestiona tu perfil" y cualquier vocabulario que suene a software hablando de sí mismo en vez de a un negocio hablándole a su cliente.
5. **El aire nuevo no se llena con más palabras.** El propio espacio en blanco que `16a` §1.1 defiende como "una decisión, no un descuido" es el argumento que ya usé en `10b` §2 para rechazar la Dirección C "Guía" (más texto explicativo = más peso percibido, sin problema medido que lo justifique). Si el split-screen o el Mood Editorial liberan espacio visual, la tentación será escribir un tagline, una bienvenida o una línea de "sobre nosotros" ahí. Resistirla: el espacio en blanco premium se gana por lo que no dice, no por lo que un tenant decide rellenar.
6. **La disciplina léxica de `10b` §4/§8.1 no es negociable por ningún Mood:** "solicitar/solicitud" en todo el pre-envío, "confirmar" solo como acción del negocio; prohibido "Reservar ahora", "Confirmar reserva", "¡Reservado!" antes del envío, en cualquiera de los 3 Moods.
7. **Cualquier microcopy que el nuevo sistema visual implique** (p. ej., el tratamiento tipográfico del nombre del tenant en el split-screen sin foto, §2.3 de `16a`) no es un elemento decorativo libre de disciplina de copy: si en algún momento lleva texto además del nombre (no lo lleva hoy, y debe seguir sin llevarlo), pasa por el mismo diccionario centralizado que `10b` §6/§8.14 ya exige — nunca hardcodeado en el componente.

---

## 4. Veredicto por sección del Blueprint de Diseño (`16a`)

| Sección de `16a` | Veredicto | Detalle |
|---|---|---|
| §1 — Visión premium (jerarquía por tamaño, Dashboard) | **Aprobar tal cual** | No es mi superficie de conversión (Dashboard = herramienta interna del `Operator`, no el Portal). El razonamiento es sólido y no choca con nada de `10b`/`15a`. |
| §2.1 — Marco del split-screen (evolución de `10a`, escritorio ≥1280px, móvil intacto) | **Aprobar con ajuste** | El riesgo de "bajo el pliegue" que motivó este encargo no aplica tal como está diseñado (split horizontal, no hero apilado) — bien resuelto. Ajuste obligatorio: **fijar un ancho mínimo de contenido para la columna del recibo (recomendado: no menos que los 960px que `10b` §3.3 ya usa como contenedor de escritorio; si el split es 50/50, elevar el breakpoint de activación por encima de 1280px, o usar una proporción asimétrica ~55/45 a favor del formulario)**, verificado con captura real como ya exige `10b` §8.5 para el móvil. |
| §2.2 — Campo de imagen inexistente, decisión de Fase 2 | **Aprobar tal cual** | Disciplina de gates ejemplar; ya trata el caso "sin foto" como caso por defecto, no como fallback de segunda. Nada que objetar. |
| §2.3 — Degradación sin foto/logo (composición tipográfica, escalado del logo) | **Aprobar con ajuste** | Dos ajustes obligatorios: (1) extender explícitamente la regla de resiliencia de nombres de 60+ caracteres de `10b` §8.5 a la composición tipográfica de media pantalla, no solo a la franja de 44-56px del recibo; (2) fijar un techo de peso visual (contraste/escala) para el tratamiento tipográfico del nombre, de modo que el H1 + CTA de la derecha siga siendo, medido, el elemento de mayor peso de toda la composición. |
| §2.4 — Reglas R1-R8 de `10a` heredadas sin cambios | **Aprobar tal cual** | Correcto no reabrir nada ya cerrado con evidencia. |
| §3 — Dashboard "Bento Box" (jerarquía de celdas, glassmorphism restringido) | **Aprobar tal cual** | Fuera de mi métrica de conversión del Portal; el razonamiento sobre glassmorphism (solo paneles temporales, nunca celdas permanentes con color de tenant arbitrario) es correcto y protege exactamente la garantía de contraste AA que `10a`/`12d` ya construyeron. Sin objeción de Marketing. |
| §4 — Sistema de Moods | **Aprobar con ajuste** | El mecanismo (tokens de forma, nunca de color ni de estructura) refuerza la marca blanca de `10b`. Ajuste obligatorio: **la tabla "encaja mejor con" de §4.1 no debe llegar, en ninguna forma, al picker que ve el tenant ni a ningún copy de venta/onboarding** — los 3 Moods se presentan y se venden como personalidades estéticas neutras, nunca como moldes de sector, para no reproducir la lógica de nicho que `15a` usa como argumento contra Booksy/Fresha. Segundo ajuste: confirmar explícitamente que las transiciones funcionales del embudo de reserva (hover, carga, paso a paso) permanecen en la familia "rápida" (120-200ms) en los 3 Moods, y que solo el motion decorativo (cross-fade del split-screen, *overshoot* de éxito) hereda la personalidad del Mood. |
| §5 — Capa táctil / microinteracciones | **Aprobar tal cual, con la aclaración de §4 anterior** | El vocabulario de duración/curva es disciplinado (nunca confetti, `prefers-reduced-motion` sin excepción, el spinner nunca es la única señal de carga) — coherente con la filosofía de restricción de esta revisión. La única condición ya está capturada en el ajuste de Moods de arriba, no es una objeción nueva a esta sección. |
| §6 — Inventario de riesgos y preguntas abiertas | **Aprobar tal cual** | Honesto y completo; los puntos 6.2.1-6.2.3 dirigidos a Marketing quedan respondidos por este documento (§2-§3 arriba). Añado uno que `16a` no lista: **secuenciar Moods después de confirmar el estado real de los P0 de `10b` §1.6** (decir "hoy", navegación atrás, error de red) — no es un riesgo de diseño, es una recomendación de prioridad de negocio. |

**Única objeción con alternativa concreta de esta revisión:** ninguna sección se rechaza en bloque. El punto más cercano a una objeción es §2.1 (ancho de columna) — no porque la idea esté mal, sino porque falta una restricción numérica que hoy no existe en el documento y que sí existe, implícita, en `10b`. La alternativa concreta ya está propuesta arriba: mínimo de ancho o breakpoint más alto.

---

## Checklist de calidad

- [x] Revisión punto por punto del Portal Público desde fricción de conversión, con distinción propia entre riesgo real (ancho de columna, peso del panel izquierdo) y riesgo no aplicable tal como está diseñado (pliegue vertical) — no genérico.
- [x] Revisión del sistema de Moods contrastada explícitamente contra `10b` (marca blanca) y `15a` (posicionamiento agnóstico frente a Booksy/Fresha).
- [x] Reglas de copy Mood-invariantes definidas sin reescribir el diccionario completo.
- [x] Veredicto explícito (aprobar / aprobar con ajuste / objetar con alternativa) por cada sección de `16a`, con el ajuste especificado en cada caso.
- [x] Toda afirmación cita la sección exacta de `16a`, `10b` o `15a` en la que se apoya.
- [x] Ninguna cifra de conversión inventada; los riesgos heurísticos están señalados como criterio, no como dato medido.
