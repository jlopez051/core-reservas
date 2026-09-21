# Hito 11, Marketing: qué falta para un producto pulido y lanzable a un primer cliente real

**Autor:** CMO. **Estado:** opinión/decisión para el founder, solo lectura del repo (HEAD `fdc9379`). Sin bot de WhatsApp (aparcado). Sin cifras de mercado ni de conversión: no hay tráfico ni datos.
**Métrica de este hito:** un primer Tenant real recibe solicitudes reales y sus Users reciben el aviso por email. Guardarraíl: % de `PENDING` que el negocio resuelve. **Lector único:** el dueño-operador de un negocio pequeño, que hoy gestiona reservas por mensaje o llamada y cree que "un sistema nuevo me da más trabajo del que quita".
**Verificado hoy en código (algunos informes 10b/09b están desfasados):** el portal sigue siendo solo "hoy" y sin botón atrás; la zona horaria (H8 de 10b) ya está resuelta por `09h` (`business-hours.ts:10-13,109`).

## 1. Qué percibe hoy cada lector: promesa vs. realidad

### Cliente final (portal + emails)
| Promesa (copy real) | Realidad | Fricción |
|---|---|---|
| "Reserva en {name} con solo 2 datos" (`portal-header.tsx:50`) | Solo se puede pedir para hoy y ningún texto lo dice (`business-hours.ts:9-11`; el texto vacío `time-slot-grid.tsx:25-31` culpa a "hoy" solo al final) | Comprensión: quien mira de noche para mañana cae en un callejón. Es el mayor riesgo de abandono silencioso y ahora es de viabilidad, no de estilo |
| "Te avisamos por aquí en cuanto {name} confirme" (`step3-contact.tsx:176`) | El envío por Resend funciona (el founder confirma que llegó a un buzón, probado una vez con la cuenta propietaria; dato suyo, no verificado por mí). Pero el remitente es el sandbox `Core Reservas <onboarding@resend.dev>` (`.env.example`) y la entrega a direcciones de terceros sigue sin probarse | Confianza: la promesa es viable, pero solo está probada hacia la cuenta propietaria. Si a un cliente real no le llega, el campo visible es peor que no tenerlo: hay que probarlo con un tercero antes del piloto |
| Portal sin marca de plataforma (`08d` §0, 10b R8) | Los dos emails al cliente llevan cabecera "Core Reservas" y pie "aviso automático de Core Reservas" (`booking-confirmed.template.ts`, `booking-cancelled.template.ts`); remitente `onboarding@resend.dev` | Confianza: el cliente conoce a {name}, no a "Core Reservas". Parece phishing. **Error mío de 09b §1/§5**: reutilicé la cabecera del email del Operator sin contrastarla con la regla marca blanca |
| "Sigue tardando menos de un minuto" (email de rechazo, cuerpo y preheader) | Cero datos de tiempo. 10b R4 ya mandó retirarlo; sigue en producción de plantilla | Claim sin prueba, contra el estándar del departamento |
| "Confirmado... {fecha} (Europe/Madrid)" (`format-email.ts`) | Se muestra el nombre IANA de la zona al cliente | Comprensión: jerga. Mostrar zona solo si difiere de la del dispositivo, o no mostrarla |
| Email "Confirmado" + "Te esperamos" | Un `CONFIRMED -> CANCELLED` por el negocio **no envía nada** (`booking.service.ts:164-182`, solo desde `PENDING`) | Confianza: el cliente conserva un "Confirmado" ya falso. Riesgo de no-show por culpa del sistema |
| Paso 4: "se pondrá en contacto contigo al {teléfono}" | No menciona el email ni el día (`step4-confirmation.tsx:38-46`); no hay canal para hablar con el negocio (08c §1) | El cliente que no puede acudir no tiene a quién avisar |
| Servicios no cargan: "no tiene servicios disponibles" (`page.tsx:78` -> `step1-service.tsx:23-32`) | Un fallo de red se disfraza de afirmación falsa sobre el negocio | Callejón sin botón "Reintentar" |
| Datos personales (teléfono + email) | Frase "Tu número solo lo verá..." no menciona el email; no hay aviso/política de privacidad enlazada (grep en `app/components`: 0) | Confianza y legal. Bloquea a un negocio serio |

Lo que funciona y hay que conservar: verbo "solicitar" vs "confirmar", badge ámbar, errores por `error.code` (`booking-error-copy.ts`), email opcional sin bloquear, nombre por reserva.

### Operator / dueño del negocio (emails + dashboard + alta)
| Pantalla / pieza | Realidad (copy real) | Fricción |
|---|---|---|
| Email "Nueva solicitud pendiente" (`new-booking-pending.template.ts`) | Muestra servicio, hora, nombre; "la confirmes o la canceles desde tu panel". Sin teléfono, sin enlace al panel | Promesa incumplida hacia el cliente: para "contactar al teléfono" el Operator no lo ve en la tarjeta de reserva (grep de `phone` en `booking-agenda-view`/`booking-calendar-view`: 0); solo en `/clients`. El email tampoco lleva CTA |
| Dashboard `/` | "Citas de hoy", "Citas del día" (`page.tsx:335`); subtítulo con texto de especificación interna: "'Recursos'/'Servicios' inactivos en una reserva histórica se muestran con un texto de aviso..." (`:290`); "Ingresos proyectados" sin moneda; menú "Dashboard" (`sidebar.tsx:58`) | Comprensión: "cita" rompe la agnosticidad que exige `CLAUDE.md` §2 (10b ya prohíbe "cita"); el subtítulo es texto de desarrollador en una pantalla de cliente. Es la primera pantalla que ve el dueño |
| Login (`login/page.tsx`) | "Inicia sesión como Operator de tu negocio", campo "Tenant", placeholder `acme-salon` / `admin@acme-salon.example`; sin recuperar contraseña (0 rutas de reset en `apps/api/src/routes`) | Jerga interna y un placeholder de nicho ("salon"). El dueño no sabe qué es su "Tenant"; olvidar la contraseña = llamar al founder |
| Alta de un Tenant nuevo | Solo `POST /api/tenants` con `X-Platform-Key` (`tenant.routes.ts:44`); primer Operator solo con script `seed:operator` (`apps/api/scripts/seed-operator.ts`). Nombre, slug, zona, **horario** y `whatsappNumber` no se editan desde ninguna pantalla; Ajustes solo edita logo (URL pegada a mano) y colores; "Aún no se usa... se guarda para uso futuro" para el secundario (`settings/page.tsx:311`) | El onboarding hoy es cirugía del founder. Un dueño no puede corregir su horario, que es lo que genera todos los huecos del portal |
| Servicios/Recursos vacíos | "Todavía no hay servicios." (`services/page.tsx`); nada le dice que su portal muestra al cliente "todavía no tiene servicios" | No hay checklist ni estado "tu portal está listo". Nadie le da el enlace `/{slug}` (el dashboard no muestra el slug: grep 0) |

## 2. "Pulido y lanzable": lista priorizada (esfuerzo relativo S/M/L)

**BLOQUEANTE** (sin esto no se debe poner un cliente real delante)
| # | Pieza | Esf. | Nota |
|---|---|---|---|
| B1 | Dominio verificado en Resend y remitente con nombre del Tenant, y una prueba de entrega a una dirección de tercero (el envío ya funciona) | S (founder) | Decisión del founder, no de código. Antes del primer piloto: sin dominio, la entrega a terceros no está garantizada |
| B2 | Emails al cliente sin marca "Core Reservas": cabecera y pie con `tenant.name`; quitar "menos de un minuto"; sin IANA | S | Reescritura de plantillas, cero gates. Corrijo aquí 09b |
| B3 | Fechas futuras + tope de antelación (10b P2; CEO H1) | L | Sin esto el portal solo sirve a demanda del mismo día. Va con la pasada `appsec-review` del CEO antes de exponerlo |
| B4 | Callejones del portal: "hoy" explícito, 3 vacíos distintos, error de red != "sin servicios", atrás/"Cambiar servicio" (10b P0) | M | Copy ya escrito en 10b §4; solo front |
| B5 | El Operator ve teléfono y email en la reserva, y el enlace de su portal en el dashboard | S | Datos ya en `userMap`; sin endpoint nuevo (a confirmar por Dev) |
| B6 | Aviso de privacidad mínimo enlazado desde el paso 3 (teléfono + email) | S redactar / M revisión Legal | **Requiere revisión humana (Legal)**; quién es responsable del tratamiento lo decide el founder |
| B7 | Alta asistida (concierge) documentada: runbook de 1 página + prueba de extremo a extremo con un email a una dirección de tercero | S | El founder la ejecuta; verificar horario, zona, 1 Resource, 1 Service, enlace, un envío y un "Confirmar" |

**IMPORTANTE** (semanas 1-4 del piloto)
| # | Pieza | Esf. |
|---|---|---|
| I1 | Paso 4 con día + línea de email ("También te avisaremos por email a...") y frase de expectativa junto al CTA (10b C2/E1/E2) | S |
| I2 | Dashboard y login en lenguaje del dueño: "Reservas de hoy" (no "citas"), quitar subtítulo interno, moneda, "Panel", "Administrador" en vez de "Operator/Tenant", placeholder neutro | S |
| I3 | Email al cliente si el negocio cancela una reserva `CONFIRMED`; requiere decisión del founder (hoy aprobado solo desde `PENDING`) | M |
| I4 | Email al Operator con teléfono del cliente y botón "Abrir panel" | S |
| I5 | Editar horario, nombre y zona desde Ajustes (hoy solo `platformAuth`) | L (gate 4.4/4.3) |
| I6 | Recuperar contraseña | M (gate 4.3, auth) |
| I7 | Metadatos OG con `name`/`logoUrl` y verificación del pliegue en 360x640 real (10b T4/T6) | S |
| I8 | Diccionario de copy centralizado (10b T3), base de cualquier override | M |

**DESEABLE** (después del piloto): Dirección B y copy/prueba social por Tenant (gate 4.4), uso de `secondaryColor`, cancelación por el cliente, recordatorio al cliente, subir logo en vez de pegar URL (L, dependencia/almacenamiento), aviso al Operator si un `PENDING` envejece (umbral lo fija el founder).

## 3. Medición realista (sin inventar cifras)

**Primaria:** solicitudes enviadas con éxito / visitas al portal. **Guardarraíl:** % de `PENDING` que el negocio resuelve, y en cuánto tiempo. Con **un** Tenant piloto el tráfico será demasiado bajo para leer un embudo paso a paso ni para A/B (10b T-3/T-4/T-5 no son contrastables ahora): se decide por criterio y por observación, no por test.

**Sin gate, disponible desde el día 1 del piloto:**
- **Base de datos (lectura):** por Tenant y semana, `Booking` creadas, % que pasan a `CONFIRMED`/`CANCELLED`/siguen `PENDING`, y `updatedAt - createdAt` de las resueltas como proxy del tiempo de respuesta (imperfecto: `updatedAt` cambia con `COMPLETED`). Limitación: `Booking` no tiene campo `source`; no distingue portal de "Nueva reserva" manual salvo que Dev confirme que `contactName` solo lo rellena el portal (no verificado).
- **Panel de Resend:** entregados/rebotes por email. Es la medida honesta de si el aviso llega a terceros (B1). No requiere código.
- **Logs de acceso del hosting/proxy:** `GET /api/public/tenants/:slug` ~ visitas; `POST .../bookings` + código ~ intentos, éxitos y errores. No verifiqué que existan (no hay despliegue, CEO H6; `app.ts` no registra peticiones). Incluye bots y recargas: es una aproximación.
- **Observación directa (lo más informativo con pocos datos):** ver a 5 clientes reales del piloto reservar (pantalla compartida, con su permiso) y una entrevista de 15 min al dueño en la semana 2. Después, `customer-research` sobre lo recogido.

**Con gate (no dispararlo aún):** eventos de cliente `portal_view`, `step_view`, `booking_submit_*` (08c §5, 10b §5.1). Endpoint propio = **gate 4.4**; SDK de terceros = **gate 4.2** (+ Legal por consentimiento). Recomiendo que el founder lo apruebe solo cuando haya más de un Tenant con tráfico sostenido y una pregunta concreta que los logs no respondan. Discrepo de 10b §5.2 y del CEO §4.3 en que sea urgente capturar "línea base del portal actual": ese portal (solo hoy, sin atrás) no es el que se lanza, y su línea base con un piloto es ruido. Los umbrales de "esto funciona / revertir" los fija el founder **antes** del piloto; yo no los invento.

## 4. Posicionamiento y primeros clientes

**Qué es hoy el producto (solo lo que existe):** un enlace de solicitud de reservas con marca del negocio + un panel donde el dueño confirma o rechaza + aviso por email al cliente. No hay bot, pago, cancelación por el cliente ni recordatorios. `CLAUDE.md` §1 lo define "vía WhatsApp"; ese posicionamiento **no debe salir en ningún copy** hasta que exista (además `whatsappNumber` es obligatorio en `Tenant` y no se usa en ninguna pantalla).
**Promesa al dueño, verificable con B1-B7:** "Tus clientes te piden reserva en un enlace, sin llamarte ni escribirte. Tú confirmas o rechazas desde un panel y ellos reciben el aviso." Sin cifras de ahorro de tiempo.

**A quién apuntar (segmentación comercial, por comportamiento; el producto sigue agnóstico):** negocio de servicios por franjas horarias con 1-3 Resources, dueño-operador (sin recepcionista) que hoy resuelve reservas por mensaje/llamada, clientes recurrentes que ya lo conocen y llegan por un enlace que el propio dueño comparte (bio, mensaje, ficha de mapas), catálogo corto, cobro en el local, y donde el dueño *quiere* revisar cada solicitud. Encaja con `PENDING` + Dirección A de 10b.
**Evitar en los primeros pilotos:** quien necesita cobro/depósito online, confirmación instantánea, cancelación por el cliente, varias sedes o alta concurrencia (el sesgo a `resources[0]` infla los `409`, 10b H5), y quien reserva con semanas de antelación hasta que exista B3.

**Validar con pocos pilotos (secuencia):** (1) Piloto 0, red del founder, alta concierge: su objetivo es encontrar fallos de B1-B7, no medir. (2) Pilotos 1-2, de comportamiento distinto (uno de alta recurrencia, uno con clientes nuevos por descubrimiento), para comprobar si "agnóstico de nicho" aguanta en la venta. Tres preguntas: ¿comparte el enlace? (`Booking` `PENDING` por semana), ¿resuelve las solicitudes el mismo día?, ¿lo prefiere a su canal actual? (entrevista). El criterio de éxito y de parar lo escribe el founder antes de empezar.

**Decisiones del founder (solo preguntas, sin números míos):**
1. ¿Se cobra al piloto o es gratis a cambio de feedback y permiso para citarlo? ¿Qué se cobrará después: suscripción por Tenant, por Resource/Operator o por reserva?
2. ¿El plan limita algo (Resources, Operators, reservas/mes) o el precio es único? ¿Cuánto tiempo de alta concierge está dispuesto a dar por cliente?
3. ¿Qué compromiso de respuesta asume el negocio ("resuelvo antes de...") para poder prometerlo al cliente? Hoy el copy no promete plazo y así debe seguir.
4. ¿Nombre y dominio del remitente de los emails (B1)? ¿Se acepta que el cliente final no vea "Core Reservas" en ningún sitio?
5. ¿Tope de antelación (el CEO propone 14 días) igual para todos o por Tenant (esto último exige exponer config, gate 4.4)?
6. ¿Quién es responsable del tratamiento de los datos del cliente final, el negocio o la plataforma? (B6, Legal.)

## 5. Mi orden y dónde discrepo

**Orden recomendado:** 0) pasada `appsec-review` del CEO y dominio verificado en Resend, en paralelo, no dependen de mí; 1) **pulido de emails + visibilidad del Operator** (B1, B2, B5, I4): el más barato y el que cierra la promesa central; 2) **portal v2 = P0 funcional + fechas futuras con tope** (B3, B4, I1) y, en los mismos ficheros, la piel de la Dirección A; 3) **onboarding concierge** (B7) escrito y probado en paralelo desde el día 1, y el onboarding autoservicio (I5, I6) solo tras el piloto 0; 4) **medición**: consultas a base de datos y panel de Resend desde el primer envío (S, cero código), eventos de cliente al final y solo con gate.
Por qué: emails y B5 son S, sin gates y sin ellos el piloto 0 no puede completar el ciclo. El portal es lo que más pesa en conversión, pero es L y necesita seguridad primero. El onboarding concierge cuesta un documento y una tarde y desbloquea al primer cliente; construir autoservicio antes de ver a un dueño usarlo es adivinar. La medición cara no tiene datos que leer todavía.

**Dónde discrepo (honesto):**
- **CEO §4.3 "medición sí o no" es un falso dilema:** hay medición útil sin gate (§3); el gate solo aplica a eventos de cliente y aún no compensa.
- **CEO H5 / 10b H8 (zona horaria) están desfasados:** `09h` ya evalúa día y hora en `tenant.timezone`, también al enviar. Queda solo etiquetar la zona cuando la del dispositivo difiera.
- **10b rebaja el selector de día a P2:** con el código actual es la pieza de viabilidad. La estética de la Dirección A es la parte recortable si hay prisa; el "hoy" explícito y las fechas futuras no.
- **10b T-4 (email colapsado):** no es contrastable con un piloto. Mi criterio: dejarlo visible pero subordinado, porque es el único canal que cierra el vacío de confianza del cliente.
- **09b (mío):** pone marca de plataforma en emails al cliente y arrastra "menos de un minuto"; dice que los no-shows "no son medibles" y `COMPLETED` ya existe (sigue sin haber `NO_SHOW`). Corregir en B2.
- **CEO §3 punto 3 (Blueprint WhatsApp en paralelo):** el founder ya lo aparcó; no lo cuento como parte del camino a un primer cliente.

**Riesgos:** todo lo anterior es lectura de código, sin dispositivo real, sin Safari/Firefox y sin ningún cliente hablado; el segmento propuesto es una hipótesis para validar, no un dato. **Revisión humana:** B6 (Legal), tono de los vacíos de 10b, mensaje al cliente en I3.
