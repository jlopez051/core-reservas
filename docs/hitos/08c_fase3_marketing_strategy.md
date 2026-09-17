# Hito 8, Fase 3 — Estrategia de Marketing y Micro-copy del Portal Público de Reservas

**Autor:** Departamento de Marketing (CMO), Task Force Core Reservas
**Estado:** Estrategia/documento — insumo directo para Diseño (especificación de UI/UX). Sin código, sin CSS/HTML.
**Fuente de verdad técnica:** `docs/hitos/08a_public_portal_fase1_read.md` (lectura) y `docs/hitos/08b_public_portal_fase2_write.md` (escritura). Todo lo que sigue está acotado a lo que esos dos endpoints realmente hacen — cero promesas que el backend no pueda cumplir.

---

## 0. Brief de partida

- **Métrica objetivo (primaria):** tasa de conversión del Portal Público = solicitudes enviadas con éxito (`201 {status: "PENDING"}`) ÷ visitas únicas a la página de un tenant.
- **Métricas secundarias (a instrumentar, ver sección 5):** caída por paso (1→2→3→4), % de envíos que terminan en error (409/429/400) y — la que de verdad importa al negocio — % de solicitudes `PENDING` que el `Operator` termina confirmando. Optimizar solo el "submit" sin vigilar esta última convertiría el portal en una máquina de generar trabajo pendiente inútil.
- **El lector único:** una persona con el móvil en la mano, que llegó a `core-reservas.com/{slug}` (o a un enlace compartido por el negocio) queriendo reservar algo en los próximos minutos. Cree hoy que "si me piden crear una cuenta o meter una tarjeta, me voy a buscar otra opción". No conoce necesariamente la marca del negocio — puede ser la primera vez que la ve.
- **Restricción dura de producto (no negociable, confirmada en el código):** la reserva se crea siempre en `PENDING`. Nunca hay confirmación automática. No existe verificación por SMS/OTP, no existe pago en el portal, y **no existe ningún mecanismo automático de aviso al cliente cuando el negocio confirma** (ni email ni WhatsApp — ver sección 4 para cómo se gestiona esto en el copy, y sección 6 para la recomendación de cerrarlo).
- **Restricción de datos:** el DTO público del tenant es exactamente `{slug, name, logoUrl, primaryColor, secondaryColor, timezone, businessHours}` — **nunca** incluye `whatsappNumber`. Esto significa que el copy **no puede** ofrecer "escríbenos directamente" con un número de contacto del negocio en ningún paso del portal: ese dato no está disponible en esta superficie.
- **Restricción de disponibilidad:** no existe un endpoint de "huecos libres en tiempo real". El horario que el cliente ve en el paso 2 se construye con `businessHours` + la duración del `Service`, sin descontar reservas ya existentes — la única verificación real ocurre en el momento del envío (`POST .../bookings`), que puede devolver `409 CONFLICT` si alguien se adelantó. Esto no es un defecto a esconder: es el hecho que obliga a que el copy prepare al cliente para esa posibilidad *antes* de que ocurra, en vez de que la viva como un fallo del sistema.

Como no hay página en producción ni tráfico todavía, esta auditoría es **direccional** (heurística + anticipatoria), no basada en datos en vivo. La sección 5 convierte eso en un plan de instrumentación y en las primeras hipótesis a testear en cuanto haya tráfico real.

---

## 1. Arquitectura de confianza (Trust Signals)

Contexto del problema: el cliente le va a dejar su nombre y teléfono a un negocio que quizás no conoce, sin cuenta, sin pago, sin confirmación inmediata más que un mensaje en pantalla. Cada señal de confianza tiene que compensar exactamente uno de esos vacíos.

| Vacío de confianza | Señal a mostrar | Dónde | Por qué funciona (grounded en el sistema real) |
|---|---|---|---|
| "¿Estoy en la página correcta del negocio?" | Logo + nombre del tenant en el header, en los primeros 2 segundos, antes que ningún otro elemento | Persistente en las 4 pantallas del embudo | El branding ya se resuelve server-side vía `logoUrl`/`primaryColor`/`secondaryColor` del DTO público — mismo mecanismo de variables CSS (`--brand-primary`/`--brand-on-primary`) que ya usa `apps/web/app/(dashboard)/layout.tsx` para el dashboard interno. Diseño debe reutilizar exactamente esa función de contraste WCAG (`lib/contrast.ts`), no reinventarla, para que un tenant con colores de marca de bajo contraste no rompa la legibilidad del CTA. |
| "¿Por qué me piden tan poco?" (sospecha, no confianza) | Convertir la ausencia de cuenta/pago en un argumento de venta explícito, no en un silencio | Barra de confianza bajo el header, visible en los 4 pasos | Texto: **"Sin registro. Sin contraseña. Solo tu nombre y tu teléfono."** Reencuadra la limitación real del MVP (no hay login) como velocidad, en vez de dejar que el usuario se pregunte si falta algo. |
| "¿Me van a cobrar algo aquí?" | Aclarar dónde y cuándo se paga, en el mismo lugar donde se ve el precio | Debajo del precio de cada `Service`, paso 1 | Texto: **"Se paga en el negocio, no aquí."** El portal no procesa pagos (fuera de alcance de este MVP) — decirlo en positivo elimina la ansiedad de "¿me van a cargar la tarjeta?" sin mencionar una feature de pago que no existe. |
| "¿Qué pasa con mi teléfono?" | Una línea de privacidad concreta, no un enlace genérico a "términos y condiciones" | Justo debajo del campo de teléfono, paso 3 | Texto: **"Tu número solo lo verá {{tenant.name}} para gestionar tu reserva."** Es una descripción literal del modelo de datos real (el `User` se crea *scoped* al `tenantId`, no es una tabla global compartida entre negocios) — no es una promesa de cifrado ni un claim legal que no podamos sostener. *(Riesgo: que Legal confirme que esta frase es compatible con la política de privacidad real antes de publicarla — ver Riesgos.)* |
| "El sistema no me dice nada tras enviar, ¿esto funciona de verdad?" | Un mensaje de éxito que explique el proceso humano en vez de dejar una pantalla en blanco | Paso 4 (ver sección 4 completa) | Como no hay confirmación automática, la única "prueba de vida" del sistema es ese mensaje — tiene que hacer todo el trabajo de tranquilizar por sí solo. |
| "¿Cuánto voy a tardar en saber algo?" | Gestionar expectativa de tiempo sin inventar un SLA que no existe | Paso 4, con cuidado (ver sección 4) | El sistema no mide ni promete un tiempo de respuesta por tenant. Cualquier cifra ("normalmente en 2 horas") sería un claim sin prueba — prohibido por estándar del departamento. Se gestiona con lenguaje de proceso ("en cuanto lo revisen"), nunca con una cifra inventada. |
| "¿Este horario libre lo va a seguir estando cuando envíe?" | Aviso honesto de que la disponibilidad se confirma al enviar, antes de que el cliente elija | Paso 2, bajo el selector de horario | Ver micro-copy exacto en sección 2, Paso 2. Predisponer esta expectativa hace que el eventual `409 CONFLICT` (sección 4) se sienta coherente, no como un bug. |
| "No hay ninguna reseña ni prueba social aquí" | No fabricar estrellas, testimonios ni cifras que no existen en el sistema | — | El modelo de datos actual no tiene reviews ni ratings de ningún tipo. Inventar prueba social violaría el estándar "Claims need proof" del departamento. Se deja como oportunidad futura (sección 6), no como copy de hoy. |

**Regla general para Diseño:** ninguna de estas señales requiere un endpoint nuevo ni un campo que no exista hoy en el DTO público. Son 100% realizables con los datos que Fase 1 y Fase 2 ya exponen.

---

## 2. Micro-copy del embudo, paso a paso

Convención: `{{...}}` marca contenido dinámico real proveniente de los endpoints ya construidos. Todo lo demás es texto literal, listo para usar.

### Paso 0 — Cabecera persistente (en los 4 pasos)

```
[Logo del tenant, si tiene logoUrl]  {{tenant.name}}
Reserva en {{tenant.name}}
Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.
```

**Matriz de titulares (H1 de la página, el elemento de mayor apalancamiento del portal — es lo primero que ve cualquiera que llegue desde un enlace compartido):**

| # | Ángulo | Titular | 4U | Top 3 |
|---|---|---|---|---|
| 1 | Beneficio | Reserva en {{tenant.name}} en menos de un minuto | 3/4 | |
| 2 | Dolor | Sin llamadas, sin esperas al teléfono: reserva en {{tenant.name}} online | 2/4 | |
| 3 | Curiosidad | Así de fácil es reservar en {{tenant.name}} | 1/4 | |
| 4 | Prueba/número | Reserva en {{tenant.name}} con solo 2 datos: tu nombre y tu teléfono | 4/4 | ★ |
| 5 | Cómo-hacer | Elige servicio, elige horario y listo: reserva en {{tenant.name}} | 3/4 | |
| 6 | Pregunta | ¿Reservamos tu cita en {{tenant.name}}? | 2/4 | |
| 7 | Contrarian | No hace falta crear ninguna cuenta para reservar en {{tenant.name}} | 3/4 | ★ |
| 8 | Urgencia | Elige tu horario en {{tenant.name}} antes de que se ocupe | 2/4 | |
| 9 | Comparación | Reservar en {{tenant.name}} es más rápido que llamar | 2/4 | |
| 10 | Historia | Bienvenido a {{tenant.name}} — reserva tu sitio en unos segundos | 2/4 | ★ |

**Ganador (H1 definitivo):** **"Reserva en {{tenant.name}} con solo 2 datos: tu nombre y tu teléfono"** — es el único que es simultáneamente ultra-específico (dice exactamente qué se le va a pedir, matando la ansiedad del formulario antes de que exista) y honesto al 100% con lo que el sistema realmente pide. Subtitular de apoyo, siempre debajo: **"Elige tu servicio y tu horario. Te confirmamos en cuanto lo revisemos."** — siembra la palabra "confirmamos" en futuro desde el segundo 1, para que el paso 4 no sea la primera vez que el cliente oye que falta una confirmación.

### Paso 1 — Selección de servicio

```
¿Qué quieres reservar?
Elige un servicio para ver los horarios disponibles.

[Tarjeta por cada {{service.name}}]
  {{service.name}}
  {{service.durationMin}} min · {{service.price}} €
  Se paga en el negocio, no aquí.
  [Botón: Elegir]
```

Estado vacío (0 servicios activos — caso real posible si un tenant nuevo aún no cargó su catálogo):
```
{{tenant.name}} todavía no tiene servicios disponibles para reservar online.
Vuelve a intentarlo más tarde.
```

### Paso 2 — Selección de horario y recurso

```
Elige el horario que prefieras
Comprobaremos que siga libre en el momento de enviar tu solicitud.

Disponibilidad
[chips con {{resource.name}} tal cual vienen del negocio — sin etiqueta de nicho fija tipo "profesional" o "sala"]

[Grid de horas dentro de {{tenant.businessHours}}]
```

Nota de honestidad (recomendada como texto de apoyo, tamaño pequeño, bajo el grid — no un pop-up ni un banner de alarma):
```
Estos horarios están libres según el horario del negocio. Si tarda en enviar
tu solicitud, alguien podría adelantarse — puedes elegir otro al momento.
```

Esta línea existe por una razón concreta: el sistema no descuenta reservas existentes al mostrar el grid (no hay endpoint de disponibilidad en tiempo real), así que el `409 CONFLICT` de la sección 4 es un escenario esperable, no un bug — y el copy tiene que sembrarlo aquí, con calma, antes de que ocurra.

### Paso 3 — Formulario de contacto

```
Casi listo — solo dos datos

[Resumen no editable de lo elegido, con enlace "Cambiar"]
  {{service.name}} · {{resource.name}} · {{fecha}} a las {{hora}}

Tu nombre
[campo de texto]

Tu teléfono
[campo de texto]
Te contactaremos a este número si el negocio necesita confirmar algo contigo.

No necesitas crear ninguna cuenta. Tu teléfono es cómo {{tenant.name}} te
identifica.

[Botón primario: Enviar solicitud de reserva]

Al enviarla, tu horario queda solicitado. {{tenant.name}} la confirmará
después de revisarla.
```

**Nota de nomenclatura de botón, deliberada:** el CTA nunca dice "Reservar ahora", "Confirmar reserva" ni "Confirmar cita" en ningún paso previo al envío — esas palabras prometen un estado (`CONFIRMED`) que el backend no otorga en este punto del flujo. El verbo reservado para todo el pre-envío es **"solicitar"**; el verbo **"confirmar"** se reserva por completo para cuando lo hace el `Operator` humano. Esta distinción léxica es la pieza individual de copy más importante de todo el documento — sostiene la honestidad del resto del embudo.

*(Nota para Diseño/Dev, no de copy: el campo honeypot `website` del contrato de la API debe permanecer completamente oculto — sin label visible, `aria-hidden`, fuera del orden de tabulación — cualquier valor no vacío en él descarta la solicitud de forma silenciosa por diseño de seguridad ya implementado.)*

### Paso 4 — Confirmación de envío (la pantalla más importante del documento)

**Matriz de titulares de éxito:**

| # | Ángulo | Titular | 4U | Top 3 |
|---|---|---|---|---|
| 1 | Beneficio | ¡Solicitud enviada! | 2/4 | ★ |
| 2 | Dolor | Ya no tienes que hacer nada más | 2/4 | |
| 3 | Curiosidad | {{tenant.name}} ya tiene tu solicitud | 2/4 | |
| 4 | Prueba/número | Tu solicitud para el {{fecha}} está en camino | 3/4 | ★ |
| 5 | Cómo-hacer | Solo falta un paso: que {{tenant.name}} la revise | 2/4 | |
| 6 | Pregunta | ¿Todo listo? Sí — ya está en manos de {{tenant.name}} | 1/4 | |
| 7 | Contrarian | Esto no es un "reservado" todavía — y eso está bien | 2/4 | |
| 8 | Urgencia | — (descartado: la urgencia no aplica al éxito, generaría ansiedad) | — | |
| 9 | Comparación | — (descartado: no hay elemento de comparación relevante aquí) | — | |
| 10 | Historia | Hecho — {{tenant.name}} ya sabe que quieres reservar | 2/4 | ★ |

**Ganador:** **"¡Solicitud enviada!"** — corto, sin ambigüedad, y crucialmente NO dice "reserva confirmada" ni "reserva realizada". Es la única opción de la lista que es imposible de malinterpretar como confirmación. El cuerpo del mensaje hace el trabajo de dar contexto y calidez que el titular, por precisión, no puede llevar.

**Cuerpo del mensaje (texto final, listo para usar):**

```
¡Solicitud enviada!

Estado: Pendiente de confirmación

{{tenant.name}} ha recibido tu solicitud para {{service.name}}
el {{fecha}} a las {{hora}}.

Un responsable del negocio la revisará y se pondrá en contacto contigo
al {{phoneNumber}} en cuanto quede confirmada.

No hace falta que hagas nada más por ahora.
```

Notas de implementación de copy (dirigidas a Diseño, sobre este mismo texto):
- El badge "Pendiente de confirmación" debe usar un color neutro o ámbar — **nunca verde** (connotaría confirmado) **ni rojo** (connotaría error). Es información de estado, no una alerta.
- Se muestra `{{phoneNumber}}` tal cual lo introdujo el cliente (es su propio dato, no el de un tercero) — sirve como confirmación implícita de que no hubo una errata al escribirlo, sin necesidad de un paso de verificación que el sistema no tiene.
- Deliberadamente **no** existe ningún número de teléfono del negocio al que remitir al cliente en esta pantalla ("si es urgente, llama al..."): el DTO público del tenant nunca incluye `whatsappNumber`, así que esa acción no es realizable con los datos disponibles hoy. No inventar un canal de contacto que el sistema no puede ofrecer.
- Deliberadamente **no** hay ninguna promesa de tiempo ("te confirmamos en menos de 24h"): no existe ningún dato de tiempo medio de confirmación por tenant. Prometer una cifra sin poder sostenerla rompe el estándar de "claims con prueba" del departamento y genera la peor clase de fricción — la que se nota cuando la promesa no se cumple.
- No hay ningún ID de reserva que mostrar (`POST .../bookings` devuelve únicamente `{status: "PENDING"}`, nunca un identificador) — el "recibo" que tranquiliza al cliente es el resumen de lo que pidió (servicio, fecha, hora), no un número de referencia. No inventar un número de confirmación que el backend no genera.

---

## 3. Copy de fricción y error (mapeado exacto al contrato real de la API)

**Regla no negociable para Frontend/Diseño:** la interfaz **nunca** debe renderizar el campo `error.message` de la respuesta de la API directamente en pantalla. Debe mapear siempre por `error.code` a uno de los textos curados de esta tabla. Esto no es una preferencia de estilo — es necesario porque al menos uno de los mensajes reales del backend (`CONFLICT` por solape de horario) está en inglés y expone el `resourceId` interno textualmente (ej. `"Resource '3f9a...' already has a booking overlapping this time range."`), lo cual sería inaceptable mostrar a un cliente final. Mapear por código, nunca por mensaje, también blinda la UI ante cualquier cambio futuro del texto interno del backend.

| `error.code` real | HTTP | Cuándo ocurre de verdad (según el hito) | Copy para el cliente (título + cuerpo) | Tono / por qué no culpa al usuario |
|---|---|---|---|---|
| `CONFLICT` | 409 | Alguien más reservó ese `resourceId`/horario entre que el cliente lo eligió y lo envió (esperable — no hay chequeo de disponibilidad en tiempo real, ver sección 1) | **"Justo se han adelantado."** / "Alguien ha reservado este horario segundos antes que tú. Elige otro y sigue tu solicitud — no se ha perdido nada de lo demás." Botón: **"Elegir otro horario"** (vuelve al paso 2, idealmente con ese hueco ya marcado como ocupado) | Enmarca el fallo como mala suerte de timing, nunca como error del cliente. Coherente con el aviso ya sembrado en el paso 2. |
| `PENDING_LIMIT_REACHED` | 409 | El cliente ya tiene 3 solicitudes `PENDING` simultáneas con ese mismo tenant | **"Ya tienes solicitudes esperando respuesta."** / "Tienes 3 solicitudes pendientes de confirmación con {{tenant.name}}. En cuanto confirmen o rechacen alguna, podrás enviar una nueva." Sin botón de acción — solo "Entendido" | No es un error técnico, es un límite explicado en términos del propio flujo del cliente (sus solicitudes, no "un límite del sistema"). |
| `DAILY_LIMIT_REACHED` | 429 | El teléfono superó el tope de solicitudes en 24h (protección anti-abuso, no debería afectar a un cliente real normal) | **"Demasiadas solicitudes por hoy."** / "Por tu seguridad y la del negocio, limitamos cuántas solicitudes puede enviar el mismo teléfono en un día. Puedes volver a intentarlo mañana." | "Por seguridad" en vez de "límite alcanzado" — explica el porqué en vez de sonar a un muro arbitrario. |
| `RATE_LIMITED` | 429 | Rate-limit por IP (ráfaga o sostenido) — normalmente solo se dispara con tráfico anómalo/scripts, muy raro en uso real | **"Un momento, por favor."** / "Hemos detectado muchos intentos seguidos desde tu conexión. Espera unos minutos y vuelve a intentarlo." | Neutro y breve — este caso casi nunca lo verá un cliente legítimo, no vale la pena sobre-explicarlo. |
| `VALIDATION_ERROR` (caso: hora no futura) | 400 | El horario elegido quedó en el pasado por el tiempo que tardó el cliente en rellenar el formulario | **"Ese horario ya ha pasado."** / "Ha pasado algo de tiempo desde que lo elegiste. Elige un horario nuevo para continuar." Botón: **"Elegir otro horario"** | Explica la causa real (tiempo transcurrido) en vez de un genérico "dato inválido". |
| `NOT_FOUND` (`Service`/`Resource` ya no existen o fueron desactivados entre que se cargó la página y el envío) | 404 | Carrera rara: el negocio desactivó ese servicio/recurso mientras el cliente tenía el formulario abierto | **"Este servicio ya no está disponible."** / "{{tenant.name}} ha actualizado su lista de servicios. Vuelve a elegir uno para continuar." Botón: **"Ver servicios"** (recarga el paso 1) | No es un error del cliente ni del sistema — es un cambio legítimo del negocio, se explica así. |
| Fallo de red / `5xx` / timeout | — | Caída de conexión o error no controlado | **"No hemos podido enviar tu solicitud."** / "Puede que tu horario siga libre. Vuelve a intentarlo — no hace falta que rellenes el formulario de nuevo." Botón: **"Reintentar"** (conservando los datos ya escritos) | Nunca mostrar una traza técnica ni un "Error 500". Mantener los datos rellenados es lo que evita que este sea el punto de abandono real. |

---

## 4. Cómo se gestiona la ausencia de SLA y de notificación automática

Esto merece su propia sección porque es la tensión central del encargo: el sistema no tiene hoy ningún mecanismo para avisar al cliente cuando su solicitud pasa de `PENDING` a `CONFIRMED` — ni email, ni WhatsApp, ni push. El copy del paso 4 (sección 2) resuelve esto con una única palanca honesta: **decir que el negocio se pondrá en contacto, no que el sistema lo hará.** Es una descripción de proceso humano real (el `Operator` ve la solicitud en su dashboard y, si la confirma, en la práctica tendrá que llamar o escribir al cliente para avisarle — nada en el copy promete que el sistema automatice ese último paso), no una feature inventada.

Lo que el copy **nunca** hace, por diseño:
- No promete una ventana de tiempo ("en menos de 2 horas", "el mismo día") — no hay datos que la sostengan.
- No ofrece un canal directo de contacto con el negocio — el dato (`whatsappNumber`) no está expuesto en esta superficie.
- No sugiere que el cliente recibirá un email o mensaje automático de confirmación — esa pieza no está construida (ver sección 6, es la recomendación de cierre de esta brecha, no una promesa de hoy).

---

## 5. Instrumentación y primeras hipótesis de test (para cuando haya tráfico real)

Sin baseline en producción, esta sección reemplaza el backlog de tests A/B clásico por (a) qué medir desde el día 1 y (b) qué probar primero en cuanto haya volumen.

**Eventos a instrumentar (nombre → cuándo dispara):**
- `portal_view` → carga inicial de `/{slug}` — con `tenantSlug` como propiedad, nunca con datos del cliente.
- `service_selected` → paso 1 completado.
- `slot_selected` → paso 2 completado.
- `booking_submit_attempt` → clic en "Enviar solicitud de reserva".
- `booking_submit_success` → `201` recibido.
- `booking_submit_error` → cualquier error, con `error.code` como propiedad (nunca el `message` crudo, ni nombre/teléfono).

**Primeras 3 hipótesis a testear en cuanto haya tráfico** (ICE estimado a ciego, a recalibrar con datos reales):

| # | Hipótesis | Impacto | Confianza | Facilidad | ICE |
|---|---|---|---|---|---|
| 1 | Porque el aviso de "puede que otro cliente se adelante" (paso 2) reduce la sorpresa del `CONFLICT`, mostrarlo vs. no mostrarlo debería reducir el abandono tras un 409 | 7 | 5 | 8 | 280 |
| 2 | Porque "Enviar solicitud de reserva" es más honesto pero potencialmente menos persuasivo que "Reservar ahora", probar ambos para medir si la honestidad cuesta conversión (y en cuánto) — decisión de negocio, no solo de copy | 8 | 4 | 9 | 288 |
| 3 | Porque no hay stepper visible en el diseño base, añadir un indicador "Paso 2 de 3" debería reducir el abandono en el paso 2 (el más largo del embudo) | 6 | 5 | 7 | 210 |

**Primer movimiento recomendado:** instrumentar los 6 eventos de arriba desde el lanzamiento, sin excepción — sin ellos, ninguna de estas 3 hipótesis es testeable y el resto de esta sección son solo suposiciones educadas.

---

## 6. Recomendaciones fuera del alcance de este documento (para decisión del founder / CTO / Dev)

- **Notificación de confirmación al cliente.** Es la brecha de confianza más grande del flujo actual. Dos rutas posibles, ninguna construida todavía: (a) el email mínimo de confirmación que el founder ya tiene identificado como pieza futura, o (b) un mensaje de WhatsApp automático al confirmar, que reutilizaría la infraestructura de bot ya prevista en el stack (sección 1 de `/CLAUDE.md`) y encajaría mejor con el posicionamiento "vía WhatsApp" del producto. Cualquiera de las dos cierra la brecha descrita en la sección 4. Requiere trabajo de backend nuevo — no incluido en el alcance de este documento.
- **Instrumentar tiempo medio de confirmación por tenant.** Solo con ese dato real se podría, en el futuro, mostrar un claim de tiempo de respuesta con prueba detrás (ej. "la mayoría de las solicitudes en {{tenant.name}} se confirman en X horas") — hoy sería un claim sin sostén y no se recomienda.
- **Exponer un canal de contacto público opcional del tenant** (distinto de `whatsappNumber`, que es interno) para poder ofrecer "contacta directamente" en los mensajes de error de límite alcanzado — hoy no es posible con el DTO actual.
- **Prueba social configurable por tenant** (una frase corta, un logo de "cliente desde 20XX", etc.) vía el mecanismo de configuración JSON por tenant ya previsto en la sección 2 de `/CLAUDE.md` — no inventar contenido de prueba social sin que el tenant la aporte.

---

## Checklist de calidad de este documento

- [x] Toda promesa de copy está verificada contra el contrato real de `08a`/`08b` — ninguna promete un estado, canal o dato que el backend no entregue.
- [x] Un solo mensaje, una sola acción por pantalla — el paso 4 no mezcla "éxito" con "próximos pasos ambiguos".
- [x] El lector está nombrado y su creencia de partida, explícita (sección 0).
- [x] Cada recomendación de trust signal cita el dato/mecanismo real que la sostiene, no una suposición.
- [x] Ningún claim de tiempo de respuesta o prueba social sin dato real detrás.
- [x] Métrica y forma de medirla, explícitas (secciones 0 y 5).
- [x] Terminología agnóstica de nicho en todo el copy (Service/Resource/Booking — nunca "cita médica", "corte", "mesa", etc.).

---

## Fast-follow: copy del grid vacío

**Contexto:** Diseño (`08d`, sección 7.2, fila "empty" y sección 14, punto 1) detectó que este documento no cubrió el caso en que, tras elegir `Service` y `Resource` en el Paso 2, el grid de horas queda completamente vacío porque ninguna franja de `{{tenant.businessHours}}` alcanza a cubrir `{{service.durationMin}}` ese día (ej. un servicio de 90 min en un negocio que cierra en 60 min). No es un error del sistema ni del cliente — es un resultado legítimo del cálculo, y el copy debe tratarlo con la misma calma que el resto del documento trata los estados sin acción de sistema disponible (comparar con el estado "0 servicios" del Paso 1, sección 2).

**Hallazgo para el CEO (antes del copy):** el founder dio como referencia de tono el texto *"No hay horarios suficientes para este servicio hoy. Prueba a seleccionar otro día en el calendario."* Verifiqué el wireframe completo del Paso 2 en `08d` sección 7 y el contrato de datos de `08a`/`08b`: **hoy no existe ningún selector de fecha, flecha de "día siguiente" ni calendario en el Paso 2** — el grid muestra únicamente la fila de chips de recurso (`Disponibilidad`) y el grid de horas, ambos calculados para el día actual. Tampoco existe un endpoint público con parámetro de fecha; el grid siempre se computa contra "hoy". La segunda frase de la referencia del founder asume una función de navegación por día que Diseño aún no ha especificado ni Backend expone. Esto no es un problema mío que resolver inventando un calendario — es una brecha de producto real que dejo señalada aquí para que el founder/CTO decidan si construirla (nota: como `businessHours` ya llega completo en el DTO del tenant, un selector de día futuro podría construirse sin un endpoint nuevo — dato relevante para esa decisión, no una promesa de este documento).

**Copy final (listo para usar):**

```
No hay horarios suficientes para este servicio hoy.
Prueba con un servicio más corto, o vuelve a intentarlo otro día.
```

**Por qué este texto y no la referencia literal del founder:**
- La primera frase se mantiene tal cual la propuso el founder — es honesta, nombra la causa real (el servicio, no el negocio, es lo que no cabe) sin usar jerga técnica ("duración", "franja horaria"), y sigue la misma disciplina de "explicar la causa real" que ya usan `VALIDATION_ERROR` y `CONFLICT` en la sección 3.
- La segunda frase sustituye "Prueba a seleccionar otro día en el calendario" (acción que la interfaz de hoy no ofrece) por dos acciones que sí son reales hoy mismo, sin necesitar ningún desarrollo nuevo:
  1. **"Prueba con un servicio más corto"** — siempre disponible: el cliente puede volver a elegir otro `Service` de los ya listados en el Paso 1. Es la acción más directa y más probable de convertir, porque no depende de cuántos `Resource` tenga el tenant.
  2. **"Vuelve a intentarlo otro día"** — es la única forma honesta de capturar el espíritu de "prueba otro día" del founder sin prometer un widget de calendario que no existe: como el grid siempre se recalcula contra el día en que se carga la página, volver a entrar mañana produce de forma natural una nueva comprobación contra otro día, sin necesitar ninguna acción de UI adicional.
- Deliberadamente **no** menciona a `Resource` ("prueba con otro profesional/sala") en el texto genérico: cuando `resources.length > 1`, la fila de chips ya está visible justo encima del grid (sección 7.1 de `08d`) y es autoexplicativa — no hace falta que el copy se lo explique al cliente, y hacerlo obligaría a mantener dos variantes de texto condicionadas a un conteo que Marketing no controla. Si Diseño prefiere una variante que sí lo mencione quede condicionada a `resources.length > 1`, es una decisión de implementación de UI, no de copy — este texto funciona igual de bien con uno o con varios recursos.
- Nunca usa "confirmado" ni promete una franja de tiempo — mantiene la misma disciplina léxica del resto del documento (sección 3).
- Tono informativo, no de alarma, coherente con el tratamiento visual que Diseño ya especificó para este estado (sin `--error-surface`/`--destructive`, mensaje centrado dentro del propio grid).
