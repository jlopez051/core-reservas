# Hito 13b — Firma de Marketing: copy pendiente del portal público

**Autor:** Departamento de Marketing (CMO), tarea `hito13-marketing-copy-signoff`.
**Fecha:** 2026-09-28, HEAD `5dc1484`. Trabajo en paralelo con `hito13-m6-future-dates` (otro VP,
mismo directorio de trabajo, sin git worktrees): por eso este documento es **modo B, solo texto** —
no toco `apps/web/lib/public-copy.ts` ni `apps/web/lib/booking-error-copy.ts`. El otro agente (o
Developers en un hito posterior) aplica estas cadenas exactamente como están mapeadas aquí, por
clave y archivo.

**Métrica que protege esta firma:** conversión del portal (`booking_submit_success ÷ portal_view`,
`08c` §0) y su guardarraíl (% de `PENDING` que el `Operator` confirma, `10b` §0). Ninguna cadena de
aquí cambia el flujo; el riesgo que cierro es de confianza: una palabra que sugiera "ya está
reservado/confirmado" cuando el sistema solo tiene un `PENDING` puede inflar la sensación de éxito
del cliente y, si el negocio rechaza después, sentirse como un engaño — eso es lo que castiga el
guardarraíl, no la conversión bruta.

**Disciplina aplicada a cada línea (`08c`, `10b` §4/§8):** "solicitar/solicitud" en todo el
pre-envío; "confirmar/confirmada" reservado a la acción del `Operator` humano, siempre con el
negocio como sujeto; nunca "libre", "disponible ahora" ni "quedan N" como afirmación de
disponibilidad en tiempo real (no hay endpoint de huecos libres); terminología agnóstica de nicho
(`Tenant/User/Resource/Service/Booking`, nunca "cita", "paciente", "corte", "doctor", "mesa",
"profesional", "sala" fuera de lo ya aprobado); promesa "solo 2 datos" (nombre y teléfono; email
opcional, nunca bloquea); sin cifras de tiempo de respuesta no medidas; sin marca de plataforma
visible al cliente.

---

## 1. Las 9 claves de `UNSIGNED_COPY_KEYS` (`apps/web/lib/public-copy.ts`)

Veredicto general: 8 de las 9 ya cumplen la disciplina tal como las escribió Developers — las firmo
**sin cambios**. Solo `ticket.time.value` necesita la variante adicional que pide el encargo (M6
cambia "hoy" por una fecha elegida).

| Clave | Texto actual (sin firma) | Firma | Texto final | Motivo |
|---|---|---|---|---|
| `ticket.title` | `Tu solicitud` | **Firmado, sin cambios** | `Tu solicitud` | Usa "solicitud", no "reserva"; es el encabezado del recibo persistente, coherente con `step3.cta`/`step3.expectation`. |
| `ticket.service` | `Servicio` | **Firmado, sin cambios** | `Servicio` | Etiqueta neutra, agnóstica (nombra la entidad `Service`, no un sinónimo de nicho). |
| `ticket.time` | `Horario` | **Firmado, sin cambios** | `Horario` | Coherente con `step2.h2` ("Elige tu horario de hoy"); no afirma disponibilidad, solo etiqueta el dato. |
| `ticket.contact` | `Contacto` | **Firmado, sin cambios** | `Contacto` | Etiqueta neutra para nombre/teléfono/email ya escritos; no introduce ningún dato nuevo. |
| `step2.group.morning` | `Mañana` | **Firmado, sin cambios** | `Mañana` | Agrupación horaria estándar, sin ambigüedad, sin nicho. |
| `step2.group.afternoon` | `Tarde` | **Firmado, sin cambios** | `Tarde` | Igual que arriba. |
| `ticket.change.time.aria` | `Cambiar horario` | **Firmado, sin cambios** | `Cambiar horario` | Nombre accesible del "Cambiar" de la línea de horario del recibo; mismo patrón que `step2.back` ("Cambiar servicio"), ya firmado. Cumple WCAG 2.5.3 (contiene el texto visible "Cambiar"). |
| `step2.loadError.title` | `No hemos podido cargar las opciones de {{tenantName}}.` | **Firmado, sin cambios** | `No hemos podido cargar las opciones de {{tenantName}}.` | Sigue el mismo patrón ya firmado de `step1.loadError.title` ("No hemos podido cargar los servicios de..."); "opciones" es el término correcto porque agrupa `Resource` (chips "¿Con quién o dónde?"), que no tiene una etiqueta de nicho fija. |
| `ticket.time.value` | `hoy a las {{time}}` | **Firmado + variante nueva para M6** | Ver abajo | El fragmento "hoy a las {{hora}}" ya estaba firmado en `08c`/`10b` como parte de `step3.summary`/`step4.body`; su composición en `ticket.time.value` hereda esa firma sin cambios **para el caso "hoy"**. Falta la variante para una fecha que no es hoy — la escribo abajo para que M6 no tenga que inventar copy. |

### 1.1 `ticket.time.value` — variante para un día que no es hoy (para M6)

`10b` §4 ya dejó especificada la sustitución exacta cuando exista selector de fecha (pie de la
tabla de Paso 3/Paso 4: *"sustituir 'hoy' por 'el {{weekday}} {{day}} de {{month}}' en
`step3.summary` y `step4.body`"*), con el mismo formato que ya usa `step2.dayLabel` ("Hoy,
{{weekday}} {{day}} de {{month}}"). Aplico la misma sustitución a `ticket.time.value`, que es la
composición de ese mismo fragmento para el recibo:

- **Hoy (sin cambios, ya firmado):** `hoy a las {{time}}`
- **Otro día (nuevo, firmado):** `el {{weekday}} {{day}} de {{month}} a las {{time}}`

Ejemplo con datos reales: "el lunes 5 de octubre a las 10:00". Nombre de clave sugerido para
Developers/M6 (no es una decisión mía de arquitectura, solo una propuesta para no romper la
convención de claves estables): `ticket.time.value.futureDate`, seleccionada por la misma condición
booleana que ya decide entre `step3.summary`/`step4.body` "hoy" vs. fecha (M6 la introduce). Ningún
otro texto de esta clave cambia: sigue sin decir "libre"/"disponible", sigue sin ID de reserva.

---

## 2. `OUTSIDE_BUSINESS_HOURS` (`apps/web/lib/booking-error-copy.ts`)

El título ya está aprobado por el founder (2026-09-18) y no lo toco. Firmo el cuerpo y la acción,
con un ajuste de claridad en el cuerpo (el "Elige otra" original no decía otra *qué*).

| Campo | Texto actual (sin firma) | Texto final (firmado) |
|---|---|---|
| `title` | `Ese horario queda fuera del horario del negocio.` | **Sin cambios — ya aprobado por el founder.** |
| `body` | `El negocio no recibe solicitudes a esa hora; puede que haya cambiado su horario desde que la elegiste. Elige otra y sigue con tu solicitud — tus datos no se han perdido.` | `El negocio no acepta solicitudes a esa hora; puede que su horario haya cambiado desde que la elegiste. Elige otro horario y sigue con tu solicitud — tus datos no se han perdido.` |
| `actionLabel` | `Elegir otro horario` | **Sin cambios** — ya coincide con el mismo botón que usan `VALIDATION_ERROR`/`CONFLICT`/`BOOKING_TOO_FAR_AHEAD`, consistencia de patrón entre errores. |

**Por qué el cambio de cuerpo:** "Elige otra" dejaba el sustantivo implícito (¿otra hora? ¿otro
día?); "Elige otro horario" lo hace explícito y empareja el verbo con el texto del botón que el
cliente va a pulsar justo después (mismo patrón de refuerzo texto-CTA que `08c` usa en
`CONFLICT`/`VALIDATION_ERROR`). "no recibe" → "no acepta" es un matiz menor de registro, no un
cambio de significado. Nada de esto introduce "libre"/"disponible ahora"/"confirmar" antes de
envío; sigue sin culpar al cliente (explica el motivo probable: el horario del negocio cambió).

---

## 3. `BOOKING_TOO_FAR_AHEAD` (`apps/web/lib/booking-error-copy.ts`)

Nada estaba aprobado. Firmo las 3 partes.

| Campo | Texto actual (sin firma) | Texto final (firmado) |
|---|---|---|
| `title` | `Todavía no aceptamos solicitudes para esa fecha.` | **Sin cambios.** Honesto, sin culpa, sin cifra concreta (el tope es configurable y el API no lo envía — cumple la restricción explícita de `apps/web/CLAUDE.md`). |
| `body` | `El negocio solo recibe solicitudes con pocos días de antelación. Elige un horario más cercano y sigue con tu solicitud — tus datos no se han perdido.` | `El negocio solo acepta solicitudes con unos días de antelación. Elige una fecha más próxima y sigue con tu solicitud — tus datos no se han perdido.` |
| `actionLabel` | `Elegir otro horario` | **Sin cambios por ahora** — ver nota para M6 abajo. |

**Por qué el cambio de cuerpo:** el problema real de este error es la **fecha** elegida (demasiado
lejana), no la hora del día — "un horario más cercano" mezclaba ambos conceptos. "una fecha más
próxima" nombra la causa exacta, coherente con el título. Sigue sin decir cuántos días exactos
admite el negocio (cifra no disponible en el cliente).

**Nota de coordinación para M6 (no aplico este cambio, lo señalo):** hoy este código no se dispara
desde la UI (el portal solo ofrece "hoy", `apps/web/CLAUDE.md` lo dice explícitamente) — este texto
queda listo para cuando M6 construya el selector de fecha. `actionLabel: "Elegir otro horario"`
lleva de vuelta al Paso 2, que hoy es solo horas; en cuanto el Paso 2 de M6 incluya también el
selector de día ("Elige el día y el horario", `10b` §4, variante *con selector*), **considerar
cambiar el label a "Elegir otra fecha"** para que el botón nombre la acción real (elegir día, no
solo hora). Es una decisión de M6/Developers sobre cuándo esa pantalla ya tiene selector de día, no
algo que deba forzar hoy sin ver esa UI construida.

---

## 4. Choque léxico reportado por Developers (`apps/web/CLAUDE.md`, Hito 12 M5 §12)

Dos frases firmadas en `08c`/`10b` para otro contexto llevan palabras que la disciplina léxica
prohíbe en el contexto real donde aparecen hoy. Developers las señaló como fuera de su mandato de
M5 (el test léxico del diccionario no las cubre porque viven en otro módulo). Las corrijo aquí.

### 4.1 `DEFAULT_COPY.body` (usado también por `NETWORK_ERROR` y `UNKNOWN`, misma constante)

**Ubicación exacta:** `apps/web/lib/booking-error-copy.ts`, constante `DEFAULT_COPY`, campo `body`
(línea 49 a fecha de este documento). Se reutiliza tal cual en `BOOKING_ERROR_COPY.NETWORK_ERROR` y
`BOOKING_ERROR_COPY.UNKNOWN` (líneas 123-124: `NETWORK_ERROR: DEFAULT_COPY, UNKNOWN: DEFAULT_COPY`)
— **un solo cambio en `DEFAULT_COPY.body` corrige los tres casos**, no hace falta tocar las otras
dos entradas.

| Antes | Después |
|---|---|
| `Puede que tu horario siga libre. Vuelve a intentarlo — no hace falta que rellenes el formulario de nuevo.` | `Tu solicitud no ha llegado a enviarse. Vuelve a intentarlo — no hace falta que rellenes el formulario de nuevo.` |

**Motivo:** "siga libre" es exactamente la afirmación de disponibilidad en tiempo real que `08c` §0
prohíbe ("no existe un endpoint de huecos libres... el copy nunca dice 'libre'"). Es además una
promesa que el sistema no puede sostener: tras un fallo de red no hay forma de saber si el horario
sigue disponible. El texto nuevo describe lo único que el sistema sabe con certeza (la solicitud no
salió) y mantiene la misma función de tranquilizar (los datos siguen ahí, no hace falta rellenar de
nuevo) sin inventar un dato sobre el estado del horario.

### 4.2 `CONFLICT.body`

**Ubicación exacta:** `apps/web/lib/booking-error-copy.ts`, entrada `CONFLICT` de
`BOOKING_ERROR_COPY`, campo `body` (línea 58 a fecha de este documento).

| Antes | Después |
|---|---|
| `Alguien ha reservado este horario segundos antes que tú. Elige otro y sigue tu solicitud — no se ha perdido nada de lo demás.` | `Alguien ha solicitado este horario segundos antes que tú. Elige otro y sigue tu solicitud — no se ha perdido nada de lo demás.` |

**Motivo:** "ha reservado" da por hecho un estado de `CONFIRMED` que el sistema no puede verificar
en este punto — el `409 CONFLICT` salta por solape contra CUALQUIER `Booking` activo del mismo
`Resource` (incluida otra solicitud `PENDING` de un tercero, según el anti-solapes de
`apps/api/CLAUDE.md`), no solo contra reservas ya confirmadas. "reservado" también es exactamente
la palabra que la disciplina de `08c` reserva para el estado que el sistema nunca otorga
automáticamente. "ha solicitado" es la descripción honesta y verificable de lo que en verdad
ocurrió (otra persona llegó antes con SU solicitud) y mantiene coherencia léxica con el resto del
embudo ("solicitar" es el único verbo del pre-envío). El título ("Justo se han adelantado.") y el
resto del cuerpo no cambian.

---

## 5. Checklist de calidad de esta firma

- [x] Cada clave mapeada por nombre exacto y archivo de destino — ningún texto "suelto".
- [x] Disciplina léxica de `08c`/`10b` §8 aplicada a las 9 claves + 2 errores nuevos + 2 correcciones.
- [x] Ninguna cifra de tiempo, ID de reserva ni afirmación de disponibilidad en tiempo real inventada.
- [x] Terminología agnóstica de nicho en las 13 cadenas tocadas por este documento.
- [x] La promesa "solo 2 datos" no se contradice en ninguna cadena.
- [x] Métrica y guardarraíl que esta firma protege, explícitos (encabezado).
- [x] Dos casos con "SIN CAMBIOS" declarado explícitamente donde el texto ya cumplía (título de
      `OUTSIDE_BUSINESS_HOURS`, `actionLabel` de ambos errores de horario) — no reescribo lo que ya
      funciona solo por firmarlo.
- [x] Cero cambios de estructura, props, nombres de componente o lógica: este documento es texto puro.
- [x] Coordinación explícita con M6 señalada donde el texto depende de una UI que ese hito construye
      (§1.1, §3), sin bloquear su trabajo ni asumir decisiones de UI que no me corresponden.
