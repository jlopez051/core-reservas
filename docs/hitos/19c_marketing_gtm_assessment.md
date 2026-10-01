# Hito 19c — Marketing: ¿producción, bot de WhatsApp, u otra dirección?

**Autor:** CMO, Task Force Core Reservas. **Tarea del tracker:** `hito19-marketing-gtm-assessment`.
**Estado:** documento de solo lectura y recomendación. No modifica código, no dispara ningún gate del
`CLAUDE.md` raíz.
**Encargo:** el founder pidió al CEO convocar a todo el taskforce para un estudio completo del estado
actual y una recomendación de hacia dónde ir ahora. Esta es la pieza de Marketing: ¿el portal+dashboard
ya está preparado para captar clientes reales sin bot?, ¿cuánto valor de marketing añade el bot?,
¿qué camino tiene menos fricción de adquisición?, ¿qué recomiendo?
**Fuentes leídas íntegras antes de escribir** (para no repetir investigación ya hecha por este mismo
departamento u otros): `/CLAUDE.md` raíz, `docs/hitos/15a_analisis_competitivo.md`,
`15b_precios_monetizacion.md`, `15c_piloto0_validacion.md`, `10b_portal_redesign_marketing.md`,
`11b_pulido_marketing.md`, `16b_marketing_cro_review.md` (propio, revisión CRO al blueprint visual),
`18c_portal_splitscreen.md`, `18d_fase3_crossbrowser_a11y.md` (verificación real de Developers del
resultado visual), `14b_domain_email_runbook.md`, `14c_legal_privacy_review.md`,
`15d_security_deploy_artifacts.md`, `CEO-decision-proximo-hito.md`. Además, verificación directa en el
código: `apps/web/lib/public-copy.ts` (texto real de `step3.privacy` hoy en producción) y una búsqueda de
cualquier ruta `/privacy`/`/privacidad` en `apps/web/app` y `apps/web/components` (cero resultados).
**No pude levantar el entorno** (`npm run dev:client`/`dev:server` + Postgres vía `docker-compose.yml`)
dentro de esta sesión — lo digo explícitamente, como pide el encargo. No hizo falta para este documento:
Developers ya dejó evidencia verificada en navegador real (Chromium y WebKit, con capturas y
comprobaciones automatizadas) del estado visual exacto del portal en `18c`/`18d`, y yo mismo verifiqué
por `grep` el estado real de dos piezas de código concretas (texto de privacidad, ausencia de página de
política). Todo lo que seguiría siendo "no verificado por mí en vivo" queda marcado como tal.

---

## 0. Resumen ejecutivo (para quien solo lea esto)

El portal, como pieza de diseño, ya no es el eslabón débil frente a TuCalendi o SimplyBook.me — el
trabajo de Hitos 16-18 lo puso, con evidencia real, a la altura de ejecución de esos competidores y por
delante en algunos ejes (accesibilidad AA medida, resiliencia de marca, dos motores de renderizado
verificados). Pero **el producto, en su conjunto, sigue sin poder captar un solo cliente real hoy mismo**,
por tres motivos que no son de diseño: (1) no está desplegado en ningún sitio con URL pública — sigue en
`localhost`; (2) el email al cliente sigue en modo sandbox de Resend, así que ningún aviso de
confirmación/cancelación llegaría de verdad a un cliente real; (3) el aviso de privacidad del Paso 3
sigue con el texto antiguo aunque Legal ya entregó un texto de reemplazo hace dos días (`14c`,
2026-09-28) y no existe ninguna página de política de privacidad enlazada. Los tres son arreglos de horas
o de un día, no de semanas — pero hoy están abiertos, los tres a la vez.

Sobre el bot de WhatsApp: no es la ventaja obvia que el mercado da por sentada frente a los competidores
de software listados en `15a` (ninguno de ellos lleva un bot conversacional de reservas por WhatsApp,
como mucho recordatorios salientes) — así que construirlo sí sería una diferenciación real frente a ese
grupo. Pero la comparación que de verdad importa para este segmento no es contra otro SaaS, es contra
"WhatsApp a mano", que es gratis y es lo que el negocio objetivo ya usa hoy. Ahí, `15a` ya concluyó con
honestidad que la ventaja del bot es una apuesta no verificada, no un hecho — y el propio guion de venta
de `15c` **descarta activamente** a cualquier prospecto cuya expectativa central sea el bot, precisamente
porque no existe.

**Recomendación:** cerrar los tres bloqueadores de arriba (días, no semanas) y ejecutar el Piloto 0 ya
guionizado en `15c` — que hoy sigue sin ejecutarse, pese a estar completo desde el 28 de septiembre —
antes de invertir una sola línea de código en el bot. Construir el bot ahora repetiría exactamente el
patrón que ya ocurrió entre el Hito 15 y el Hito 18: seguir invirtiendo en el producto en vez de validarlo
con un cliente real, justo lo que el propio founder pidió pausar.

---

## 1. ¿Está el portal+dashboard, hoy, preparado para captar clientes reales?

### 1.1 Lo que sí mejoró de verdad (con evidencia, no promesa)

El rediseño de Hitos 16-18 cierra exactamente los huecos que `15a` (hace unas semanas) señalaba como
nuestra mayor debilidad frente a TuCalendi y SimplyBook.me — "creemos que la ejecución es mejor" pasó de
ser una afirmación no verificada a tener evidencia real detrás:

- **Presencia de marca.** El split-screen editorial (`18c`) da al negocio una superficie de identidad
  real en escritorio ancho (foto de portada, o degradación a logo+tipografía, o solo tipografía a gran
  escala), con techo de peso visual medido para que nunca compita con el H1+CTA — la propia objeción que
  yo mismo puse en `16b` §1.3 quedó resuelta con un ajuste verificable (`aria-hidden`, peso 500 vs 700,
  contraste 6,98:1-7,83:1 en dos colores extremos).
- **Diferenciación de marca blanca real** vía los 3 Moods (tipografía, radios, densidad, movimiento —
  nunca color ni estructura), con la salvaguarda que yo mismo exigí en `16b` §2.2 (la tabla "encaja mejor
  con" no llega al copy de venta ni al picker del tenant) aparentemente respetada — no he verificado el
  picker en vivo, lo marco como pendiente de confirmación visual directa.
- **Cross-browser y accesibilidad, no solo Chromium.** `18d` corre WebKit real (proxy de Safari) con los
  mismos resultados que Chromium, emulación de móvil sin regresión, y axe-core con 0 violaciones en 2
  niveles de degradación — esto es más verificación de la que la mayoría de negocios objetivo (TuCalendi,
  SimplyBook.me) muestran públicamente. Firefox real quedó bloqueado por un problema de entorno, con causa
  raíz diagnosticada y una alternativa manual de 5 minutos propuesta — hueco menor, no estructural.
- **Cero regresión medida en móvil**, que es donde de verdad llega el cliente final según el propio lector
  único definido en `10b` §0: diff de píxeles = 0 entre el build anterior y el actual a 360/375px.

Mi lectura honesta: si el criterio es "¿el portal público, como pieza de producto, se ve y se comporta a
la altura del mercado objetivo (pequeño negocio de servicios, España/LatAm)?", la respuesta hoy es **sí**,
con evidencia real detrás, no solo con la opinión de quien lo construyó. Esto responde directamente la
pregunta 1 del encargo en su componente visual/de confianza.

### 1.2 Lo que NO mejoró, y que bloquea "captar clientes reales" por completo, hoy

Aquí es donde tengo que ser honesto y no complaciente: un portal bien diseñado no es un producto listo
para adquisición. Tres bloqueadores están abiertos ahora mismo, verificados por mí en esta sesión, y
ninguno es de diseño:

1. **No hay ningún sitio público donde un cliente real pueda entrar.** `15d` (2026-09-28, el hito más
   reciente sobre despliegue) lo dice en su primera línea: "NUNCA desplegado a un proveedor cloud real,
   NUNCA con un proxy de borde real, NUNCA con un dominio o certificado real." Todo sigue en `localhost`.
   Por muy bueno que sea el split-screen, hoy no existe un enlace `core-reservas.com/{slug}` que un dueño
   pueda compartir con un cliente de verdad. Esto, por sí solo, ya responde "no" a "¿está listo para
   captar clientes reales hoy?" — es la condición más básica y no está cumplida.
2. **El email al cliente sigue en modo sandbox.** Verificado en `14b`: `RESEND_FROM_EMAIL` no está
   definida en ningún archivo del repo (comprobado por mí con `grep`, cero resultados), así que el sistema
   sigue usando `onboarding@resend.dev`, que **solo entrega a la cuenta propietaria de Resend**. La
   promesa central del producto para el cliente final — "te avisamos por aquí en cuanto confirme o no
   pueda" — no llegaría a ningún cliente real hoy. Es un runbook de configuración externa ya escrito
   (`14b`), ejecutable por el founder en menos de un día una vez tenga el dominio, pero **hoy sigue sin
   ejecutarse**, señalado como bloqueante desde el Hito 8.
3. **El aviso de privacidad del Paso 3 está desactualizado y no hay página de política.** Verificado por
   mí en el código real (`apps/web/lib/public-copy.ts:129`): el texto en producción sigue siendo *"Tu
   número solo lo verá {{tenantName}} para gestionar tu reserva."* — no menciona el email, que el sistema
   sí recoge (opcional) desde hace varios hitos. Legal entregó un texto de reemplazo completo y
   justificado hace apenas dos días (`14c`, 2026-09-28: *"Usamos tu nombre, teléfono y (si lo dejas) tu
   email solo para gestionar esta reserva con {{tenantName}}. No los compartimos con nadie más."*),
   marcado explícitamente como pendiente de firma de Marketing y aplicación de Developers — ninguna de las
   dos cosas ha ocurrido. Además, confirmé por búsqueda directa que **no existe ninguna ruta
   `/privacy`/`/privacidad` en todo `apps/web`** — cero resultados. Para un producto que pide nombre,
   teléfono y (opcionalmente) email a un consumidor final, lanzar sin esto no es un detalle cosmético: es
   una exposición real de confianza y de cumplimiento, más visible ahora que el resto del portal se ve
   profesional (un portal bonito con un aviso de privacidad a medias genera más sospecha, no menos, si
   alguien se fija).

**Gaps estructurales que siguen igual que en `15a`, sin regresión pero sin avance:** sin cobro ni depósito
online, confirmación siempre manual (nunca instantánea), sin recuperación de contraseña de autoservicio,
sin reprogramar una reserva, sin recordatorios automáticos previos a la cita, sin app móvil nativa, sin
marketplace de clientes nuevos. Ninguno de estos bloquea un piloto concierge de validación (así lo asume
`15c`), pero si la pregunta es "competitivo contra Fresha/Booksy/SimplyBook.me en funcionalidad completa",
la respuesta sigue siendo no.

### 1.3 El hallazgo que más me preocupa, y que no es técnico: nadie ha corrido el piloto

`15c` (Piloto 0, guion comercial completo: a quién buscar, qué decir, qué demostrar, técnica de
descubrimiento de precio, objeciones, criterios de éxito y fracaso) se cerró el 28 de septiembre. Busqué
en todos los hitos posteriores (16, 17, 18) cualquier mención de "Piloto 0" ejecutándose con un negocio
real: **cero resultados.** En su lugar, las tres rondas siguientes de trabajo fueron blueprint visual
conjunto, motor de Moods, panel de finanzas, y verificación cross-browser — inversión real y de calidad,
pero inversión en el producto, no en validarlo con un cliente. Esto es precisamente lo que `15a`/`15b`
advertían que había que evitar: el founder decretó "pausa de gasto en infraestructura hasta validar la
propuesta de valor", y el equipo ha seguido construyendo durante tres hitos más sin que exista todavía un
solo dato de un cliente real usando el sistema. No es un error de ningún hito individual — cada uno está
bien ejecutado y documentado — es un problema de secuencia acumulado que vale la pena nombrar sin rodeos.

---

## 2. ¿Cuánto valor de marketing/diferenciación añade el bot de WhatsApp?

### 2.1 Frente al software competidor: sí sería diferenciación real

Releyendo `15a` §1 con esta pregunta en mente: de los 6 competidores de software analizados (Fresha,
TuCalendi, SimplyBook.me, Calendly, Booksy, y el propio papel/WhatsApp a mano), **ninguno lleva un bot
conversacional de reservas por WhatsApp** como pieza central de producto. TuCalendi tiene recordatorios
por WhatsApp/SMS marcados como **[ESTIMACIÓN]** en `15a` (notificación saliente, no conversación
bidireccional) — ni siquiera eso está confirmado con certeza. Si construimos un bot que de verdad permite
completar una reserva conversando por WhatsApp, sería una pieza que hoy ningún competidor directo de
software tiene confirmada. Eso es un argumento de venta real, no inflado.

### 2.2 Frente a la alternativa real del segmento (WhatsApp a mano): la ventaja no está probada

Pero la comparación que de verdad decide si esto mueve el negocio no es contra Fresha o SimplyBook — es
contra lo que el negocio objetivo hace hoy, que es exactamente eso: gestionar reservas por WhatsApp a
mano, gratis. `15a` §2 (la sección más honesta de ese documento) ya lo dijo con precisión y sigue siendo
cierto hoy, sin ningún dato nuevo que lo cambie: *"para el cliente final, abrir un enlace, rellenar un
formulario de 3 pasos y esperar una confirmación manual es más fricción que escribir 'hola, ¿tenéis hueco
mañana a las 5?' por WhatsApp si el negocio contesta rápido."* El bot, cuando exista, convertiría esa
comparación en una ventaja clara. Hoy es una apuesta, no un hecho.

Hay una prueba indirecta, pero contundente, de que el propio Sales de este mismo taskforce trata el bot
como no crítico para el segmento actual: `15c` §1, en su lista de "evitar en este piloto", incluye
explícitamente *"espera recibir sus solicitudes por WhatsApp automatizado — el bot está aparcado; si esa
es su expectativa central, el piloto empieza con una promesa incumplida."* — es decir, el guion de venta
ya diseñado **descarta activamente** a cualquier prospecto para quien el bot sea decisivo, en vez de
tratarlo como el gancho principal. Eso es información real sobre cómo el propio equipo evalúa hoy el peso
comercial del bot: no lo considera necesario para encontrar y cerrar el primer cliente piloto.

### 2.3 Mi lectura: diferenciador de segundo horizonte, no una casilla que el mercado da por sentada — todavía

No es una feature "que el mercado da por sentada y sin la cual no se compite": ni Fresha, ni Booksy, ni
Calendly, ni (según lo verificable) TuCalendi o SimplyBook.me obligan a tenerla para competir en el
segmento de pequeño negocio de servicios. Es, en cambio, un **diferenciador potencialmente fuerte y
específico de este segmento** (negocios pequeños de habla hispana donde WhatsApp es, de hecho, el canal
dominante) — pero su valor real depende de una variable que hoy nadie ha medido: si la estructura y el
registro auditable que aporta el sistema (lo que hoy sí diferencia frente a WhatsApp a mano, según `15a`
§2 frente a papel/WhatsApp) sobrevive al pasar el canal de entrada a un chat. Un bot mal diseñado podría
limitarse a trasladar el caos de WhatsApp a un chat "oficial" sin aportar la disciplina que hoy sí aporta
el formulario de 3 pasos. Construir eso bien no es trivial: dispara los gates 4.2 (dependencias/API de
WhatsApp) y 4.4 (webhook público) de la constitución raíz, y exige toda la disciplina anti-spam,
rate-limiting y fallback a humano que la sección 3 del `CLAUDE.md` raíz ya manda construir desde cero —
nada de eso existe hoy en el código.

---

## 3. Fricción de adquisición esperada en cada camino

### 3.1 Camino A — vender portal + dashboard, sin bot, cerrando los 3 bloqueadores de §1.2

- **Fricción de venta: baja.** El guion completo ya existe (`15c`): problema → demo → precio, con técnica
  de descubrimiento de precio (Van Westendorp), objeciones ya escritas con respuestas honestas, y una
  oferta reversible (60 días gratis, sin permanencia). No hay nada que inventar para empezar a vender esta
  semana salvo cerrar los 3 bloqueadores técnicos.
- **Fricción de onboarding: media, pero conocida y acotada.** El alta es concierge (`14e`), manual, hecha
  por el founder — no escala más allá de 1-2 tenants simultáneos, pero eso es exactamente lo que un piloto
  de validación necesita, no un defecto en esta fase.
- **Fricción de producto: baja hoy, después de cerrar §1.2.** El portal visualmente ya está a la altura
  del mercado (evidencia en `18c`/`18d`); los 3 bloqueadores que quedan son de configuración/copy, no de
  ingeniería nueva — horas o un día cada uno, no semanas.
- **Tiempo hasta el primer cliente real pagando o probando: días**, si se ejecutan §1.2 y luego el Piloto
  0 ya guionizado.

### 3.2 Camino B — esperar a tener el bot de WhatsApp completo antes de salir a vender

- **Fricción de construcción: alta.** No existe hoy ningún módulo de WhatsApp (solo el campo
  `whatsappNumber`, sin uso, confirmado en `CEO-decision-proximo-hito.md`). Construirlo bien implica: elegir
  proveedor/API (gate 4.2), exponer un webhook público (gate 4.4), y construir desde cero el rate limiting,
  los delays simulados, el rechazo educado de multimedia, y el fallback a humano tras 2 fallos de
  comprensión que el propio `CLAUDE.md` §3 exige como no negociable. Es trabajo de semanas, no de días, y
  ninguna pieza de ese trabajo existe todavía ni siquiera como blueprint (el blueprint de WhatsApp fue
  aparcado explícitamente por el founder, según `CEO-decision-proximo-hito.md` §3).
- **Fricción de venta: potencialmente más baja por prospecto, pero no hay nada que vender mientras tanto.**
  El argumento "reserva igual que ya hablas con el negocio, por WhatsApp" es fuerte en la superficie, pero
  no hay ningún dato que confirme que compensa las semanas de desarrollo sin ingresos ni validación de
  ningún tipo mientras tanto — exactamente la apuesta no verificada que `15a` §2 señala.
- **Riesgo adicional:** construir el bot ahora, sin haber corrido el Piloto 0, sería apostar semanas de
  ingeniería a que "bot > portal para este ICP" es cierto, cuando el propio análisis competitivo de este
  departamento lo marca como hipótesis, no como hecho. Es el mismo patrón de secuencia que ya se repitió
  entre el Hito 15 y el Hito 18 (seguir construyendo en vez de validar), esta vez con una apuesta más cara
  y más lenta de revertir si resulta equivocada.

### 3.3 Comparación directa

| | Camino A (portal+dashboard) | Camino B (esperar al bot) |
|---|---|---|
| Guion de venta | Completo y listo (`15c`) | No existe — nada que vender hasta que el bot exista |
| Trabajo pendiente antes de vender | 3 arreglos acotados (§1.2), días | Módulo entero nuevo, semanas, 2 gates de la constitución |
| Riesgo de la apuesta | Bajo — la ventaja de estructura/registro frente a WhatsApp a mano ya está argumentada en `15a` | Alto — el propio `15a` dice que la ventaja del bot frente a WhatsApp a mano no está probada |
| Validación de mercado en el camino | Sí — el piloto empieza a dar datos reales desde el día 1 | No — cero clientes reales hasta que el bot esté listo |

---

## 4. Recomendación de marketing

**Camino A primero, con un plazo corto y concreto, y el bot como decisión de segundo horizonte tomada con
datos del piloto, no con opinión.**

1. **Cerrar los 3 bloqueadores de §1.2 esta semana** (no es tarea de Marketing ejecutarlos, pero sí de
   Marketing insistir en que van antes que cualquier otra inversión): dominio + `RESEND_FROM_EMAIL`
   verificado (`14b`, ejecución del founder), firma y aplicación del texto de privacidad ya redactado por
   Legal (`14c` — Marketing lo firma en la próxima ronda de copy, Developers lo aplica y añade una página
   mínima de política de privacidad enlazada), y desplegar el sistema a un sitio con URL pública real
   (`14a`/`15d` ya tienen los artefactos de referencia; falta ejecutarlos contra infraestructura real).
2. **Ejecutar el Piloto 0 ya guionizado en `15c`, sin reescribirlo — ya está completo.** Es la pieza que
   más falta en este momento: no otro documento de estrategia, sino la primera conversación real con un
   negocio real. El propio `15c` §5 define con honestidad las señales de éxito y de fracaso; hay que
   dejar que esos datos hablen antes de decidir nada más.
3. **No empezar el bot todavía.** Es un diferenciador de segundo horizonte con valor real y específico
   para este segmento (§2.3), pero construirlo hoy sería repetir el patrón de secuencia que ya ocurrió
   entre los Hitos 15 y 18: invertir más en el producto antes de validarlo con un cliente real. La señal
   concreta que debería activar el bot no es "creemos que hace falta" — es que el propio Piloto 0, en sus
   criterios de éxito/fracaso ya escritos (`15c` §5), muestre que la ausencia del bot es, en la práctica,
   un motivo real de fricción o abandono para el dueño piloto (una de las señales de fracaso que `15c`
   ya anticipa explícitamente).
4. **Mensaje de posicionamiento para usar en el Piloto 0, ya con el portal en su estado actual:** "Tus
   clientes te piden reserva en un enlace con tu marca, tú confirmas o rechazas desde un panel, y ellos
   reciben el aviso — sin que tengas que estar mirando el móvil todo el día." Sin mencionar WhatsApp como
   canal del producto (el campo `whatsappNumber` no se usa en ninguna pantalla); sin cifras de ahorro de
   tiempo no medidas, siguiendo la misma disciplina que `10b`/`11b` ya establecieron.

**Riesgo de esta recomendación, dicho sin suavizar:** si el Piloto 0 revela que el dueño-operador objetivo
sí necesita el bot como condición de compra (una de las señales de fracaso explícitas de `15c` §5), habré
recomendado un camino que retrasa un mes o más el aprendizaje de esa verdad. Es un riesgo real y no lo
oculto — pero es más barato aprenderlo con un piloto de días que con semanas de ingeniería no validada, y
es exactamente el tipo de dato que el propio guion de `15c` está diseñado para capturar rápido.

---

## Checklist de calidad

- [x] Responde las 4 preguntas del encargo con evidencia citada, no opinión genérica.
- [x] No repite el análisis competitivo de `15a`; lo actualiza con lo que cambió desde entonces (Hitos
      16-18) y con verificación directa de código donde importaba (texto de privacidad, ruta de política).
- [x] Ninguna cifra de mercado inventada; toda estimación de `15a`/`15b` se cita como tal, no como dato
      nuevo.
- [x] Honesto sobre lo que no mejoró (deploy, email, privacidad) y sobre el propio patrón de secuencia
      del equipo (construir sin validar), no solo sobre lo que sí mejoró.
- [x] Recomendación única, argumentada, con el riesgo concreto de equivocarse declarado sin suavizar.
- [x] Declarado explícitamente que no se pudo levantar el entorno local en esta sesión y por qué no hizo
      falta para las conclusiones de este documento.
