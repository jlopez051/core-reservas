# Hito 9, Blueprint de Marketing — Notificaciones al Cliente Final (Confirmación / Rechazo de Reserva)

**Autor:** Departamento de Marketing (CMO), Task Force Core Reservas
**Estado:** Blueprint/documento de ideación — insumo directo para Developers en la fase de implementación de Hito 9. Sin código, sin HTML/CSS final.
**Fuentes de verdad:** `docs/hitos/08c_fase3_marketing_strategy.md` (ADN de voz y disciplina de honestidad de todo el Portal Público — este documento hereda literalmente sus reglas léxicas y no las repite sin razón) y `docs/hitos/08f_fase4_email_notification.md` (plantilla ya construida y verificada para el `Operator`, patrón visual de referencia). También se verificó `prisma/schema.prisma` en vivo para no prometer nada que el modelo de datos actual no sostenga.

---

## 0. Brief de partida

- **Métrica objetivo — "Reserva Confirmada":** tasa de entrega exitosa del email (piso técnico, instrumentable desde el día 1 reutilizando el patrón de log ya construido en Fase 4). Métrica de negocio aspiracional — tasa de no-shows en reservas `CONFIRMED` — **hoy no es instrumentable** (ver sección 0.1: el schema no tiene un estado `COMPLETED`/`NO_SHOW`). Se deja como recomendación de fast-follow, sección 8.
- **Métrica objetivo — "Rechazada / Sin Hueco":** tasa de recuperación = % de solicitudes `CANCELLED` cuyo `phoneNumber` genera una nueva `Booking` en el mismo `tenantId` dentro de las 72h siguientes. Es la métrica de negocio real de este email (evitar perder al cliente del todo) y es calculable **hoy mismo** con los datos que ya existen (`Booking` + `User`, sin evento nuevo que instrumentar).
- **El lector único — email "Confirmada":** el `User` que solicitó una reserva y, según el propio mensaje de éxito del Portal (08c, Paso 4), está esperando "que el negocio se ponga en contacto". Cree hoy que alguien le va a llamar o escribir por su cuenta — no sabe que este email es, de hecho, esa notificación. Necesita ver reflejados exactamente los datos que él mismo introdujo para confiar en que es real.
- **El lector único — email "Rechazada":** el mismo `User`, pero después de una respuesta negativa que no esperaba. Cree hoy que la puerta se ha cerrado y que tiene que buscar el servicio en otro sitio. No sabe que reintentar en el mismo Portal Público le cuesta menos de un minuto — porque nadie se lo ha dicho todavía.
- **Restricción heredada de 08c (no negociable):** el DTO público del `Tenant` nunca expone `whatsappNumber`. Esta restricción se extiende a estos 2 emails: **en ningún caso se ofrece un canal de contacto directo con el negocio.** Si el cliente no puede acudir a su cita confirmada, o quiere explicar su situación tras un rechazo, hoy no existe ningún canal para hacerlo desde esta superficie. Esto es un gap real, documentado en Riesgos — no se resuelve inventando un teléfono.
- **Restricción léxica heredada de 08c (sección 2, Paso 3):** "solicitar" es el verbo del pre-envío; "confirmar" se reserva para la acción del `Operator` humano. En estos 2 emails, por primera vez en todo el proyecto, la palabra "confirmado" se puede usar con el cliente de forma 100% honesta — es literalmente lo que acaba de ocurrir en el sistema (`status: CONFIRMED`). El email de rechazo, en cambio, evita deliberadamente tanto "rechazada" (suena a juicio sobre la persona) como "cancelada" (es la palabra de estado interno, jerga de sistema) — ver sección 4 para el razonamiento completo.

### 0.1 Hallazgo crítico (bloqueante para la implementación, no para este Blueprint)

Antes de entregar el copy, se verificó `prisma/schema.prisma` en vivo:

```prisma
model User {
  id          String   @id @default(uuid())
  tenantId    String
  name        String
  phoneNumber String
  createdAt   DateTime @default(now())
  ...
  @@unique([tenantId, phoneNumber])
}
```

**El `User` (cliente final) no tiene ningún campo de email hoy.** El Portal Público (08c, Paso 3) solo captura nombre y teléfono — es, de hecho, el argumento de venta ya publicado en el H1 ganador: *"Reserva en {{tenant.name}} con solo 2 datos: tu nombre y tu teléfono."* No hay ninguna dirección a la que estos 2 emails puedan enviarse todavía.

Esto **no invalida el encargo** — la tarea pide el copy en fase de Blueprint, precisamente para que Developers lo tenga listo en el momento en que se resuelva el canal — pero es un hallazgo que debía quedar señalado con la misma disciplina que 08c ya aplicó al detectar que el Paso 2 no tenía selector de día. Dos caminos reales, ninguno construido:

1. **Añadir un campo `email` opcional a `User`** (migración de schema — requiere aprobación explícita, gate 4.1 de `CLAUDE.md` raíz) y un campo opcional correspondiente en el Paso 3 del Portal. Recomendación de copy para ese campo, sección 0.2.
2. **Usar WhatsApp en vez de email** (la opción "b" que 08c sección 6 ya dejaba apuntada) — no requiere ningún dato nuevo, porque el `phoneNumber` ya se captura. Requiere la infraestructura de bot de WhatsApp que hoy aún no está construida (sección 3 de `CLAUDE.md` raíz).

Este Blueprint entrega el copy asumiendo el canal email (es lo que pide el encargo), pero el 90% del texto de ambos mensajes es reutilizable casi sin cambios si la decisión técnica final es WhatsApp en su lugar (fuera el "Asunto", que no aplica a WhatsApp). La decisión entre ambas rutas es del founder/CTO, no de Marketing — ver sección 8.

### 0.2 Copy adicional necesario para cerrar el gap (si se elige la ruta "email opcional")

Si Developers opta por el camino 1, aquí está el micro-copy para el campo nuevo del Paso 3, mantenido deliberadamente **opcional** — hacerlo obligatorio rompería la promesa ya publicada del H1 ("solo 2 datos"):

```
Tu email (opcional)
[campo de texto]
Te avisamos por aquí en cuanto {{tenant.name}} confirme o no pueda con tu horario.
```

Razón de cada decisión:
- **Opcional, nunca obligatorio:** el H1 ganador de 08c es una promesa ya en producción de "solo 2 datos". Convertir el email en obligatorio la rompería y exigiría reescribir esa pieza, que ya superó su propio proceso de headline matrix. Mejor ampliar la oferta sin tocar la promesa base.
- **Microcopy explica el beneficio, no pide el dato en abstracto:** en vez de "Email (opcional)" a secas, la línea de apoyo le dice al cliente *para qué* sirve dárselo — mismo patrón que 08c ya usa bajo el campo de teléfono ("Te contactaremos a este número si..."). Un campo opcional sin motivo visible tiene tasa de relleno más baja.
- **Verbo "avisamos", no "confirmamos" ni "notificamos":** "notificamos" es jerga de sistema; "confirmamos" en esta frase se refiere al acto del negocio, no a una promesa del email en sí — coherente con la distinción léxica de la sección 0.

Si `user.email` es `null` (cliente no lo rellenó), la implementación debe seguir el mismo patrón non-blocking ya construido en `notification.service.ts` (Fase 4): comprobar destinatario, si no hay, loguear sin PII y omitir el envío sin error — no bloquear ni degradar el flujo de `PATCH` del `Operator` que cambia el estado del `Booking`.

---

## 1. Arquitectura de confianza — Email "Reserva Confirmada"

| Ansiedad del cliente | Cómo la resuelve el copy | Dónde | Por qué (grounded) |
|---|---|---|---|
| "¿Esto es de verdad, o es spam/phishing?" | Mismo header oscuro "Core Reservas" + nombre exacto del `Tenant` que el `Operator` ya recibió en Fase 4 | Header, primera línea visible | Reutilizar el mismo activo visual ya verificado (08f) reduce la sospecha de un remitente desconocido — el cliente puede reconocer el patrón si alguna vez vio el Portal. |
| "¿Confirmaron lo mismo que yo pedí?" | Tabla de datos con Servicio / Hora / Con, reflejando literalmente lo que el cliente introdujo en el Paso 3 del Portal | Cuerpo | Cierra la "brecha de confianza" nombrada en 08c sección 4 — el cliente necesita ver sus propios datos, no un ID inventado (el backend nunca genera ninguno, 08c Paso 4). |
| "¿Tengo que hacer algo más (pagar, confirmar yo también)?" | Frase explícita "No tienes que hacer nada más" + reutilización literal de "Se paga en el negocio, no aquí" | Cierre del cuerpo | Reutiliza el trust signal ya validado en 08c sección 1 en vez de inventar uno nuevo — consistencia de marca entre Portal y email. |
| "¿Puedo cancelar o cambiar si no puedo ir?" | **No se ofrece ningún canal.** Se documenta como gap real, no se resuelve con copy. | — (ver Riesgos) | El DTO público nunca expone un canal de contacto del negocio (08c sección 1) y el Portal no tiene función de cancelación por el cliente hoy. Inventar un botón "Cancelar" sería una promesa que el backend no puede cumplir — mismo estándar que prohíbe prometer SLA o canal ficticio en 08c sección 4. |
| "¿Me va a seguir escribiendo esta empresa con más cosas?" | Footer neutro "Aviso automático de Core Reservas. No respondas a este email." — texto idéntico al ya usado en Fase 4 | Footer | Señala transaccional, no marketing. Coherencia exacta con el email que ya recibe el `Operator`. |

---

## 2. Copy completo — Email "Reserva Confirmada"

### Matriz de titulares (Asunto)

| # | Ángulo | Asunto | 4U | Top 3 |
|---|---|---|---|---|
| 1 | Beneficio | Confirmado: tu reserva en {{tenant.name}} | 4/4 | ★ |
| 2 | Dolor | Ya no tienes que esperar respuesta de {{tenant.name}} | 2/4 | |
| 3 | Curiosidad | Tenemos novedades sobre tu solicitud en {{tenant.name}} | 1/4 | (descartado: ocultar una buena noticia detrás de curiosidad es deshonesto con el propio mensaje) |
| 4 | Prueba/número | Tu reserva del {{fecha}} a las {{hora}} ya está confirmada | 4/4 | ★ |
| 5 | Cómo-hacer | Así queda tu reserva confirmada en {{tenant.name}} | 2/4 | |
| 6 | Pregunta | ¿Todo listo para tu cita en {{tenant.name}}? | 2/4 | |
| 7 | Contrarian | No hace falta que hagas nada más: tu reserva ya está confirmada | 3/4 | ★ |
| 8 | Urgencia | — (descartado: la urgencia no aplica a una buena noticia ya cerrada, mismo criterio que 08c aplicó al Paso 4 de éxito) | — | |
| 9 | Comparación | — (descartado: no hay elemento de comparación relevante) | — | |
| 10 | Historia | {{tenant.name}} ha confirmado tu reserva | 3/4 | |

**Ganador:** **"Confirmado: tu reserva en {{tenant.name}}"** — la palabra que resuelve la ansiedad número uno del cliente ("¿es de verdad?") aparece en la primera posición, visible incluso en la vista previa de notificación del móvil antes de abrir el email. Es también la primera vez en todo el proyecto en que "confirmado" se usa con el cliente sin faltar a la verdad — es literalmente lo que acaba de pasar.

**Preheader (texto de vista previa):** "Tu reserva en {{tenant.name}} ya está confirmada. Aquí tienes los detalles."

### Cuerpo del mensaje (texto final, listo para usar)

```
Confirmado: tu reserva en {{tenant.name}}

Hola {{user.name}},

Tu reserva en {{tenant.name}} está confirmada.

Servicio   {{service.name}}
Hora       {{fecha}} a las {{hora}}
Con        {{resource.name}}

No tienes que hacer nada más. Te esperamos.
Recuerda: se paga en el negocio, no aquí.

Este es un aviso automático de Core Reservas. No respondas a este email.
```

**CTA:** ninguno. Decisión deliberada, no un olvido — no hay ninguna acción real que el sistema permita al cliente ejecutar desde aquí (no puede cancelar ni modificar su reserva vía Portal hoy). Añadir un botón sin una acción real detrás rompería el estándar de honestidad de todo el proyecto (08c, regla general de la sección 1).

**Notas para Developers, sobre este mismo texto:**
- La fila **"Con" (`{{resource.name}}`) es condicional**: mostrarla solo si el `Tenant` tiene más de un `Resource` activo (`resources.length > 1`). Mismo criterio condicional que 08c ya estableció en su fast-follow para la fila de chips del Paso 2 — con un único recurso, nombrarlo no añade información. El umbral exacto es una decisión de Diseño/Dev, no de copy.
- `{{fecha}}` y `{{hora}}` se formatean en la timezone del `Tenant`, mismo patrón ya verificado en Fase 4 (`Intl.DateTimeFormat("es-ES", {timeZone: tenant.timezone, ...})`, con el fallback ya construido a ISO string si la timezone resultara inválida) — no hace falta resolver esto de nuevo, es el mismo código.
- La línea "Recuerda: se paga en el negocio, no aquí." se omite si el `Service` no tiene precio visible en el catálogo del `Tenant` (edge case ya contemplado en 08c Paso 1) — decisión de Dev, el copy funciona igual sin ella.

---

## 3. Arquitectura de confianza — Email "Rechazada / Sin Hueco"

Este es el email delicado del par: el cliente esperaba un sí. El encargo es explícito en que el marco tiene que ser limitación de agenda del negocio, nunca fallo del cliente ni error del sistema.

| Ansiedad del cliente | Cómo la resuelve el copy | Dónde | Por qué (grounded) |
|---|---|---|---|
| "Me han dicho que no — ¿qué hice mal?" | Frase explícita: "Esto no significa que hayas hecho nada mal" + encuadre "la agenda del negocio no encaja" | Cuerpo, justo después del hecho | Encuadra la causa como capacidad del negocio, nunca como error o culpa del cliente — instrucción explícita del encargo. |
| "¿A cuál de mis solicitudes se refiere esto?" (el sistema permite hasta 3 `PENDING` simultáneas por cliente, 08c `PENDING_LIMIT_REACHED`) | Mini-resumen con Servicio + Hora, al principio del mensaje, antes de cualquier explicación | Cuerpo, primera sección | Sin un ID de reserva (el backend nunca genera uno, 08c Paso 4), repetir servicio+hora tal cual se solicitaron es el único ancla honesta de identificación disponible. |
| "Esto es un callejón sin salida, ¿qué hago ahora?" | Un único CTA accionable: "Buscar otro horario en {{tenant.name}}", enlazando al mismo Portal Público | Cuerpo, único CTA del mensaje | Es la única alternativa real hoy — no existe lista de espera ni ningún mecanismo alternativo (restricción explícita del encargo). Dejar al cliente sin ninguna acción sería peor que ofrecer la única puerta real que existe. |
| "¿Puedo hablar con alguien para explicar mi situación o pedir otro hueco directamente?" | No se ofrece — mismo gap que en el email de Confirmada | — (ver Riesgos) | Mismo razonamiento: el DTO público nunca expone un canal de contacto del negocio en esta superficie (08c sección 1). |
| "Si vuelvo a intentarlo, ¿tengo que rellenar todo otra vez desde cero?" | Se afirma solo lo verificable: "Sigue tardando menos de un minuto: solo tu nombre y tu teléfono" — **sin** prometer que los datos queden precargados (el Portal no tiene sesión ni memoria entre visitas) | Cuerpo, justo antes del CTA | No prometer un autorelleno que el sistema no tiene — mismo estándar de "no prometas lo que el backend no cumple" que rige todo el proyecto. |

---

## 4. Copy completo — Email "Rechazada / Sin Hueco"

### Por qué ni "Rechazada" ni "Cancelada" en el asunto

"Rechazada" suena a un juicio sobre la persona, no sobre el hueco de agenda — exactamente lo que el encargo pide evitar. "Cancelada" es la palabra de estado interno del sistema (`status: CANCELLED`) — jerga de backend, prohibida en superficie de cliente por la propia constitución del proyecto (sección 2 de `CLAUDE.md` raíz, extendida aquí por analogía a lenguaje de sistema en general). El asunto ganador usa en su lugar una construcción de hecho neutro: "no hemos podido confirmar".

### Matriz de titulares (Asunto)

| # | Ángulo | Asunto | 4U | Top 3 |
|---|---|---|---|---|
| 1 | Beneficio falso | ~~Buenas noticias: puedes elegir otro horario en {{tenant.name}}~~ | — | (descartado: abrir una mala noticia con "buenas noticias" es manipulador, viola el estándar de honestidad del proyecto) |
| 2 | Dolor | Tu horario en {{tenant.name}} ya no está disponible | 3/4 | ★ |
| 3 | Curiosidad | — (descartado: ocultar una mala noticia detrás de curiosidad es la falta de respeto que 08c ya evitó en su propio Paso 4) | — | |
| 4 | Prueba/número | Novedades sobre tu solicitud del {{fecha}} | 1/4 | |
| 5 | Cómo-hacer | Cómo elegir otro horario en {{tenant.name}} | 2/4 | (salta a la solución antes de reconocer el hecho — tono seco) |
| 6 | Pregunta | ¿Buscamos otro horario en {{tenant.name}}? | 3/4 | ★ |
| 7 | Contrarian | — (no aplica un ángulo contrarian honesto aquí) | — | |
| 8 | Urgencia | — (descartado: urgencia sobre una mala noticia se percibe como presión, no como ayuda) | — | |
| 9 | Comparación | — (no hay elemento de comparación relevante) | — | |
| 10 | Historia | No hemos podido confirmar tu solicitud en {{tenant.name}} | 4/4 | ★ |

**Ganador:** **"No hemos podido confirmar tu solicitud en {{tenant.name}}"** — plantea el hecho sin rodeos ni eufemismos, usa "no hemos podido" (limitación externa, sujeto = negocio) en vez de "rechazamos tu solicitud" (sujeto = decisión activa contra el cliente), y evita tanto la connotación de juicio personal como la jerga de estado interno. Es la opción más alineada con la instrucción explícita del encargo de no enmarcar esto como un fallo de nadie.

**Preheader:** "Este horario ya no está disponible, pero puedes elegir otro en menos de un minuto."

### Cuerpo del mensaje (texto final, listo para usar)

```
No hemos podido confirmar tu solicitud en {{tenant.name}}

Hola {{user.name}},

Tu solicitud no ha podido confirmarse:

Servicio   {{service.name}}
Hora       {{fecha}} a las {{hora}}

{{tenant.name}} no tiene disponibilidad para ese horario. Esto no
significa que hayas hecho nada mal — a veces la agenda del negocio
no encaja con la hora solicitada.

Puedes elegir otro horario en {{tenant.name}} ahora mismo. Sigue
tardando menos de un minuto: solo tu nombre y tu teléfono.

[Botón: Buscar otro horario en {{tenant.name}}]

Este es un aviso automático de Core Reservas. No respondas a este email.
```

**CTA:** **"Buscar otro horario en {{tenant.name}}"** → enlaza a `core-reservas.com/{{tenant.slug}}` (el mismo Portal Público, sin ningún endpoint nuevo). Verbo "buscar", no "reservar" ni "confirmar" — mantiene la disciplina léxica de 08c sección 2, Paso 3 (esos dos verbos siguen reservados para su significado exacto de estado). Único CTA del mensaje, ninguna acción compite con él.

**Notas para Developers, sobre este mismo texto:**
- El enlace del botón debe llevar parámetros UTM para poder medir la métrica de recuperación de la sección 0 sin trabajo de instrumentación adicional en el Portal: `?utm_source=email&utm_medium=transactional&utm_campaign=booking_rejected_recovery`. Se correlaciona directamente con el evento `portal_view` ya definido en 08c sección 5.
- El resumen (Servicio/Hora) va **antes** de la frase de explicación, no después: si el cliente tiene más de una solicitud `PENDING` a la vez (hasta 3 son posibles, 08c `PENDING_LIMIT_REACHED`), necesita saber primero a cuál de ellas se refiere este email antes de leer nada más.
- El bloque/botón de este email debe usar un color neutro, **nunca rojo** — mismo estándar exacto que 08c sección 2 (Paso 4) fijó para el badge "Pendiente de confirmación": es información de proceso, no una alerta de error.

---

## 5. Nota de estructura visual esperada (para Developers — no es HTML final)

Ambos templates deben sentirse parte del mismo sistema que ya recibió el `Operator` en Fase 4 (`infrastructure/email/templates/new-booking-pending.template.ts`), reutilizando su misma anatomía verificada en Gmail/Outlook/Apple Mail:

1. **Header oscuro** (`background-color:#111827`), texto blanco "Core Reservas" — idéntico al de Fase 4.
2. **Etiqueta pequeña gris uppercase** con `{{tenant.name}}` justo encima del H1 — mismo patrón que ya usa Fase 4 para dar contexto de marca antes del titular.
3. **H1** con el titular de la sección 2 o 4 según el email.
4. **Párrafo de cuerpo** con el texto final de cada sección.
5. **Tabla de datos** con el mismo patrón visual de Fase 4 (etiqueta gris uppercase a la izquierda, valor negro en negrita a la derecha, fila alterna con fondo `#f9fafb`) — 2 o 3 filas según el email (ver notas de cada sección para las filas condicionales).
6. **Footer** con el mismo disclaimer gris claro, texto idéntico al de Fase 4: "Este es un aviso automático de Core Reservas. No respondas a este email."

**Diferencias nuevas respecto a Fase 4** (sugerencias de Diseño, no requisitos de copy):
- **Confirmada:** puede llevar un pequeño acento de color usando `tenant.primaryColor` (ya disponible vía el DTO público, mismo mecanismo de variables CSS que 08c sección 1 cita para el Portal) — por ejemplo, un check junto al H1. El email de Fase 4 fue deliberadamente neutro porque iba al `Operator`, no al cliente; este sí puede llevar la marca del negocio.
- **Rechazada:** el botón CTA debe usar el mismo estilo del botón primario que ya tiene el Portal Público en su Paso 3 ("Enviar solicitud de reserva") — mantiene consistencia de marca entre el Portal y el email. El resto del mensaje se mantiene neutro, sin rojo ni iconografía de error.

---

## 6. Instrumentación y métricas de éxito

| Email | Métrica | Cómo se mide | Disponible hoy |
|---|---|---|---|
| Confirmada | Tasa de entrega exitosa (piso técnico) | Mismo patrón de log ya construido en `notification.service.ts` (Fase 4): éxito/fallo de Resend por `tenantId`/`bookingId`, sin PII | Sí — reutiliza código existente |
| Confirmada | Tasa de no-shows en reservas `CONFIRMED` (métrica de negocio real) | Requiere un estado nuevo (`COMPLETED`/`NO_SHOW`) que `BookingStatus` no tiene hoy (`PENDING`\|`CONFIRMED`\|`CANCELLED` únicamente, verificado en `schema.prisma`) | **No** — fast-follow, sección 8 |
| Rechazada | Tasa de recuperación: % de `phoneNumber` con una `Booking` `CANCELLED` que generan una nueva `Booking` en el mismo `tenantId` dentro de 72h | Query directa sobre `Booking` + `User` ya existentes (join por `phoneNumber`+`tenantId`, comparar `createdAt`) — sin evento nuevo | Sí — solo requiere el query, no instrumentación nueva |
| Rechazada | Clics en el CTA de recuperación | Parámetro UTM del enlace (sección 4) correlacionado con `portal_view` (evento ya definido en 08c sección 5) | Sí, en cuanto el link lleve el UTM |

---

## 7. Riesgos (para revisión humana)

- **Bloqueante de producto:** ninguno de los dos emails puede implementarse hoy sin resolver el hallazgo de la sección 0.1 (`User` no tiene email). Requiere decisión explícita del founder/CTO entre migración de schema (gate 4.1) o ruta WhatsApp.
- **Gap de canal de contacto:** ni el email de Confirmada ni el de Rechazada ofrecen ninguna forma de que el cliente hable con el negocio (no-show, explicar su situación, pedir otro hueco directamente) — hereda la misma limitación del DTO público que ya documentó 08c. No se resolvió aquí porque inventar un canal ficticio violaría el estándar de honestidad del proyecto; queda como gap conocido, no como omisión.
- **Revisión legal recomendada:** ninguna de las dos plantillas incluye ningún claim nuevo más allá de los ya aprobados en 08c (nada de SLA, nada de canal de contacto, nada de prueba social) — bajo riesgo legal esperado, pero conviene que Legal confirme que un campo de email opcional (sección 0.2) no requiere una actualización de la política de privacidad antes de construirse.
- **Riesgo de tono:** el email de Rechazada es el más delicado del par. Se recomienda una revisión humana final de founder/CX antes de publicar, específicamente sobre el balance entre reconocer la decepción y no sonar excesivamente disculpatorio (la disciplina "adjetivos son sospechosos" del departamento ya se aplicó al redactarlo, pero es un juicio de tono que vale una segunda lectura humana).

---

## 8. Fuera de alcance de este documento (para decisión del founder / CTO / Dev)

- **Resolver el hallazgo de la sección 0.1** — añadir `email` opcional a `User` (migración, gate 4.1) o construir la ruta WhatsApp en su lugar. Ninguna de las dos se ejecutó ni se propuso ejecutar aquí.
- **Instrumentar un estado `COMPLETED`/`NO_SHOW`** en `BookingStatus` para poder medir la métrica de negocio real del email de Confirmada (hoy solo se puede medir el piso técnico de entrega). Requiere migración de schema, gate 4.1.
- **Actualizar el texto del Paso 4 del Portal Público** (08c sección 2): hoy promete "se pondrá en contacto contigo al {{phoneNumber}}", lo cual sigue siendo cierto en espíritu (el negocio puede seguir llamando), pero en cuanto estos emails se implementen convendría que ese texto mencione también el aviso automático, para que el cliente no se sorprenda de recibir un email en vez de una llamada. Cambio de copy menor, no incluido en este documento porque depende de qué canal final se elija (sección 0.1).
- **Tracking de aperturas/clics** vía Resend — ya señalado como pendiente en Fase 4 (08f sección 9), sigue pendiente aquí. La métrica de recuperación de la sección 6 no depende de esto (usa una query directa sobre `Booking`), pero enriquecería la medición.

---

## Checklist de calidad de este documento

- [x] Toda promesa de copy está verificada contra el schema real (`prisma/schema.prisma`) y contra 08c/08f — ninguna promete un canal, dato o estado que el sistema no tenga hoy.
- [x] Un solo mensaje, una sola acción por email — Confirmada no lleva CTA (decisión deliberada, justificada); Rechazada lleva exactamente uno.
- [x] El lector está nombrado y su creencia de partida, explícita, para cada uno de los 2 emails (sección 0).
- [x] Cada decisión de copy cita el dato/mecanismo real que la sostiene, no una suposición (secciones 1, 3).
- [x] Ningún claim de tiempo de respuesta, canal de contacto o prueba social sin dato real detrás.
- [x] Métrica y forma de medirla, explícitas para ambos emails, incluyendo qué es instrumentable hoy y qué no (secciones 0 y 6).
- [x] Terminología agnóstica de nicho en todo el copy (Service/Resource/Booking — nunca "cita médica", "corte", "mesa", etc.).
- [x] El hallazgo bloqueante (falta de email en `User`) se señala con la misma disciplina que 08c aplicó a sus propios gaps de producto, en vez de asumirlo en silencio.
