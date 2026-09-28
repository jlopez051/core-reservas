# Hito 15c — Piloto 0: estrategia comercial "Concierge" de validación

**Autor:** VP de Sales. **Estado:** estrategia/documento único, sin código, sin gates. Verificado contra HEAD
`427e395` (2026-09-28) leyendo `docs/hitos/14e_concierge_onboarding_runbook.md` (técnico — NO duplicado aquí),
`docs/hitos/11b_pulido_marketing.md` (segmento y posicionamiento), `docs/hitos/12d_m5_portal_v2.md` y
`docs/hitos/13c_m6_future_dates.md` (qué enseña hoy el Portal, qué NO prometer).

**Contexto que gobierna todo este documento:** el founder ha decretado pausa de gasto en infraestructura hasta
validar el modelo de negocio con un primer negocio real. Hoy el producto corre en `localhost`, sin dominio ni
servidor desplegado — coherente con esa pausa. El Piloto 0 se demuestra **en persona o por videollamada
compartiendo pantalla**, nunca con un enlace público real. Si el negocio pide "mándamelo por WhatsApp para
verlo yo solo", la respuesta honesta es que todavía no existe ese enlace — se agenda una sesión en vivo.

**`docs/hitos/15b_precios_monetizacion.md` no existe todavía en el repo** (comprobado en este momento,
2026-09-28) — lo está escribiendo otro agente en paralelo. Por eso la §2.3 (disposición a pagar) está diseñada
con una técnica de descubrimiento de precio **agnóstica de cualquier modelo concreto** (no ancla con una cifra
propia) y deja un punto de inserción explícito y acotado para cuando existan los 2 modelos de 15b, sin que haya
que reescribir el guion.

**Qué NO es este documento:** no repite ningún comando técnico de alta (`curl`, `seed:operator`, checklist de
`/settings`/`/resources`/`/services` — todo eso vive en 14e y el founder lo ejecuta aparte). Esto es la
conversación comercial: a quién buscar, qué decir, qué demostrar, qué prometer, qué objeciones vienen y cómo
se sabe si el negocio real existe.

---

## 1. Criterios para elegir el negocio piloto correcto

Perfil ya identificado por Marketing en `11b_pulido_marketing.md` §4 ("A quién apuntar"). Lo aplico aquí como
checklist de selección, no lo reinvento:

**Debe cumplir (bloqueante):**
- Dueño-operador que atiende él mismo, sin recepcionista dedicada — es quien va a usar el Dashboard.
- 1 a 3 `Resources` reservables (personal o salas) — el sesgo conocido a `resources[0]` en alta concurrencia
  (10b H5, citado en 11b) hace que un negocio con más recursos o más volumen sea mal candidato hoy.
- Catálogo corto de servicios (unos pocos, no decenas) — el alta concierge es manual, cuantos menos
  `Service` haya que dar de alta a mano, menos fricción en la sesión de arranque.
- Clientes mayoritariamente recurrentes, que ya conocen al negocio y llegarían al portal por un enlace que
  el propio dueño comparte (bio de Instagram, WhatsApp directo, ficha de Google Maps) — no depende de
  descubrimiento orgánico nuevo.
- Cobro en el local (efectivo, tarjeta en persona, bizum) — el sistema no cobra ni gestiona depósitos.
- Hoy gestiona reservas por mensaje/llamada/papel y **quiere revisar cada solicitud antes de confirmarla**
  (encaja con el flujo `PENDING → CONFIRMED/CANCELLED`, que es exactamente lo que el sistema hace y nada más).
- Del círculo del founder o de una referencia directa y cálida — el Piloto 0 es alta concierge 1:1, sin
  proceso de ventas repetible todavía; la confianza previa compensa que el producto no tenga aún prueba
  social ni dominio propio.

**Evitar en este piloto (descarta candidatos, aunque parezcan atractivos):**
- Necesita cobro o depósito online, confirmación instantánea sin revisión humana, o cancelación por el
  cliente — no existe ninguna de las tres.
- Varias sedes o alta concurrencia de reservas simultáneas — el sesgo a `resources[0]` empeora con volumen.
- Reserva con semanas de antelación por encima del tope — hoy el tope real de antelación es 14 días
  (`PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, verificado en 13c); un negocio que vive de reservas a 1-2 meses vista
  (eventos, retiros) no puede usar el sistema tal cual.
- Espera recibir sus solicitudes por WhatsApp automatizado — el bot está aparcado; si esa es su expectativa
  central, el piloto empieza con una promesa incumplida.
- Un negocio "bonito para enseñar" pero sin urgencia real de resolver su gestión de reservas — el piloto mide
  disposición a pagar, no cortesía; si no siente el dolor de hoy (papel, WhatsApp caótico, dobles reservas),
  no va a valorar pagar por resolverlo.

**Señal de alarma en la primera llamada de tanteo (antes de agendar la sesión de alta):** si el dueño no
puede describir en una frase cómo gestiona hoy sus reservas ("apunto en una libreta", "todo por WhatsApp y a
veces se me cruzan", "mi hija lleva una hoja de cálculo"), probablemente no siente dolor suficiente para que
el piloto sea una prueba honesta. Mejor buscar otro candidato que forzar el piloto con quien no lo necesita.

---

## 2. Guion de la conversación de descubrimiento

Estructura en tres bloques, en este orden y sin saltarse ninguno: **problema → demo → precio**. Nunca se abre
con el producto.

### 2.1 Abrir con el problema, no con el producto

Objetivo: que el dueño describa CON SUS PALABRAS cómo pierde tiempo o dinero hoy, antes de que vea nada
nuevo. Preguntas (elegir 3-4, no las 6 seguidas como interrogatorio):

1. "Hoy, cuando alguien quiere reservar contigo, ¿cómo te lo pide?" (deja que responda libre: WhatsApp,
   llamada, en persona, redes).
2. "¿Te ha pasado que dos personas te pidan la misma hora sin que te dieras cuenta a tiempo?"
3. "Cuando estás con un cliente y te entra un mensaje pidiendo cita, ¿qué haces — lo dejas para luego? ¿Se te
   ha olvidado responder alguna vez?"
4. "¿Cuánto tardas, un día normal, en contestar a todos los que te escriben pidiendo hora?"
5. "Si pudieras cambiar una sola cosa de cómo gestionas las reservas hoy, ¿cuál sería?"

Si las respuestas muestran dolor real (dobles reservas, mensajes sin contestar, tiempo perdido), se sigue. Si
el dueño describe un sistema que ya le funciona bien y sin fricción, es una señal temprana de que este no es
el piloto correcto (ver §5) — se puede seguir con la demo por cortesía, pero sin expectativas altas.

### 2.2 Demo en vivo — qué enseñar y qué NO prometer

**Formato:** pantalla compartida (videollamada) o portátil en persona. Nunca un enlace que el negocio abra
por su cuenta todavía — no existe (ver contexto arriba).

**Guion de la demo, en este orden:**

1. **El Portal público, desde el punto de vista del cliente del negocio.** Enseñar el flujo de 3 pasos +
   confirmación (Dirección "Recibo" de 12d): elegir servicio, elegir horario (incluyendo que hoy YA se puede
   elegir un día futuro, hasta 14 días vista — 13c), rellenar nombre y teléfono (email opcional), y el
   recibo/ticket que se queda fijo con "Cambiar" en cada línea. Señalar en voz alta la frase real del portal:
   **"Se paga en el negocio, no aquí."** — para que quede clarísimo desde el primer minuto que esto no cobra
   online.
2. **El aviso de "Pendiente de confirmación".** Explicar que la reserva no se confirma sola: el cliente ve un
   badge ámbar, no una confirmación instantánea. Esto es una ventaja para el modelo del piloto (el dueño
   revisa antes de comprometerse), pero hay que decirlo así, no como limitación oculta.
3. **El Dashboard, desde el punto de vista del dueño.** Enseñar dónde aparece esa solicitud, cómo se confirma
   o se cancela con un clic, y — si ya está resuelto en el momento de la demo — que se ve el teléfono del
   cliente en la propia tarjeta de la reserva (11b B5).
4. **Una reserva de prueba de principio a fin**, con el propio teléfono del dueño o el tuyo: se solicita desde
   el portal, aparece `PENDING` en el Dashboard, se confirma delante de él. Es el mismo paso que ya exige el
   checklist técnico de 14e §5 — aquí se hace como parte de la conversación de venta, no como trámite aparte.

**Qué NO prometer, explícitamente, en esta conversación (no solo en la letra pequeña):**
- No hay bot de WhatsApp. Las reservas llegan solo por el enlace del portal.
- No hay cobro ni depósito online.
- No hay reprogramar una reserva — cancelar y crear una nueva es el único camino.
- No hay recuperación de contraseña de autoservicio hoy — si el dueño pierde la suya, depende de ti.
- El precio de cada servicio se guarda en el sistema pero **no se le muestra a su cliente en ningún sitio**
  todavía (ni portal ni email) — si el dueño pregunta "¿mis clientes van a ver el precio?", la respuesta es no.
- Los emails automáticos al cliente (confirmación/cancelación) dependen de que el dominio de email esté
  verificado (hito en curso, `14b`); si no lo está en el momento de la demo, dilo tal cual: "hoy estos avisos
  salen desde una dirección de pruebas, en los próximos días saldrán con tu nombre."
- No hay enlace público todavía para que lo comparta con sus clientes reales — eso llega en la sesión de alta
  (14e), no en esta conversación de descubrimiento.

Motivo de ser tan explícito: un piloto que promete de más y decepciona en la práctica contamina la respuesta
a la pregunta de precio en §2.3 — el dueño no puede valorar pagar por algo que cree que hace más de lo que
hace.

### 2.3 Preguntar honestamente por su disposición a pagar

**Regla de oro: pregunta antes de anclar.** Nunca digas un precio propio antes de que el dueño diga un
número o un rango. Si el dueño pregunta directamente "¿cuánto cuesta?" antes de que le hayas preguntado a él,
la respuesta es: "Antes de decirte un número, quiero preguntarte lo que tú pagarías — así no te influyo con
el mío. Dame un minuto y te lo digo yo después."

**Técnica: Van Westendorp simplificado (4 preguntas de precio).** Es una técnica real de descubrimiento de
precio: en vez de preguntar "¿pagarías X?" (que sesga con un ancla), se pregunta por cuatro puntos y el cruce
de las cuatro respuestas revela el rango aceptable sin que el vendedor proponga nada.

Hacer las 4 preguntas seguidas, en este orden, dejando que responda cada una antes de la siguiente:

1. **Demasiado barato:** "¿A partir de qué precio al mes te parecería tan barato que dudarías de que esto
   funciona de verdad o tenga soporte serio detrás?"
2. **Barato / buen precio:** "¿Qué precio al mes te parecería una ganga, un precio con el que dirías 'esto es
   un chollo, lo pago ya'?"
3. **Empieza a ser caro:** "¿A partir de qué precio al mes empezarías a dudar, a tener que pensártelo, aunque
   seguirías considerándolo?"
4. **Demasiado caro:** "¿Y a partir de qué precio dirías directamente que no, que es demasiado para lo que
   es?"

Anota los 4 números. El rango entre la respuesta 2 y la respuesta 3 es, en la práctica, el rango de precio
aceptable para ESTE dueño — con un solo piloto no hay curva de mercado, así que se trata como una referencia
individual, no como un dato estadístico.

**Alternativa más corta (si la conversación va justa de tiempo o el dueño se satura con 4 preguntas
seguidas):** una sola pregunta abierta, igual de honesta: "Si esto te resolviera de verdad la gestión de
reservas, ¿qué rango pagarías al mes por ello? Dame un rango real, no lo que crees que quiero oír — no hay
respuesta incorrecta, esto es para saber si lo que estamos construyendo tiene sentido económico."

**Después de la respuesta — nunca antes:**
- Da las gracias por el número honesto explícitamente ("esto es justo lo que necesitaba saber, gracias por
  ser sincero").
- Solo entonces, si el guion del piloto lo requiere (ver §3), comparte qué se le va a ofrecer gratis y por
  cuánto tiempo — pero la cifra de precio futuro, si se comparte en esta sesión, se comparte DESPUÉS de tener
  su número, nunca antes.

**Punto de inserción para `15b` (cuando exista):** en el momento en que `docs/hitos/15b_precios_monetizacion.md`
defina sus 2 modelos de precio (p.ej. por `Tenant`/suscripción plana vs. por `Resource`/`Operator`), se añade
UNA pregunta de seguimiento después de las 4 de Van Westendorp, sin tocar nada de lo anterior: "Te cuento cómo
lo estamos pensando: [modelo A] o [modelo B] — con lo que me acabas de decir, ¿cuál de los dos te encajaría
mejor y por qué?" Esto valida el modelo contra el número ya obtenido sin haber sesgado el número en sí.

---

## 3. Qué ofrecer exactamente en el piloto

**Gratis, ¿por cuánto tiempo?** 60 días naturales desde el día del alta técnica (14e), no desde la firma de
ningún acuerdo. Motivo del plazo: suficiente para que el dueño acumule uso real (varias semanas de reservas
reales, no solo la sesión de arranque) pero corto para que el founder no regale soporte concierge
indefinidamente mientras dura la pausa de gasto. Si a los 60 días el piloto va bien pero necesita más tiempo
para decidir, se negocia una prórroga explícita, no un gratis tácito indefinido.

**Qué pasa después de los 60 días** (dilo desde el primer día, no lo escondas para el final):
- Si el negocio quiere seguir, pasa a precio de pago. El precio exacto lo fija `15b`; aquí solo se compromete
  el principio: "si sigues después del piloto, hablamos de un precio — y lo que me digas hoy sobre lo que
  pagarías me ayuda a ponerlo justo, no es una encuesta sin consecuencia."
- Si el negocio no quiere seguir, sus datos (reservas, clientes, servicios) no se borran de golpe — pero
  tampoco hay hoy un mecanismo de exportación propio verificado; si esto importa al dueño, dilo como
  limitación honesta, no lo prometas sin haberlo confirmado con Developers.
- No hay compromiso de permanencia ni penalización por dejarlo — el piloto es explícitamente reversible, eso
  es parte de lo que hace la pregunta de precio honesta (no está comprando bajo presión).

**Qué se pide a cambio (compromiso explícito, no implícito):**
1. **Feedback estructurado**, no solo "me gusta" o "no me gusta": dos check-ins breves (llamada de 15 min) en
   la semana 2 y en la semana 6, con preguntas fijas (¿compartiste el enlace esta semana?, ¿resolviste las
   solicitudes el mismo día que llegaron?, ¿algo te frenó de usarlo?). Coincide con la medición ya definida
   por Marketing en 11b §3 (observación directa + entrevista semana 2) — este piloto reutiliza ese mismo
   mecanismo, no inventa uno nuevo.
2. **Permiso para citarlo como referencia** (nombre del negocio, no necesariamente cifras) si el piloto va
   bien — se pide explícitamente al cierre del piloto, nunca se asume desde el principio.
3. **Un testimonio corto** (2-3 frases, puede ser texto o vídeo de móvil) si el dueño está satisfecho al
   final del piloto.
4. **Una referencia a otro negocio parecido** (mismo perfil de §1) si el piloto va bien — es el mecanismo
   real para llegar a los Pilotos 1-2 que Marketing ya prevé en 11b §4.

Este intercambio se dice en voz alta en la propia conversación de descubrimiento, no en un contrato aparte —
el Piloto 0 no tiene proceso legal detrás todavía; es un acuerdo de palabra con el founder respondiendo
personalmente si algo falla.

---

## 4. Objeciones esperadas y respuestas honestas

| Objeción | Diagnóstico real | Respuesta honesta |
|---|---|---|
| "Ya uso WhatsApp y me funciona." | Puede ser cierto — no se rebate de entrada. Hay que separar "me funciona" de "no tengo dobles reservas ni mensajes perdidos". | "Te creo. La pregunta no es si WhatsApp funciona, es si alguna vez se te ha cruzado una hora o se te ha olvidado responder a alguien. Si la respuesta es no, sinceramente este piloto no es para ti todavía — mejor lo dejamos para cuando tengas ese problema. Si la respuesta es sí, esto existe justo para eso." (Si insiste en que nunca le pasa, es señal de descarte real — ver §5, no forzar.) |
| "No tengo tiempo de aprender algo nuevo." | Objeción de fricción de adopción, legítima en un dueño-operador sin ayuda. | "Lo entiendo, por eso el alta la hago yo contigo en una sesión, no tú solo. Y lo que tú usas del día a día es una pantalla con tus solicitudes de hoy y un botón de confirmar o cancelar — nada más. Si en la primera semana te cuesta más que WhatsApp, dímelo y lo paramos ahí, sin coste ni compromiso." |
| "¿Qué pasa si mis clientes no lo usan?" | Objeción real y válida — el piloto depende de que el dueño comparta el enlace y sus clientes lo usen; no hay garantía. | "Es la pregunta correcta y es justo lo que este piloto va a medir. Si en las primeras semanas ves que nadie lo usa, es una señal real, no un fracaso tuyo — significa que para tu negocio esto no encaja, y prefiero saberlo en 60 días gratis que después de que pagues." |
| "¿Es gratis? ¿Cuál es el truco?" | Desconfianza razonable ante "gratis" sin más. | "El truco, si quieres llamarlo así, es que a cambio te pido feedback sincero y, si te va bien, que me dejes citarte o me presentes a otro negocio parecido. No hay letra pequeña de cobro automático al terminar el plazo — si sigues, hablamos precio entonces, tú decides." |
| "¿Qué pasa con los datos de mis clientes (teléfono, nombre)?" | Objeción legítima de privacidad; el portal pide teléfono y email. | Responder con lo que hoy es cierto y nada más: los datos se guardan en la base de datos del sistema para gestionar sus reservas; no hay hoy un aviso de privacidad público enlazado en el portal (gap señalado por Marketing en 11b B6, pendiente de revisión legal) — decirlo así, sin inventar una política que no existe todavía. Si el dueño necesita garantías formales de protección de datos antes de arrancar, es una señal para escalar a Legal antes de seguir con el piloto, no para improvisar una respuesta. |
| "¿Y si luego me subís mucho el precio?" | Objeción de precio futuro, relacionada con la pregunta de Van Westendorp de §2.3. | "Justo por eso te he preguntado antes lo que pagarías tú — no voy a inventar un precio que no tenga sentido para negocios como el tuyo. Y si al final del piloto el precio no te encaja, lo dejas sin compromiso; no hay penalización." |
| "Prefiero esperar a que esté más terminado / tenga página web de verdad." | Objeción de timing — el negocio no quiere ser el conejillo de indias de un producto en `localhost`. | Es objeción legítima y no siempre superable: "Entiendo, y es verdad que hoy esto lo enseño desde mi ordenador, sin web propia todavía — es la fase en la que estamos. Si prefieres esperar, lo entiendo perfectamente y te aviso cuando esté más avanzado." No presionar: forzar a un dueño reticente por timing da datos de piloto poco fiables. |

---

## 5. Criterios de éxito y de fracaso del piloto

Honesto, no optimista por defecto — el objetivo de este piloto es saber la verdad, no confirmar que el
founder tiene razón.

### Señales de que SÍ hay negocio real aquí

- El dueño **comparte el enlace del portal con clientes reales por su cuenta**, sin que se lo recuerdes cada
  semana (proxy: `Booking` `PENDING` nuevas por semana, ya definido como métrica sin gate en 11b §3).
- El dueño **resuelve las solicitudes el mismo día** que llegan, sin que tengas que insistirle — señal de que
  el Dashboard se integró en su rutina, no que lo abre solo cuando le llamas.
- En el check-in de la semana 2 o 6, el dueño dice espontáneamente que **prefiere esto a su canal anterior**
  (WhatsApp/papel/llamadas), sin que se lo preguntes primero de forma cerrada.
- El rango de Van Westendorp (§2.3) da un intervalo de precio **coherente con un negocio pequeño real**
  (no un número simbólico tipo "1€" ni un rechazo total a poner cualquier cifra) — la existencia de un rango
  con sentido es en sí misma la señal más fuerte de disposición real a pagar.
- El dueño ofrece, sin que se lo pidas insistentemente, presentar el sistema a otro negocio que conoce.
- Ningún bloqueo grave de los declarados en 14e §4 (falta de bot, sin recuperar contraseña, precios sin
  mostrar, emails de prueba) resulta ser, en la práctica, un motivo real de abandono — si SÍ lo es, es una
  señal de fracaso del producto, no solo de la venta (ver abajo).

### Señales de que NO hay negocio real aquí (o no en la forma actual)

- El enlace se comparte una vez (o nunca) y las `Booking` `PENDING` se quedan en cero o casi cero pasadas 2-3
  semanas — el dueño no lo integró en su forma de trabajar, por mucho que dijera que sí en la demo.
- El dueño necesita que le recuerdes revisar el Dashboard — la herramienta no resolvió el problema real de
  "se me olvida contestar", solo lo trasladó de sitio.
- En el rango de Van Westendorp, el "demasiado caro" y el "demasiado barato" casi se tocan, o el dueño no
  logra dar ningún número con convicción — señal de que no percibe valor suficiente para pagar nada, más allá
  de la cortesía de probar algo gratis.
- El dueño pide activamente el bot de WhatsApp, el cobro online o la reprogramación como condición para
  seguir — son ausencias que hoy son bloqueantes para ÉL, no fricciones menores; es una señal de que este
  producto, en su estado actual, no encaja con este perfil de negocio en concreto (puede seguir siendo el
  segmento correcto en general, o puede que el segmento necesite revisarse).
- Al cierre del piloto, el dueño no quiere seguir pagando NADA, ni al precio más bajo que él mismo mencionó en
  §2.3 — la contradicción entre lo que dijo y lo que decide con dinero real de por medio es la prueba más
  dura y hay que registrarla tal cual, sin suavizarla en el reporte al founder.
- Se necesitó más de una sesión de rescate técnico/soporte por semana durante el piloto — indica que el coste
  operativo de sostener a un solo negocio piloto (con el founder haciendo de soporte manual) no escala ni
  siquiera a un segundo piloto simultáneo, señal para Developers/CTO más que para Sales, pero igual de honesta.

**Regla de reporte:** cualquiera de estas señales de fracaso se documenta en el check-in correspondiente
(semana 2 o semana 6) tal cual ocurre, no se espera al cierre del piloto para "ver si mejora". Pipeline truth
sobre pipeline comfort también aplica a un piloto de uno.

---

## Referencias

- `docs/hitos/14e_concierge_onboarding_runbook.md` — pasos técnicos de alta (no duplicados aquí).
- `docs/hitos/11b_pulido_marketing.md` §4 — segmento, posicionamiento, preguntas del founder sobre precio.
- `docs/hitos/12d_m5_portal_v2.md` — qué enseña el Portal hoy (Dirección "Recibo"), copy firmado, límites de
  accesibilidad y navegador declarados.
- `docs/hitos/13c_m6_future_dates.md` — selector de día futuro (tope real de 14 días), qué NO promete el
  selector, copy firmado de fechas futuras.
- `docs/hitos/15b_precios_monetizacion.md` — **no existe todavía en el repo** a fecha de este documento
  (2026-09-28); punto de inserción señalado en §2.3.
