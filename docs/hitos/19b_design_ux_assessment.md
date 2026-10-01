# Hito 19b — Diseño: evaluación honesta de madurez visual y recomendación de dirección

**Autor:** VP de Diseño, Task Force Core Reservas. **Tarea del tracker:** `hito19-design-ux-assessment`
(ya registrada e `in_progress` por el CEO; esta pieza entrega el memo, el CEO hace `task submit`/`review`).

**Encargo:** el founder pidió al CEO convocar a todo el taskforce para un estudio completo del estado
actual y una recomendación de dirección — ¿producción, bot de WhatsApp, u otra cosa? Esta es la pieza de
Diseño: madurez visual real tras Hitos 16-18 frente al mandato Stripe/Linear/Awwwards, qué exigiría cada
camino desde la experiencia de cliente, y una recomendación razonada.

**Metodología — con la app corriendo, no solo con el código.** A diferencia de una lectura de componentes,
esta evaluación levantó el sistema real: `docker compose` (Postgres ya estaba arrancado y sano),
`npm run dev:server` + `npm run dev:client` contra el `.env` real del repo, un tenant nuevo creado vía
`POST /api/tenants` (`h19-design-review`, "Estudio Nórdico Wellness Spa", `primaryColor #1D4ED8`, EUR,
horario real), un `Operator` sembrado (`seed:operator`), 2 `Service`s y 2 `Resource`s reales (uno con un
nombre deliberadamente largo, "Ingrid Solberg-Fernandez de la Torre", para estresar el mismo tipo de caso
límite que `10a`/`18c` ya usaban). Playwright se instaló FUERA del repo (`/tmp/h19-design-pw`, nunca en
`package.json`, mismo patrón que todas las verificaciones de Developers en Hitos 17-18) y navegó la app real
con sesión real (login por formulario, no cookie inyectada): dashboard en los 3 Moods, `/resources`,
`/services`, `/finanzas`, el selector de Mood de `/settings`, y el portal público en 3 anchos (375px móvil,
1200px escritorio "intermedio", 1600px escritorio ancho con split-screen). Capturas conservadas fuera del
repo en `/tmp/h19-shots/*.png`. Los servidores se detuvieron y el cerrojo `/tmp/alpha-web.lock` se liberó al
terminar; Postgres se dejó corriendo (no lo arranqué yo, no lo paro); el tenant de prueba no se borró (borrar
datos reales requiere aprobación explícita, gate 1 del `CLAUDE.md` raíz, y no hacía falta para este memo).

**Fuentes leídas íntegras:** `/CLAUDE.md` raíz, `docs/hitos/16a_design_blueprint.md`,
`docs/hitos/17b_moods_engine_dashboard.md`, `docs/hitos/17d_hotfix_visual_bugs.md`,
`docs/hitos/18a_fonts_selection.md`, `docs/hitos/18b_fonts_selfhost.md`, `docs/hitos/18c_portal_splitscreen.md`,
`docs/hitos/18d_fase3_crossbrowser_a11y.md`, `apps/web/CLAUDE.md` (íntegro, 700 líneas),
`docs/hitos/CEO-decision-proximo-hito.md`, `docs/hitos/cto-memo-hito19-direccion-estrategica.md`,
`docs/hitos/19c_marketing_gtm_assessment.md` (para no repetir hallazgos ya cerrados por otro departamento),
además de los componentes/estilos reales citados inline (`app/(dashboard)/resources/page.tsx`,
`app/(dashboard)/settings/page.tsx`).

---

## 1. Madurez visual real tras Hitos 16-18, frente al mandato Stripe/Linear/Awwwards

**Veredicto en una frase: el mandato se cumplió de verdad en la única superficie que ve el cliente final del
tenant — el portal en escritorio ancho — y se cumplió solo a medias, de forma frágil, en la superficie que
ve el operador cada día. El founder pidió competir estéticamente; hoy el sistema compite en una pantalla de
cada cuatro o cinco que existen.**

### 1.1 Lo que sí es real — verificado con mis propios ojos, no solo leído en un informe de cierre

- **El split-screen del portal (`/tmp/h19-shots/10-portal-wide-splitscreen.png`, 1600px) es la pieza más
  lograda de todo el sistema, y la única que honestamente compite con Awwwards.** El panel tipográfico
  izquierdo — el nombre del tenant a gran escala, teñido con el azul de marca real, sin foto (el caso por
  defecto de casi todo tenant hoy) — no se ve como un "hueco vacío" ni como un degradado genérico: se ve como
  una decisión. El recibo de la derecha ("TU SOLICITUD", en una tipografía mono ligeramente distinta que le
  da textura sin romper la jerarquía) es el mismo componente probado desde `10a`, y funciona. Esta pantalla,
  vista en vivo, es la evidencia de que el equipo SABE ejecutar la ambición del mandato cuando se lo propone.
- **El motor de Moods cambia tipografía de verdad, no solo en la documentación.** El selector de
  `/settings` (`/tmp/h19-shots/06b-settings-artesanal.png`) hace la diferencia obvia a simple vista sin
  cambiar de tenant: "Reservas" en un sans limpio (Contemporáneo) contra "RESERVAS" en mayúsculas
  monoespaciadas en negrita real, no negrita sintética (Artesanal). Esto confirma lo que `18b` reportó con
  `getComputedStyle` — no es un placeholder.
- **`/finanzas` es la pantalla del Dashboard que mejor aplica el propio principio de `16a`** ("el tamaño de
  la celda es la jerarquía"): la proyección de ingresos ocupa una celda ancha de 2 columnas, la matriz de
  servicio y las alertas de churn ocupan la fila siguiente a 2 columnas cada una — con datos reales (aunque
  fueran ceros en mi verificación, por ser un tenant nuevo) esto SE LEE distinto a una tabla, incluso a
  tamaño de captura reducido.

### 1.2 Lo que sigue leyéndose como "software utilitario" — con evidencia, no impresión

1. **El panel principal del Dashboard — lo primero que ve el operador cada día que abre sesión — pierde casi
   toda su jerarquía en el estado que, estadísticamente, va a ver con más frecuencia: el día sin reservas.**
   Comparé en vivo `/tmp/h19-shots/01-dashboard-contemporaneo.png` contra
   `/tmp/h19-shots/07b-dashboard-artesanal.png` (mismo tenant, mismo día, 0 reservas): son, a golpe de
   vista, la misma pantalla. La celda "hero" (`tone="hero"`, `sm:col-span-2 sm:row-span-2`,
   `app/(dashboard)/page.tsx`) es apenas más alta que las dos celdas secundarias, y la esquina asimétrica que
   `17b` documenta como "la ÚNICA celda con la esquina asimétrica de artesanal en producción" —el único gesto
   de identidad que ese Mood tiene— es, en la práctica, invisible a escala normal cuando el contenido de la
   celda es un solo carácter ("0"). El principio "el estado vacío es una celda de pleno derecho" (`16a` §3.2)
   se cumplió literalmente (el hueco ocupa su sitio, no colapsa) pero no se cumplió en espíritu: una caja
   grande con un "0" dentro no comunica más jerarquía que una caja pequeña con un "0" dentro. Y el estado
   vacío no es un caso raro para este producto — es el estado de Día 1 de cada tenant nuevo, el que un
   founder enseñará primero en cualquier demo de venta.
2. **`/resources` perdió su única idea distintiva por una decisión del propio founder, y nadie ha vuelto a
   mirarlo desde entonces.** `docs/hitos/17d_hotfix_visual_bugs.md` (FIX 3) documenta con toda honestidad que
   el `InitialsAvatar` SÍ estaba en el Blueprint aprobado y SÍ se implementó bien — el founder, viéndolo en
   vivo, decidió recortarlo a solo `/clients`. El resultado, que verifiqué en pantalla
   (`/tmp/h19-shots/02-resources-contemporaneo.png`): tarjetas con borde de 1px, un nombre en texto plano y
   dos botones — visualmente, es casi el mismo átomo "rectángulo con borde" que `16a` §0 señaló como la firma
   de "utilitario" en el informe original. La rejilla Bento sobrevive arquitectónicamente (2-3 columnas en
   vez de tabla), pero sin ningún elemento de identidad dentro de la celda, una rejilla de rectángulos vacíos
   no se lee como más cuidada que una tabla — en todo caso, para una lista corta, se lee con MÁS aire muerto.
   Es una inconsistencia real y visible: `/clients` (misma app, un clic al lado) sigue llevando el avatar;
   `/resources` no. Un operador que navegue entre ambas pantallas lo va a notar.
3. **Existe una franja de escritorio, 1024–1439px, que nadie ha diseñado ni ha declarado explícitamente como
   aceptable.** Verifiqué en vivo a 1200px (`/tmp/h19-shots/11-portal-1200-nosplit.png`): el portal sigue
   siendo el contenedor centrado de 960px de `10a`, sin cambios — pero ahora sentado dentro de un viewport
   bastante más ancho, con un margen vacío asimétrico a la derecha que antes, con un viewport más estrecho,
   no existía de forma tan visible. `16b` (citado en `18c` §1) obligó a elegir entre "mínimo duro de 960px" y
   "subir el breakpoint por encima de 1280px" — `18c` hizo ambas cosas a la vez, correctamente, pero eso
   significa que TODO el rango 1024-1439px (que incluye la mayoría de portátiles reales: MacBook 13" a
   1280 lógicos, 1366×768, el panel más común de Windows) se quedó exactamente en el estado "3/10 escritorio"
   que `16a` §1.1 le dio al sistema ANTES de este trabajo. El split-screen resolvió el caso más ancho y más
   visible en una demo de escritorio grande; dejó sin tocar el caso más común en la práctica.
4. **El propio Dashboard de `/settings` desinforma al operador sobre una función que ya funciona.** Verificado
   leyendo el código real (`apps/web/app/(dashboard)/settings/page.tsx:329`): el campo "Imagen de portada"
   sigue mostrando el texto "Aún no se usa en el portal público de reservas — se guarda para uso futuro" pese
   a que `docs/hitos/18c_portal_splitscreen.md` §9 cerró ese bloqueo explícitamente hace apenas un día de
   trabajo del proyecto — la imagen de portada YA se sirve en el portal público real. Es un detalle pequeño,
   pero es exactamente el tipo de costura entre hitos que nadie audita al cerrar cada uno por separado: el
   operador que suba una foto hoy leerá, en la misma pantalla, que su foto "no sirve todavía" cuando sí sirve.
5. **El sistema de Moods no tiene, hoy, ninguna superficie donde lo vea el cliente final del tenant — la
   persona que Marketing necesita convencer.** Confirmado leyendo `apps/web/CLAUDE.md` (sección Moods,
   Hito 17a: `data-mood` deliberadamente nunca en `<html>`) y `18c` §6 ("NO verificado... los 3 Moods
   visualmente en el portal — confirmado explícitamente que no aplica hoy"): un tenant "Artesanal" y un
   tenant "Contemporáneo" envían al cliente el mismo portal, pixel por pixel, salvo el color de marca. El
   pitch de venta que `16a` §6.2 proponía ("tu reserva se ve como tu negocio, no como un formulario") no es
   cierto todavía para la única persona fuera de la empresa que interactúa con el producto: hoy Moods es una
   función interna, del panel del operador, invisible para el cliente que reserva.
6. **El chrome que envuelve cada pantalla —sidebar, cabecera— sigue siendo exactamente lo que `16a` describió
   como "funcionalmente perfecto, estéticamente idéntico a cualquier admin panel generado por un CLI".**
   Verificado en las 6 capturas del Dashboard: una lista de enlaces de texto, sin ninguna jerarquía entre
   "Panel" y "Ajustes", sin cambios de Hitos 16-18 más allá de que ahora los tiempos de hover/colapso vienen
   del token de movimiento del Mood en vez de un `duration-150` fijo — un cambio invisible a simple vista. Es
   la única superficie que está en pantalla el 100% del tiempo que un operador usa el producto, y no ha
   recibido ni una fracción del trabajo que sí recibió el portal.

### 1.3 Por qué la brecha entre "portal" y "dashboard" es la conclusión más importante de esta sección

No es casualidad que la pieza mejor ejecutada (el split-screen) sea también la más visible desde fuera de la
empresa (un cliente potencial, un jurado de Awwwards, un inversor viendo una demo) y la peor ejecutada
(el panel principal en su estado vacío, `/resources` sin avatar, el sidebar) sea la que solo ve el equipo
interno del tenant, día tras día. El mandato del founder decía "competir estéticamente" sin especificar con
quién — y el trabajo de Hitos 16-18, razonablemente, fue directo a la superficie con más impacto de
percepción por hora invertida. Eso fue una elección de producto defendible, no un error. Pero significa que
"¿se cumplió el mandato?" tiene dos respuestas distintas según qué pantalla se mire, y el founder merece
saber cuál es cuál antes de decidir el siguiente paso.

---

## 2. WhatsApp bot vs. producción del Dashboard/Portal — qué exige cada uno desde diseño

### 2.1 Qué exigiría la experiencia de diseño del bot de WhatsApp

- **Continuidad de marca sin CSS es, literalmente, un problema distinto — no una versión reducida del mismo
  problema.** Todo lo construido en Hitos 17-18 (radios, espaciado, tipografía real autohospedada, esquina
  asimétrica, timing de movimiento) es infraestructura de tokens CSS. Ninguno de esos tokens tiene un
  equivalente en un hilo de WhatsApp: no hay radio de esquina, no hay familia tipográfica elegible, no hay
  color de burbuja personalizable por la plataforma. Un tenant "Artesanal" y uno "Contemporáneo" enviarían,
  hoy, mensajes de WhatsApp idénticos byte a byte si el bot existiera — el Mood, tal y como está construido,
  no tiene ningún camino de traducción a este canal. Lo único que SÍ sobrevive intacto es la foto de perfil y
  el nombre visible del número de WhatsApp Business (gestionados por Meta, fuera de este sistema) — el
  equivalente exacto al problema del logo de baja resolución que `16a`/`18c` ya resolvieron con disciplina
  para el portal (nunca escalar por encima de la resolución nativa) merecería la misma disciplina aquí.
- **Lo único de "diseño" que SÍ es 100% portable hoy, sin rehacer nada, es la voz.** `apps/web/lib/public-copy.ts`
  y su disciplina léxica (terminología agnóstica de nicho, "solicitar" nunca "reservar/confirmar" antes de
  tiempo, tests léxicos automatizados, `UNSIGNED_COPY_KEYS` para lo que aún no tiene firma de Marketing) es
  exactamente la pieza que un bot conversacional necesitaría como base de sus plantillas de mensaje. Es la
  única inversión de "sistema de diseño" de este proyecto que no depende de una superficie visual — vale la
  pena protegerla como el activo que se reutiliza primero, en vez de reinventar un tono de voz para el bot
  desde cero.
- **El embudo de 4 pasos actual encaja mejor de lo esperado en la naturaleza de un chat — con un límite real
  que hoy no existe en la web.** Una conversación es, por construcción, una pregunta a la vez — el mismo
  principio de revelación progresiva que ya rige el portal. Pero `TimeSlotGrid` muestra hasta 4 columnas de
  huecos simultáneamente; el equivalente de WhatsApp (mensajes de lista, tope de ~10 filas, o botones de
  respuesta rápida, tope de 3) obliga a paginar o a resumir — una decisión de UX de contenido, no de
  componente, que nadie ha tomado todavía porque nunca hizo falta con una rejilla.
- **El texto libre reabre exactamente la regla que hoy la UI visual nunca dispara.** `CLAUDE.md` §3 exige
  fallback a humano tras 2 fallos de comprensión — una rejilla de horarios o un menú desplegable no puede
  "no entenderse"; un mensaje de texto libre sí. Diseñar esa conversación (qué se le dice al cliente en el
  primer fallo, qué se le dice en el segundo, cómo se anuncia la pausa) es trabajo de copy/voz real y nuevo,
  no una adaptación de lo que ya existe.
- **Esto no es una tarea de Diseño hoy — es una tarea de arquitectura que Diseño no puede adelantar.** El
  memo del CTO (`cto-memo-hito19-direccion-estrategica.md`) confirma, leyendo el backend real, que no existe
  ningún estado de conversación persistente (`apps/api/src` es 100% stateless entre requests) — sin esa pieza,
  cualquier maqueta de conversación de Diseño sería una ficción sin sistema debajo. No tiene sentido invertir
  en tokens de voz-por-Mood o en maquetas de flujo antes de que esa pieza de infraestructura exista.

### 2.2 Qué le falta al Dashboard/Portal actual para producción real, desde diseño

- **Estados de error reales bajo carga — no verificados en ningún hito, ni siquiera con datos falsos.** Toda
  la verificación visual de Hitos 17-18 (incluida la mía, hoy) se hizo contra datasets limpios: 0 reservas, o
  un puñado de tenants de prueba con 1-2 `Resource`s/`Service`s cada uno. Nadie ha visto, en pantalla, cómo
  se comporta la celda "hero" del panel principal si el `PATCH` de una transición falla a mitad de una
  interacción real, ni cómo se ve `/resources` con 41+ tarjetas (el límite exacto donde `MAX_ANIMATED_CARDS`
  desactiva la animación — documentado como número, nunca capturado en pantalla), ni cómo se ve la matriz de
  servicios de `/finanzas` con 20+ filas reales. El sistema de Moods se verificó contra 2-9 colores de marca
  extremos (disciplina real, buena) pero nunca contra volumen de contenido extremo.
- **Verificación en dispositivo físico real — declarada pendiente en cada informe de Fase 3, nunca cerrada.**
  `18d` §5/§7 lo dice sin rodeos: la "emulación móvil" de todos los hitos de este proyecto es viewport+UA de
  Playwright sobre un motor de escritorio, nunca un teléfono real. Esto no es un matiz menor para este
  producto específico: la premisa fundacional del portal, repetida desde `10a` hasta `18c`, es "un cliente
  reservando desde el móvil en la calle". El camino de escritorio ancho (el 5% de tráfico esperado, según la
  propia lógica de `10a`) recibió 27 comprobaciones automatizadas con capturas; el camino que de verdad
  importa para la conversión del negocio nunca se ha sostenido en una mano real, en 4 hitos.
- **Responsive completo más allá de lo ya probado.** Sección 1.2 punto 3 de este mismo memo: la franja
  1024-1439px quedó fuera de cualquier decisión explícita. A eso se suma Firefox real, diagnosticado con
  precisión en `18d` §4 (firma de código rota en el binario que Playwright descarga en este macOS) pero no
  cerrado — la recomendación ahí (`codesign --force --deep -s -`, una sola línea, o una pasada manual de
  5 minutos) sigue pendiente de que una persona la ejecute.
- **Deuda de copy que vive justo en las pantallas que Diseño acaba de pulir.** Marketing (`19c`) ya encontró y
  documentó que el aviso de privacidad del Paso 3 del portal sigue con texto antiguo pese a que Legal entregó
  el reemplazo hace dos días de trabajo del proyecto, y que no existe ninguna página de política enlazada.
  Añado aquí el hallazgo paralelo de esta sección (1.2 punto 4): el texto de `/settings` sobre la imagen de
  portada también quedó desactualizado tras el cierre de `18c`. Ninguno de los dos es un problema de diseño
  visual, pero los dos viven dentro del marco que Diseño acaba de construir, y ambos socavan la confianza del
  operador/cliente en un sistema que, visualmente, ahora pide más confianza de la que tenía antes.

---

## 3. Recomendación de diseño

**Producción/piloto real primero. Bot de WhatsApp después — y el piloto debe tratarse como la primera
verificación de diseño real que este sistema ha tenido, no como un trámite de lanzamiento.**

Esta recomendación es independiente pero coincide con la del CTO (`cto-memo-hito19-direccion-estrategica.md`:
"producción real primero... todas las piezas nuevas del bot dependen de una base de producción real que hoy
no existe") y con la de Marketing (`19c`: "cerrar los tres bloqueadores... antes de invertir una sola línea de
código en el bot"). Llego a ella por una razón propia de diseño, no por adoptar la ajena:

1. **Cada verificación visual que este sistema ha hecho hasta hoy — la mía incluida — ha sido contra datos
   que el propio equipo eligió.** Nombres largos elegidos a propósito, colores extremos elegidos a propósito,
   0 reservas porque el tenant es nuevo. Eso es disciplina real y necesaria (mejor que no probar nada), pero
   no sustituye lo único que de verdad revela si un sistema "compite estéticamente": contenido que el equipo
   NO controla — el logo real de un negocio real, mal recortado; el nombre de un negocio real con un carácter
   raro; un día real sin una sola reserva porque el negocio es nuevo de verdad, no un tenant de prueba. El
   Piloto 0 que Marketing cita (`15c`, guionizado, sin ejecutar) es esa prueba. Ejecutarlo antes que el bot no
   es solo la secuencia más barata desde arquitectura (como argumenta el CTO) — es la única forma de saber si
   la sección 1 de este memo describe bien el sistema o si hay sorpresas que ningún tenant de prueba sintético
   iba a revelar nunca.
2. **El bot de WhatsApp no tiene, hoy, ningún sistema de diseño al que conectarse.** La sección 2.1 lo deja
   claro: Moods, radios, tipografía autohospedada — nada de eso tiene un equivalente en texto plano. Lo único
   que un bot heredaría intacto (la voz de `public-copy.ts`) ya existe y no requiere que Diseño haga nada
   nuevo para protegerlo. Invertir en maquetas de "cómo se vería el bot" ahora sería diseñar sobre una
   arquitectura de conversación que el propio CTO confirma que no existe — trabajo que se tiraría o se
   reharía en cuanto la pieza real (`ConversationState`) se diseñe.
3. **La brecha real que este memo encontró — dashboard operador vs. portal cliente — se cierra con
   producción, no con más Moods.** El panel principal se ve utilitario en su estado más común (vacío);
   `/resources` perdió su idea; el sidebar nunca se tocó. Ninguno de estos tres es un problema que un Hito 19
   de diseño adicional resolvería mejor sentado sobre datos sintéticos — se resuelven viendo el sistema con
   tenants reales, con las manos de operadores reales, en la franja de ancho de pantalla real que la mayoría
   de la gente usa. Eso es exactamente lo que un piloto da y ninguna ronda más de Playwright puede dar.

### Punch list de Diseño, ordenada por apalancamiento — para ejecutar antes o junto al piloto, no como
"rediseño", sino como cierre de lo ya construido:

1. **Decidir `/resources` de una vez:** o se re-introduce el `InitialsAvatar` que el propio Blueprint pedía
   (el founder lo vio y lo recortó — vale la pena preguntarle si sigue siendo su decisión ahora que el
   sistema está más maduro) o se acepta explícitamente el look actual como el definitivo y se documenta el
   porqué, en vez de dejarlo como una cicatriz sin cerrar al lado de `/clients`.
2. **Corregir el texto de `/settings` sobre la imagen de portada** (`apps/web/app/(dashboard)/settings/page.tsx:329`)
   — una línea, cero riesgo, cero gate: hoy desinforma sobre una función que ya funciona desde `18c` §9.
3. **Cerrar Firefox real** — una persona ejecuta `codesign --force --deep -s - ~/Library/Caches/ms-playwright/firefox-1543/firefox/Nightly.app`
   (recomendación ya escrita en `18d` §4.3) o hace una pasada manual de 5 minutos. Es la verificación más
   barata que queda pendiente en todo el tablero.
4. **Declarar, por escrito, qué pasa entre 1024 y 1439px** — aunque la decisión sea "se queda así por ahora",
   que sea una decisión tomada, con la misma disciplina numérica que `18c` aplicó al corte de 1440px, no un
   vacío heredado por omisión.
5. **Usar el Piloto 0 real como la primera auditoría de diseño con contenido no controlado** — logo real,
   nombre real, día real sin reservas, teléfono físico real — antes de gastar presupuesto de diseño en
   cualquier iteración visual adicional del Dashboard o en una maqueta del bot.

**Cuando el bot de WhatsApp sí se apruebe** (tras la topología de producción, per la secuencia del CTO), el
rol de Diseño ahí es acotado y específico: proteger y extender la disciplina de voz de `public-copy.ts` como
la plantilla de los mensajes del bot, diseñar la conversación de fallback a humano (§3 de `CLAUDE.md`) como
un problema de redacción y de estado, no de superficie visual, y tratar la foto de perfil/nombre del número
de WhatsApp Business como el único activo visual real de esa superficie — con la misma disciplina de
"nunca escalar por encima de la resolución nativa" que el logo del portal ya tiene.
