# Hito 10, Blueprint de Marketing — Rediseño Visual del Portal Público de Reservas

**Autor:** Departamento de Marketing (CMO), Task Force Core Reservas
**Estado:** Blueprint/documento de decisión — el founder lo leerá junto al de Diseño (`docs/hitos/10a_portal_redesign_design.md`) y elegirá dirección **antes** de que se escriba código. Sin código, sin CSS/HTML.
**Se apoya en (no se reconstruye):** `08c_fase3_marketing_strategy.md` (disciplina léxica, H1 ganador, honestidad de disponibilidad, trust signals), `09b_blueprint_marketing.md` (copy del campo email, §0.2) y el portal **tal como está hoy en el repo** (`apps/web/components/public/*`, `apps/web/app/(public)/[slug]/*`). Los números de línea de la sección 1 son de ese código a fecha 2026-09-18.

---

## 0. Brief

- **Métrica objetivo (una):** tasa de conversión del portal = solicitudes enviadas con éxito (`201 PENDING`) ÷ visitas únicas al portal de un tenant. Definición heredada de 08c §0; no cambia.
- **Métrica-guardarraíl (la que impide "ganar" con trampas):** % de solicitudes `PENDING` que el `Operator` acaba confirmando. Un rediseño que sube envíos pero baja esta cifra ha fabricado trabajo inútil.
- **El lector único:** la persona que abre `core-reservas.com/{slug}` en el móvil, casi siempre desde un enlace que le pasó el propio negocio, con ganas de solicitar algo ahora. Cree hoy que *"si me piden cuenta, tarjeta o muchos datos, me voy"*. Puede no conocer al negocio.
- **Encargo del founder:** cambiarlo **visualmente**. Marketing responde con lo que la conversión exige que ese cambio conserve, corrija y pruebe; la dirección estética concreta la firma Diseño.
- **Restricciones que este documento no rompe:** (1) terminología agnóstica (`Tenant/User/Resource/Service/Booking`; nada de paciente/corte/doctor/mesa; tampoco "cita", "profesional" ni "sala" en copy genérico); (2) ningún color, logo ni copy de marca hardcodeado: todo sale de la config del `Tenant` (`/CLAUDE.md` §2); (3) cero branding de "Core Reservas" visible al cliente (08d §0); (4) no hay endpoint de huecos libres; (5) todo lo que exija endpoint público nuevo, migración o dependencia va marcado **"requiere aprobación del founder (gate CLAUDE.md 4.x)"**.
- **Sobre cifras:** no hay tráfico ni línea base (08c §0, y hoy no existe instrumentación en `apps/web`: `grep` de `portal_view`/`booking_submit` da cero resultados). Este documento no cita ninguna tasa de conversión. Donde aparece "heurística", es criterio de buena práctica sin cifra, no un dato medido.

---

## 1. Auditoría honesta del portal actual

Veredicto de una línea: **el esqueleto es correcto y honesto (08c/08d se cumplieron), pero tiene tres fallos que no son de estilo sino de conversión: no dice que solo reserva "hoy", no deja volver atrás y trata un fallo de red como "el negocio no tiene servicios".** Ningún rediseño visual arregla eso si no se corrigen a la vez. Algunos de estos fallos nacen de mi propio 08c (los marco como tales).

### 1.1 Estructura de marca (transversal, 4 pasos)

| # | Hallazgo | Evidencia | Por qué importa a conversión |
|---|---|---|---|
| T1 | **La marca del negocio es casi invisible.** Logo de 44px y nombre a 16px semibold; el fondo es neutro. El color de marca solo aparece en el hairline de 3px, el CTA y los chips seleccionados. | `portal-header.tsx:30-38`, `layout.tsx:61` (`bg-surface`) | El lector llega desde un enlace del negocio y necesita reconocerlo en 2 segundos (08c §1, primera fila). Hoy la página se ve como una plantilla genérica con un nombre pequeño. Es la razón legítima del "quiero cambiarlo". |
| T2 | `secondaryColor` está en el DTO y **no se usa en ningún sitio del portal**. | `types/public.ts:39`; sin usos en `components/public/*` ni `layout.tsx` | Una segunda dimensión de marca gratis, sin endpoint ni migración. Ojo: `getAccessibleBrandColors` (`layout.tsx:50`) solo corrige el primario; usarlo exige la misma corrección de contraste. |
| T3 | **Todo el copy está hardcodeado en los componentes**, en español, con solo `{tenant.name}` interpolado. | `portal-header.tsx:41,50,53`; `step1-service.tsx:27,38,40`; `step3-contact.tsx:88,150,176,186,189,195,199`; `step4-confirmation.tsx:31-48` | Lectura literal de `/CLAUDE.md` §2 ("copys inyectados por config"): hoy ningún tenant puede cambiar una palabra. Centralizar el copy en un único diccionario con claves estables no requiere gate; permitir override **por tenant** sí (ver §6). |
| T4 | Sin metadatos de compartición. Como el portal circula por enlaces, la vista previa del enlace es el primer punto de contacto. | `layout.tsx:28-34` (solo `title`) | Un enlace sin nombre/logo/descripción en la vista previa parece spam. Se resuelve con datos que ya hay en el DTO (`name`, `logoUrl`), sin endpoint ni dependencia. |
| T5 | **Sin instrumentación**: no se puede saber en qué paso se cae la gente ni evaluar ningún rediseño. | 0 resultados de eventos en `apps/web` | Sin línea base, el rediseño se aprueba a ojo. Ver §5. |
| T6 | Duplicación de mensajes en la primera pantalla: promesa en trust bar **y** en H1; instrucción en el subtítulo del H1 **y** bajo el H2. | `portal-header.tsx:41` vs `:50`; `:53` vs `step1-service.tsx:40` | En un móvil, antes de la primera tarjeta hay logo, línea de confianza, hairline, H1 de hasta 4 líneas (nombre largo), subtítulo, H2 y otro subtítulo. **Estimación (verificar en dispositivo real, 360x640): la primera tarjeta queda en o bajo el pliegue.** |

### 1.2 Paso 1 — Servicio

| # | Hallazgo | Evidencia |
|---|---|---|
| S1 | **Un fallo de red se presenta como "el negocio no tiene servicios".** `.catch(() => setServices([]))` cae en el estado vacío y dice literalmente que el tenant "todavía no tiene servicios disponibles". Es una afirmación falsa sobre el negocio y un callejón sin salida sin botón de reintentar. | `page.tsx:78,85` -> `step1-service.tsx:23-32` |
| S2 | La frase "Se paga en el negocio, no aquí." se repite en **cada** tarjeta (5 servicios = 5 veces). Fue mi decisión en 08c (poner la garantía junto al precio) pero produce ruido y el ojo la aprende a ignorar. | `service-card.tsx:32` |
| S3 | "Elegir" es una falsa affordance de botón dentro de un botón; el conjunto funciona (toda la tarjeta es tap target, `:23-26`), pero el texto añade una línea de altura sin aportar. Menor. | `service-card.tsx:33` |
| S4 | Servicio con precio 0 se muestra "0,00 €" + "Se paga en el negocio": incoherente. Caso borde, no confirmado que exista en algún tenant. | `service-card.tsx:6-9,30` |
| S5 | El cliente elige servicio **antes** de saber si hay horarios hoy. Con `businessHours` en el DTO se puede saber en el paso 1 (con la duración mínima del catálogo) si ya no queda nada hoy, y decirlo antes de gastar un tap. | `business-hours.ts:57-85` |

### 1.3 Paso 2 — Horario

| # | Hallazgo | Evidencia |
|---|---|---|
| H1 | **El portal solo reserva para HOY y no lo dice.** El grid se calcula siempre contra el día actual; `slotToIsoStartTime` fija la fecha de hoy. Ningún texto, en ningún paso, contiene la palabra "hoy" ni una fecha. El backend **sí** acepta cualquier `startTime` futuro (solo rechaza pasado; `public-booking.rules.ts`, `public-booking.service.ts:88`). Es una limitación del front, no del sistema. Y 08c escribió `{{fecha}} a las {{hora}}`: la implementación perdió la fecha. | `business-hours.ts:9-11,62,89-94`; `step3-contact.tsx:94`; `step4-confirmation.tsx:39-41` |
| H2 | **Callejón sin salida nocturno.** Quien mira el portal por la tarde/noche para reservar "mañana" recibe "No hay horarios suficientes para este servicio hoy". Es el mayor sospechoso de pérdida silenciosa de conversión. Además ese texto único cubre tres causas distintas (cerrado hoy / ya pasó la última hora / el servicio no cabe) y para la primera y la segunda es inexacto. La nota de honestidad desaparece cuando el grid está vacío. | `time-slot-grid.tsx:25-31`; `step2-schedule.tsx:98` |
| H3 | **Sin botón "atrás" en el paso 2.** Solo se vuelve a 1 por el camino de error `NOT_FOUND`. Si el cliente eligió mal el servicio, no puede corregirlo. Y "Cambiar" en el paso 3 lleva **solo al paso 2**, pese a que su `aria-label` dice "Cambiar servicio y horario". No hay `pushState`/router: el botón atrás del móvil **saca al usuario del portal**. | `step2-schedule.tsx` (sin handler de retroceso); `page.tsx:223`; `step3-contact.tsx:99` |
| H4 | La etiqueta "Disponibilidad" encabeza los chips de `Resource`, y **elegir un chip no cambia el grid** (los horarios se calculan solo con `businessHours` + duración). El cliente que toca "otro Resource" esperando ver *sus* horas no ve nada distinto. Etiqueta engañosa; también viene de 08c. | `step2-schedule.tsx:42,60` |
| H5 | **Sesgo que infla los 409.** Sin tocar los chips, todos los clientes reservan `resources[0]`. Con varios `Resource`, dos personas a la misma hora chocan aunque haya otro libre. La tasa de `CONFLICT` puede estar artificialmente alta; es un hallazgo de producto para founder/CTO, no un problema de copy. | `page.tsx:98-99` |
| H6 | La nota de honestidad dice "Estos horarios están **libres** según el horario del negocio": "libres" sobreafirma; solo son horas dentro del horario. Además repite lo que ya dice el subtítulo (`:52`). | `step2-schedule.tsx:52,103-105` |
| H7 | Tocar una hora salta al paso 3 al instante: fricción mínima (bien), pero sin ningún resumen ni margen de corrección hasta el paso siguiente. Aceptable. | `page.tsx:110-114` |
| H8 | **Riesgo técnico (para CTO, fuera de copy):** día y hora se toman de la zona horaria del **dispositivo**, no de `tenant.timezone`. Un cliente con el móvil en otra zona ve horas equivocadas y envía un `startTime` desplazado. | `business-hours.ts:62,74,89-94` |

### 1.4 Paso 3 — Contacto

| # | Hallazgo | Evidencia |
|---|---|---|
| C1 | **Tres campos bajo el título "solo dos datos".** El email opcional (09b §0.2) se añadió con el mismo peso visual que los obligatorios (misma altura, mismo estilo). "(opcional)" lo salva, pero el título y el H1 prometen 2 datos y el formulario enseña 3. | `step3-contact.tsx:88,111-183` |
| C2 | **La frase de expectativa más importante del embudo es la más pequeña y va debajo del botón**: "Al enviarla, tu horario queda solicitado. {name} la confirmará después de revisarla." a 12px, gris. Es lo que evita que el cliente crea que ya está reservado. | `step3-contact.tsx:198-200` |
| C3 | Dos líneas grises seguidas de 13px (cuenta / privacidad) entre el último campo y el CTA, sin jerarquía. La de privacidad dice "Tu **número** solo lo verá…" y ahora también se recoge email. Pendiente de confirmación de Legal desde 08c §1 y 09b §7. | `step3-contact.tsx:185-190` |
| C4 | El resumen ("servicio · Resource · a las HH:mm") no incluye día (ver H1). | `step3-contact.tsx:91-95` |
| C5 | Validación del teléfono: solo "no vacío". Un teléfono mal tecleado genera un `PENDING` que el `Operator` no puede resolver: cae la métrica-guardarraíl. | `step3-contact.tsx:65,70` |
| C6 | Lo bueno, a conservar: CTA con verbo "solicitar", nombre de campo y `autoComplete`/`inputMode` correctos, error inline sin culpar. | `step3-contact.tsx:112-155,194-196` |

### 1.5 Paso 4 — Confirmación de envío

| # | Hallazgo | Evidencia |
|---|---|---|
| E1 | **Ignora el email.** Ahora existe aviso automático al cliente (Hito 9), pero la pantalla sigue diciendo solo "se pondrá en contacto contigo al {teléfono}". 09b §8 ya lo dejó pendiente. Al paso 4 solo le llega el teléfono. | `step4-confirmation.tsx:43-46`; `page.tsx:234-241` |
| E2 | Sin día en el cuerpo ("a las 18:30" ¿de qué día?). | `step4-confirmation.tsx:39-41` |
| E3 | El hairline llega al 100% en el paso 4: visualmente parece "completado", en tensión con el badge "Pendiente". El badge (ámbar, no verde ni marca) está bien resuelto. | `portal-header.tsx:79`; `status-badge.tsx` |
| E4 | Lo bueno, a conservar: titular "¡Solicitud enviada!", cero promesas de tiempo, cero CTA inventado, teléfono repetido como comprobación. | `step4-confirmation.tsx:30-48` |

### 1.6 Correcciones independientes de la dirección elegida

Estas no dependen de la dirección estética. Se recomienda ejecutarlas dentro del rediseño sea cual sea la elegida.

| Prioridad | Corrección | Toca | Gate |
|---|---|---|---|
| P0 | Decir "hoy" en todo lugar donde hay hora (H1) y separar los 3 estados vacíos (H2) | copy + lógica de presentación | Ninguno |
| P0 | Navegación atrás en cada paso + "Cambiar" que pueda volver al servicio (H3) | front | Ninguno |
| P0 | Error de red en servicios != "sin servicios" (S1) | front | Ninguno |
| P0 | Instrumentar eventos (T5) | ver §5 | **Requiere aprobación del founder (gate 4.4 si endpoint propio; 4.2 si SDK)**; hay alternativa sin gate en §5 |
| P1 | Frase de expectativa junto al CTA y legible (C2) | Diseño | Ninguno |
| P1 | Paso 4 con variante de email + día (E1, E2) | front (pasar `email` al paso 4) | Ninguno |
| P1 | Quitar duplicados de la primera pantalla (T6) | Diseño | Ninguno |
| P1 | Metadatos OG con `name`/`logoUrl` (T4) | `layout.tsx` | Ninguno |
| P2 | Selector de día (H1, opción completa) | front + decisión de producto; el backend ya acepta fechas futuras; requiere resolver H8 (zona horaria) | Ninguno del 4.x (sin endpoint/migración/dependencia si se usa `<input type="date">`), pero **decisión de founder/CTO** |
| P2 | Asignación de `Resource` que no sesgue a `resources[0]` (H5) | front | Ninguno; decisión de producto |

---

## 2. Tres direcciones

Las tres respetan el mismo esqueleto funcional (4 pasos, mismos endpoints, misma disciplina léxica) y difieren en **qué se dice primero, qué genera confianza y cuánto pesa el negocio en pantalla**. Ninguna asume nicho: el "tipo de negocio" se describe por comportamiento del cliente (frecuencia, conocimiento previo de la marca, tamaño del catálogo), no por sector.

### Dirección A — "Directo" (la acción primero)

- **Jerarquía de mensaje:** 1) lo que se puede elegir ya, 2) la promesa de esfuerzo mínimo en una línea, 3) el negocio como identificador discreto.
- **Prueba de confianza:** *de proceso*. Las garantías ("sin registro", "se paga en el negocio", "la comprobación real es al enviar") aparecen en el momento exacto de la duda, una vez cada una. Cero adorno.
- **Nombre y logo:** franja de identidad compacta y fija (logo ≤ 56px + nombre en una línea). Color de marca solo en lo interactivo y el estado seleccionado.
- **Personalidad visual:** funcional, densa, tipografía de utilidad, mucho aire alrededor del elemento tocable, movimiento mínimo. Se siente como una herramienta rápida.
- **Muestra de tono:** H1 *"Reserva en {tenant.name} con solo 2 datos: tu nombre y tu teléfono"* (el ganador de 08c, intacto). CTA *"Enviar solicitud de reserva"*.
- **Pros:** el menor tiempo hasta el primer toque; funciona con cualquier tenant aunque no aporte logo ni textos (`logoUrl` es nullable); se apoya en lo ya decidido; el menor riesgo de romper la disciplina léxica.
- **Contras:** es la dirección más parecida a lo que el founder ya probó, así que el "cambio visual" tiene que venir de jerarquía, presencia de marca y detalle de ejecución, no de una estructura nueva; transmite poca "personalidad" del negocio.
- **Encaja mejor en:** negocios cuyos clientes ya los conocen y llegan por un enlace propio; alta frecuencia de repetición; catálogo corto; decisión de bajo riesgo.

### Dirección B — "Anfitrión" (el negocio primero)

- **Jerarquía de mensaje:** 1) quién es el negocio y que esta es su página, 2) bienvenida en su voz, 3) la acción.
- **Prueba de confianza:** *de identidad y pertenencia*: "estás en la página oficial de {tenant.name}". Si el tenant aporta una frase propia o una prueba social (lo que 08c §6 ya dejó como oportunidad configurable), se muestra; si no, no se inventa nada.
- **Nombre y logo:** protagonistas: logo grande (con contenedor que tolere logos pequeños, no cuadrados o de baja resolución) y nombre como titular; color de marca en una franja o superficie amplia, con `secondaryColor` como segundo acento.
- **Personalidad visual:** editorial y cálida; tipografía con carácter; el peso visual lo lleva la marca del tenant y no la plataforma.
- **Muestra de tono:** H1 *"Bienvenido a {tenant.name}"* (titular #10 de la matriz de 08c) + línea del tenant `{tenant.tagline}` si existe; si no, *"Solicita tu reserva en unos segundos: solo tu nombre y tu teléfono."*
- **Pros:** la mayor diferenciación por tenant (encaja con la promesa de marca blanca y con el "quiero cambiarlo visualmente"); refuerza la confianza para un cliente nuevo.
- **Contras:** empuja los servicios bajo el pliegue en móvil (riesgo directo para la conversión); **degrada mal** si el tenant no tiene logo, tiene un logo pobre o un nombre largo; la línea propia del tenant exige un dato que hoy no llega al portal (`configJson` está excluido del DTO público a propósito: `public-tenant.controller.ts:11`) -> **requiere aprobación del founder (gate CLAUDE.md 4.4)**; una imagen de portada por tenant también sería un dato nuevo -> mismo gate.
- **Encaja mejor en:** negocios donde la identidad es parte del producto y llegan clientes nuevos desde descubrimiento (redes, buscador); ticket medio-alto; catálogo pequeño. Solo si el tenant aporta logo de calidad.

### Dirección C — "Guía" (el proceso primero)

- **Jerarquía de mensaje:** 1) qué va a pasar (3 pasos y qué ocurre después), 2) la pregunta de este paso en lenguaje natural, 3) el negocio.
- **Prueba de confianza:** *de transparencia*: un resumen persistente de "tu solicitud" que crece con cada paso, un contador visible ("Paso 2 de 3") y un bloque "Qué pasa después" desde el paso 1.
- **Nombre y logo:** franja fina persistente; el nombre aparece dentro de las preguntas ("¿Qué quieres reservar en {tenant.name}?").
- **Personalidad visual:** amable, explicativa, una pregunta grande por pantalla, ritmo pausado, iconografía de estado simple.
- **Muestra de tono:** H1 *"Solicita tu reserva en {tenant.name} en 3 pasos"*; H2 del paso 2 *"¿Cuándo te viene bien?"*.
- **Pros:** reduce la incertidumbre de quien no conoce el flujo; convierte la limitación "pendiente, sin confirmación inmediata" en algo explicado desde el principio; encaja con catálogos largos.
- **Contras:** más texto y más altura por pantalla (cada bloque explicativo compite con el CTA); percibido como más lento por el cliente recurrente; riesgo de tono paternalista; más superficie de copy que mantener y traducir. No hay datos que muestren que hoy el cliente se confunda: sería resolver un problema no medido.
- **Encaja mejor en:** clientes poco habituados a reservar online o que reservan por primera vez; catálogo largo o con varios `Resource`; decisión de alta consideración.

### Comparativa rápida

| Eje | A Directo | B Anfitrión | C Guía |
|---|---|---|---|
| Tiempo hasta el primer toque (heurística) | Mínimo | El más largo | Medio |
| Depende de datos que el tenant debe aportar | No | Sí (logo de calidad; tagline requiere gate) | No |
| Diferenciación visual entre tenants | Baja-media | Alta | Media |
| Riesgo léxico ("solicitar"/"confirmar") | Bajo | Bajo | Medio (más copy) |
| Cambio visible vs. el portal actual | Medio (jerarquía y marca) | Alto | Alto (estructura) |
| Requiere gate 4.x | No | Sí, para tagline/portada | No |

---

## 3. Recomendación

**Dirección A "Directo", con la presencia de marca subida un escalón (el dial de B, sin su coste) y dos préstamos de C.**

Por qué, en orden de peso:

1. **Es la que peor puede salir.** Marca blanca significa tenants con logos buenos y malos, con y sin textos propios. A es la única que se ve bien con `logoUrl = null` y sin ninguna configuración adicional; B depende de datos que hoy no llegan y de la calidad del logo de cada tenant. Como la marca blanca obliga a que el valor por defecto sea el seguro, el valor por defecto es A.
2. **Ataca el problema real, que no es el aspecto sino la pérdida.** Los fallos que más probablemente cuestan conversión (H1, H2, H3, S1) son de contenido y navegación; A los deja limpios sin añadir texto. C añadiría explicación a un embudo cuyo problema no está medido como confusión; B añadiría peso por encima del pliegue.
3. **Hereda lo ya validado.** Conserva el H1 ganador de 08c y toda su disciplina léxica; se mueve donde 08c prometió medir (visibilidad de paso, honestidad de disponibilidad).
4. **Entrega el "cambio visual" que el founder pide**, pero con criterio: (a) subir la presencia de marca de T1 (logo hasta 56px, nombre con peso de identidad, uso de `secondaryColor` con contraste corregido), (b) resolver el pliegue de T6 (una sola promesa, una sola instrucción), (c) hacer que el estado seleccionado y el CTA sean inequívocos con el color del tenant. Esa es la parte estética que firma Diseño.
5. **Préstamos de C, acotados:** el contador de paso *visible en texto* ("Paso 2 de 3"; era la hipótesis #3 de 08c §5, aún sin testear) y la línea "qué pasa después" **solo en el paso 3, junto al CTA** (no un bloque en el paso 1).
6. **Deja abierta a B como opción posterior, no como alternativa hoy:** si se aprueba exponer una porción de `configJson` al portal (gate 4.4), B pasa a ser un "preset" por tenant sobre el mismo esqueleto. Es una decisión de fase siguiente y del founder.

**Qué haría cambiar esta recomendación:** si el founder confirma que sus primeros tenants son negocios de identidad fuerte con clientes nuevos y logos de calidad, B con tagline opcional sería defendible, aceptando el coste de pliegue y el gate. Si los primeros datos muestran caída alta en el paso 2 o 3, C gana peso. Lo decidirá la instrumentación (§5), no la opinión.

---

## 4. Copy por paso — Dirección A recomendada

**Disciplina léxica (heredada, no negociable):** "solicitar/solicitud" = todo el pre-envío; "confirmar/confirmada" = solo lo que hace el `Operator` humano, siempre con el negocio como sujeto ("te confirmamos", "{tenant.name} la confirmará"). Prohibido antes del envío: "Reservar ahora", "Confirmar reserva", "Reserva confirmada/realizada", "¡Reservado!". Sin "cita", "profesional", "sala". Sin cifras de tiempo no medidas (ver R4). Cada cadena lleva **clave estable** para que Developers la aloje en un único diccionario por defecto (T3) y, si el founder aprueba el gate, cada tenant pueda sobrescribirla. `{{...}}` = dato dinámico real. "Cambio" = diferencia respecto al copy actual del repo.

**Promesa "solo 2 datos":** los 2 obligatorios son nombre y teléfono. El email es un tercer dato **opcional**, con el copy exacto de 09b §0.2, y nunca bloquea el envío.

**Honestidad de disponibilidad:** no hay endpoint de huecos libres. Los horarios son "dentro del horario del negocio"; la comprobación real ocurre al enviar. El copy nunca dice "libre", "disponible ahora" ni "quedan N".

**Día:** mientras el portal solo reserve hoy (H1), el copy lo dice ("hoy"). Si se construye el selector de día (P2), se usa la variante marcada *(con selector)*.

### Página / metadatos

| Clave | Texto | Cambio |
|---|---|---|
| `meta.title` | `Reserva en {{tenant.name}}` | Igual |
| `meta.description` / `og:description` | `Solicita tu reserva en {{tenant.name}} con solo tu nombre y tu teléfono. Sin registro.` | Nuevo (T4). Sin promesa de tiempo. |
| `og:title` / `og:image` | `{{tenant.name}}` / `{{tenant.logoUrl}}` (omitir si es null) | Nuevo; solo datos del DTO actual. |

### Cabecera persistente

| Clave | Texto | Cambio |
|---|---|---|
| `header.trustLine` (pasos 2-4) | `Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.` | Igual; **se oculta en el paso 1**, donde el H1 ya lo dice (T6). |
| `header.progressLabel` | `Paso {{n}} de 3` en los pasos 1-3; sin contador en el paso 4 | Nuevo. Cuenta 3 pasos (servicio, horario, datos); el paso 4 es el resultado y no se numera (E3). |

### Paso 1 — Servicio

| Clave | Texto | Cambio |
|---|---|---|
| `step1.h1` | `Reserva en {{tenant.name}} con solo 2 datos: tu nombre y tu teléfono` | Igual (08c ganador) |
| `step1.subtitle` | `Elige tu servicio y tu horario de hoy. Te confirmamos en cuanto lo revisemos.` | **Añade "de hoy"** (H1). *(con selector: volver al texto de 08c sin "de hoy".)* |
| `step1.listLabel` | `¿Qué quieres reservar?` | Igual, pero **sin** la línea `Elige un servicio para ver los horarios disponibles.` (duplicada con el subtítulo, T6) |
| `step1.payNote` | `Se paga en el negocio, no aquí.` | **Una sola vez, sobre la lista**, en lugar de en cada tarjeta (S2). Es una hipótesis a testear (§5, T-3); riesgo: que se pierda la garantía junto al precio. |
| `service.meta` | `{{durationMin}} min · {{price}} €` | Igual; si `price` es 0, mostrar solo `{{durationMin}} min` (S4). |
| `step1.emptyCatalog` | `{{tenant.name}} todavía no tiene servicios disponibles para reservar online.` / `Vuelve a intentarlo más tarde.` | Igual (08c), **solo cuando la carga fue correcta y devolvió 0** |
| `step1.loadError.title` | `No hemos podido cargar los servicios de {{tenant.name}}.` | **Nuevo (S1)** |
| `step1.loadError.body` | `Comprueba tu conexión e inténtalo de nuevo.` | Nuevo |
| `step1.loadError.action` | `Reintentar` | Nuevo |
| `step1.closedNow` *(aviso previo, S5)* | `Ya no quedan horarios para hoy. Vuelve a intentarlo mañana.` — o si el negocio no abre hoy: `{{tenant.name}} hoy está cerrado. Vuelve a intentarlo otro día.` | Nuevo; se muestra en el paso 1 en lugar de la lista cuando ningún servicio cabe hoy. |

### Paso 2 — Horario

| Clave | Texto | Cambio |
|---|---|---|
| `step2.h2` | `Elige tu horario de hoy` | Antes `Elige el horario que prefieras`. *(con selector: `Elige el día y el horario`.)* |
| `step2.subtitle` | `Comprobaremos que siga libre en el momento de enviar tu solicitud.` | Igual |
| `step2.dayLabel` | `Hoy, {{weekday}} {{day}} de {{month}}` | Nuevo; se formatea en la zona horaria del tenant (ver H8). |
| `step2.resourceLabel` | `¿Con quién o dónde?` | Antes `Disponibilidad` (H4). Etiqueta genérica y agnóstica; una etiqueta propia del tenant sería la solución limpia pero requiere exponer config (gate 4.4). |
| `step2.honestyNote` | `Estos horarios son los del horario del negocio. Al enviar tu solicitud comprobamos que siga libre; si alguien se adelanta, podrás elegir otro al momento.` | Sustituye `Estos horarios están libres según...` (H6). |
| `step2.back` | `Cambiar servicio` | Nuevo (H3) |
| `step2.empty.noFit` | `No hay horarios suficientes para este servicio hoy.` / `Prueba con un servicio más corto, o vuelve a intentarlo otro día.` | Igual (08c fast-follow) — **solo** cuando el servicio no cabe |
| `step2.empty.pastLast` | `Ya no quedan horarios para hoy.` / `Vuelve a intentarlo mañana.` | Nuevo (H2) |
| `step2.empty.closed` | `{{tenant.name}} hoy está cerrado.` / `Vuelve a intentarlo otro día.` | Nuevo (H2) |
| `step2.noResources` | `{{tenant.name}} no tiene opciones disponibles para reservar por ahora.` | Ajuste de `no tiene recursos disponibles` (evita la jerga interna "recursos") |
| `step2.conflict` | Sin cambios: `Justo se han adelantado.` / `Alguien ha reservado este horario segundos antes que tú. Elige otro y sigue tu solicitud — no se ha perdido nada de lo demás.` / botón `Elegir otro horario` | Igual (08c §3) |

### Paso 3 — Contacto

| Clave | Texto | Cambio |
|---|---|---|
| `step3.h2` | `Casi listo — solo dos datos` | Igual |
| `step3.summary` | `{{service.name}} · {{resource.name}} · hoy a las {{hora}}` (`Resource` solo si hay más de uno) | **Añade "hoy"** (C4) |
| `step3.change` | `Cambiar` -> vuelve al paso 2; añadir `Cambiar servicio` que vuelve al paso 1 | Ajuste (H3) |
| `step3.name.label` | `Tu nombre` | Igual |
| `step3.phone.label` / `.hint` | `Tu teléfono` / `Te contactaremos a este número si el negocio necesita confirmar algo contigo.` | Igual |
| `step3.phone.softError` (aviso, no bloquea) | `Revisa tu teléfono: parece incompleto.` | Nuevo (C5). Nunca bloquea. El umbral de "incompleto" lo fija Dev. |
| `step3.email.label` / `.hint` | `Tu email (opcional)` / `Te avisamos por aquí en cuanto {{tenant.name}} confirme o no pueda con tu horario.` | **Igual, palabra por palabra (09b §0.2)** |
| `step3.email.error` | `Revisa tu email (por ejemplo, nombre@correo.com) o déjalo en blanco.` | Igual |
| `step3.noAccount` | `No necesitas crear ninguna cuenta. Tu teléfono es cómo {{tenant.name}} te identifica.` | Igual |
| `step3.privacy` | `Tus datos solo los verá {{tenant.name}} para gestionar tu reserva.` | **Propuesta: ampliar de "Tu número" a "Tus datos"** porque ahora se recoge email. **Pendiente de revisión de Legal** (arrastrado de 08c y 09b). Hasta entonces, mantener el texto actual. |
| `step3.expectation` | `Al enviarla, tu horario queda solicitado. {{tenant.name}} la confirmará después de revisarla.` | **Mismo texto, nueva posición: junto al CTA y legible** (C2). Ver §6. |
| `step3.cta` | `Enviar solicitud de reserva` | Igual |
| `step3.cta.loading` | `Enviando…` | Igual |

Errores de envío (`PENDING_LIMIT_REACHED`, `DAILY_LIMIT_REACHED`, `RATE_LIMITED`, `VALIDATION_ERROR`, `NOT_FOUND`, red/5xx): **sin cambios** respecto a `lib/booking-error-copy.ts` y 08c §3. Se sigue mapeando por `error.code`, nunca `error.message`.

### Paso 4 — Confirmación de envío

| Clave | Texto | Cambio |
|---|---|---|
| `step4.h2` | `¡Solicitud enviada!` | Igual |
| `step4.badge` | `Pendiente de confirmación` (ámbar, ni verde ni marca ni rojo) | Igual |
| `step4.body` | `{{tenant.name}} ha recibido tu solicitud para {{service.name}}{{ · resource.name}} hoy a las {{hora}}.` | **Añade "hoy"** (E2) |
| `step4.contact` | `Un responsable del negocio la revisará y se pondrá en contacto contigo al {{phoneNumber}} en cuanto quede confirmada.` | Igual |
| `step4.emailLine` *(solo si el cliente dio email)* | `También te avisaremos por email a {{email}}.` | **Nuevo (E1).** Requiere pasar `email` al paso 4. Verbo "avisaremos", nunca "confirmaremos" (09b §0.2). No promete plazo. |
| `step4.noAction` | `No hace falta que hagas nada más por ahora.` | Igual |

Variante *(con selector de día)*: sustituir "hoy" por `el {{weekday}} {{day}} de {{month}}` en `step3.summary` y `step4.body`.

---

## 5. Métricas a vigilar

### 5.1 Qué medir

**Primaria:** conversión = `booking_submit_success` ÷ `portal_view`, por tenant y agregada.
**Guardarraíl:** % de `PENDING` que el `Operator` confirma (calculable hoy con datos de `Booking`, sin instrumentación nueva).

Eventos de 08c §5 (siguen vigentes, sin PII: solo `tenantSlug`, `error.code`, booleanos): `portal_view`, `service_selected`, `slot_selected`, `booking_submit_attempt`, `booking_submit_success`, `booking_submit_error`. **Añadidos por este rediseño:**

| Evento / métrica | Para qué |
|---|---|
| `step_view` (`step`) y `step_back` (`from`,`to`) | Medir el efecto de la navegación atrás (H3) y la caída paso a paso. |
| `empty_grid_view` (`reason`: `closed`/`pastLast`/`noFit`) y `catalog_load_error` | Cuantificar los callejones H2 y S1. Si `pastLast`+`closed` pesan mucho, el selector de día (P2) sube de prioridad con datos. |
| `email_provided` (booleano, **nunca** el valor) | Medir el coste/beneficio de la visibilidad del campo email y su relación con la conversión. |
| `field_error` (`field`: nombre/teléfono/email) | Fricción de formulario (C5). |
| `time_to_submit` (segundos entre `portal_view` y `booking_submit_attempt`) | Es lo único que permite **verificar o retirar** la frase "menos de un minuto" de 09b (ver R4). |
| Tasa de `CONFLICT` segmentada por nº de `Resource` | Validar H5. |
| Tasa `PENDING`->`CONFIRMED`/`CANCELLED` y % de solicitudes sin respuesta del `Operator` | Guardarraíl de negocio. |

### 5.2 Cómo medir (y las restricciones que impone el 4.x)

- **Hoy no hay instrumentación ni línea base.** Sin línea base, "el rediseño mejora" no se puede afirmar; solo "no empeora" con datos posteriores.
- **Vía sin gate (proxy, a verificar):** las visitas a `GET /api/public/tenants/:slug`, los `POST .../bookings` y sus códigos de respuesta, si el backend los registra en logs de acceso. Dan `portal_view` aproximado, intentos, éxitos y errores por código; **no** dan caída paso 1->2->3 ni ningún evento de cliente. No he verificado si esos logs existen.
- **Vía completa:** eventos de cliente. Un endpoint de eventos propio = nuevo endpoint público -> **requiere aprobación del founder (gate CLAUDE.md 4.4)**, con revisión de privacidad. Un SDK de analítica de terceros = nueva dependencia -> **requiere aprobación del founder (gate CLAUDE.md 4.2)** + Legal (banner de consentimiento, si aplica). Recomendación: decidir esto **antes** de construir el rediseño, para capturar aunque sea unas semanas de línea base del portal actual.
- **Cómo comparar:** con poco tráfico por tenant, un A/B por tenant no será legible; agregar entre tenants, o comparar antes/después aceptando el sesgo de estacionalidad y de mezcla de tráfico. El umbral de "revertir" (caída de conversión o de `PENDING`->`CONFIRMED`) **lo fija el founder cuando exista la línea base**; no lo invento.

### 5.3 Hipótesis a testear (ICE a ciegas, a recalibrar; 1-10)

| # | Hipótesis | I | C | F | ICE |
|---|---|---|---|---|---|
| T-1 | Decir "hoy" y separar los vacíos (H1/H2) reduce el abandono en el paso 2 frente al mensaje único actual. | 8 | 6 | 9 | 432 |
| T-2 | Botón atrás + "Cambiar servicio" (H3) reduce el abandono tras una elección errónea y el abandono por botón atrás del navegador. | 6 | 6 | 8 | 288 |
| T-3 | `payNote` una sola vez sobre la lista (vs. en cada tarjeta) no reduce la conversión y despeja la primera pantalla. | 5 | 4 | 9 | 180 |
| T-4 | Email colapsado tras un enlace "Añadir email" (formulario visible = 2 campos) sube la conversión a costa de menos emails capturados. Sube o baja el guardarraíl según cuántos avisos automáticos se pierdan. | 6 | 4 | 7 | 168 |
| T-5 | Contador visible "Paso 2 de 3" reduce el abandono en el paso 2 (hipótesis #3 de 08c, aún sin probar). | 5 | 5 | 8 | 200 |
| T-6 | Aviso temprano en el paso 1 cuando no cabe nada hoy (S5) evita taps inútiles y salidas frustradas. | 5 | 5 | 6 | 150 |

---

## 6. Recursos configurables por Tenant, y gates

| Elemento | ¿Sale hoy de la config del Tenant? | Notas |
|---|---|---|
| Nombre, `logoUrl`, `primaryColor`, `secondaryColor`, zona horaria, horario | **Sí** (DTO actual) | `secondaryColor` está sin usar (T2). Contraste: mismo tratamiento WCAG que el primario. |
| Diccionario de copy por defecto (claves de §4) | Interno al código, en un solo fichero | Centralizarlo no requiere gate. |
| Override de copy por tenant (tagline, etiqueta de `Resource`, línea de prueba social) | **No** — `configJson` se excluye a propósito del DTO público | **Requiere aprobación del founder (gate CLAUDE.md 4.4)** al exponer una porción acotada (lista blanca de claves). Sin migración (la columna ya existe). Necesita además UI de Settings para editarlo. No se recomienda inventar contenido si el tenant no lo aporta. |
| Imagen de portada por tenant (Dirección B) | **No** | Dato y almacenamiento nuevos: **requiere aprobación del founder (gates 4.1 y/o 4.4 según diseño)**. |
| Selector de día | Sí (usa `businessHours` del DTO y el backend ya admite fechas futuras) | Sin gate del 4.x; decisión de producto y resolver H8. |

---

## 7. Riesgos

- **R1 — Rediseño sin línea base.** Se puede lanzar un portal más bonito que convierta peor sin saberlo (T5). Mitigación: decidir instrumentación antes de construir (§5.2).
- **R2 — Pliegue en móvil.** Cualquier aumento de presencia de marca compite con la lista. Mitigación: criterio no negociable #5 de §8, medible.
- **R3 — Tenants con activos pobres** (sin logo, logo de baja resolución/no cuadrado, color de marca de bajo contraste, nombre de 60+ caracteres). Mitigación: diseñar primero el peor caso.
- **R4 — Claims de tiempo sin medir.** 09b usa "Sigue tardando menos de un minuto" en el email de rechazo y 08c/09b lo usaron como opción de titular. No hay ningún dato que lo respalde; no se usa en el copy de este documento. Cuando `time_to_submit` exista, se verifica o se retira.
- **R5 — Solo "hoy" es una limitación de producto, no de copy.** Decirlo con honestidad (P0) es correcto pero puede bajar la conversión aparente (se ve la limitación). Es preferible a la sorpresa en el paso 4. La solución de fondo es el selector de día (P2), que además agrava la brecha de disponibilidad (más tiempo entre ver el hueco y que el `Operator` revise) y debe mirarse junto con H8.
- **R6 — Zona horaria (H8)** y **sesgo `resources[0]` (H5)**: hallazgos de producto para founder/CTO; ninguno se resuelve con copy.
- **R7 — Revisión humana pendiente:** (a) Legal: `step3.privacy` ampliado a "Tus datos" y el uso del email; (b) founder/CX: tono de `step2.empty.*`; (c) entregabilidad del aviso por email: puede caer en spam; `step4.emailLine` no promete entrega, solo intención.
- **R8 — Marca blanca:** ningún elemento visible puede mostrar "Core Reservas" (08d §0). Los avisos legales van en metadatos.

---

## 8. Puntos que Diseño debe respetar (lo no negociable desde conversión)

1. **Léxico:** "solicitar" en todo el pre-envío; "confirmar" solo como acción del negocio. Ningún botón, título ni etiqueta dice "Reservar ahora" ni "Confirmar reserva" antes del envío.
2. **Promesa "solo 2 datos":** dos campos obligatorios (nombre, teléfono); el email es opcional, visualmente subordinado, nunca marcado como obligatorio y nunca bloquea el envío. El campo email conserva el copy exacto de 09b §0.2.
3. **El estado "pendiente" jamás es verde, jamás usa el color de marca del tenant y jamás es rojo** (08d §1.3, sigue vigente). El progreso no debe sugerir "completado" en el paso 4.
4. **La frase de expectativa** ("tu horario queda solicitado; {tenant.name} la confirmará…") va **junto al CTA** y con tamaño de lectura normal, no como pie de 12px gris.
5. **La primera tarjeta de servicio debe empezar dentro del primer viewport móvil** (referencia 360x640) incluso con un nombre de tenant de 60+ caracteres. Máximo un mensaje de promesa y una línea de instrucción por encima de la lista. Se verifica con captura real, no a ojo.
6. **Navegación atrás en cada paso sin perder datos ya escritos**, incluida la vuelta al servicio desde los pasos 2 y 3. Diseño ha de dejar sitio visible al control.
7. **Toda hora mostrada lleva su día** ("hoy" o la fecha) en los pasos 2, 3 y 4.
8. **Ningún estado vacío o de error es un callejón:** cada uno explica la causa real (cerrado / ya pasó / no cabe / error de red) y ofrece una acción cuando existe; el error de red nunca se disfraza de "sin servicios".
9. **Todo color, logo y texto de marca viene del `Tenant` por tokens** (`--brand-primary`, `--brand-on-primary`, y `secondaryColor` con corrección de contraste). Ningún hex nuevo. Estado seleccionado y foco nunca solo por color (el check de `time-slot-grid.tsx:54` es el patrón).
10. **Resiliencia de marca:** sin logo, con logo pobre, no cuadrado o con fondo transparente, y con nombres largos, la pantalla sigue siendo buena. El logo reserva su espacio (sin saltos de layout) y no es el elemento que determina la carga del contenido principal.
11. **Sin urgencia ni prueba social fabricada:** nada de "quedan 2 huecos", contadores, estrellas ni testimonios. Solo prueba social que el tenant aporte por config (gate 4.4).
12. **Objetivos táctiles de 44px** y distancias anti-error (08d §1.2); ninguna información depende del hover.
13. **Sin dependencias nuevas** (fuentes, animación, iconos, carrusel) sin pasar por **aprobación del founder (gate CLAUDE.md 4.2)**; movimiento sutil y con `prefers-reduced-motion` respetado; nada que retrase que el CTA sea utilizable.
14. **El copy no se incrusta en los componentes:** vive en el diccionario con las claves de §4, para que un override por tenant sea posible sin rediseño.
15. **Cero endpoints públicos nuevos, migraciones ni cambios de auth** por causa del diseño. Cualquier propuesta visual que los necesite (portada por tenant, tagline) se marca como gate y se presenta como opcional.

---

## 9. Conflictos con el documento de Diseño

Al cerrar este documento, `docs/hitos/10a_portal_redesign_design.md` **todavía no existe**, así que no hay conflictos reales que señalar. Puntos donde es previsible que haya tensión y que conviene contrastar cuando llegue: (1) presencia de marca vs. pliegue (§8.5); (2) si propone una portada, tagline o etiqueta de `Resource` por tenant (gate); (3) si propone animación/fuentes/iconos (gate 4.2); (4) si mueve la frase de expectativa a un pie o a segundo plano (§8.4); (5) si oculta o quita el contador o la navegación atrás por "limpieza" (§8.6).

---

## Checklist de calidad

- [x] Métrica única y guardarraíl definidos; lector nombrado con su creencia de partida (§0).
- [x] Toda afirmación de auditoría cita archivo y línea del repo actual (§1).
- [x] Tres direcciones distintas por jerarquía, prueba de confianza y tratamiento de nombre/logo, sin asumir nicho (§2).
- [x] Una sola recomendación argumentada, con qué la haría cambiar (§3).
- [x] Copy completo por paso con claves estables, respetando "solicitar/confirmar", "solo 2 datos" y la honestidad de disponibilidad (§4).
- [x] Sin cifras de conversión inventadas; los criterios heurísticos están señalados como tales (§0, §5, §8.5).
- [x] Todo lo que exige endpoint público, migración o dependencia va marcado con su gate 4.x (§1.6, §2-B, §5.2, §6, §8.13).
- [x] Terminología agnóstica (Tenant/User/Resource/Service/Booking) en todo el copy.
