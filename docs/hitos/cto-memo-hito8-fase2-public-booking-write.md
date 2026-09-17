## CTO memo — hito8-fase2-public-booking-write (revisión de diseño, pre-implementación)

### Finding / impacto de negocio

`POST /api/public/tenants/:slug/bookings` es el primer endpoint de ESCRITURA sin autenticación del sistema:
cualquier persona en internet podrá crear filas `User`/`Booking` reales en la base de datos de un tenant.
El diseño (reutilizar `booking.service.ts` sin cambios, `phoneNumber` como identidad sin OTP, `Booking`
nace en `PENDING`) es sólido y coherente con los precedentes de Fase 1 y con las decisiones firmes del
founder (sin Redis, sin CAPTCHA, sin OTP para este MVP). El riesgo de negocio real no es "alguien roba
datos" — el endpoint no expone nada que Fase 1 no exponga ya deliberadamente — sino **saturación de la
agenda de un tenant con reservas falsas sin confirmar**, que degrada la utilidad del dashboard del
`Operator` y puede bloquear horarios reales. Revisión completa: `appsec-review-hito8-fase2-public-booking-write.md`.

Encontré un defecto de diseño que, si se implementa ingenuamente, **rompería el comportamiento del
honeypot antes de que exista tráfico real**: la regla global del proyecto de usar Zod `.strict()` en todos
los esquemas rechaza con `400` cualquier campo con un tipo/longitud fuera de lo esperado — si el campo
honeypot se declara con un tipo estricto (p.ej. `string().max(0)`), Zod lo bloquea en la capa HTTP ANTES de
que la lógica de negocio pueda decidir "fingir éxito", delatando al bot con un código de error distinto.
Ver hallazgo F1 del appsec-review — el fix es simple (declarar el campo como tipo laxo y validar su
contenido en el controller, no en el schema) pero solo se detecta revisando el diseño antes de escribir
código, que es exactamente para lo que pediste esta revisión.

### Options / tradeoffs

- **Rate limiting por IP en memoria (ya aprobado):** limitación conocida y ya aceptada — no sobrevive un
  restart ni funciona correctamente en múltiples instancias de `apps/api`. Tradeoff adicional que sí es
  nuevo en esta revisión: sin fijar `trust proxy` explícitamente según la topología real de despliegue, el
  control es o inútil (si hay un proxy delante y no se ajusta) o falsificable (si se confía ciegamente en
  `X-Forwarded-For`). No cuestiono la decisión de excluir Redis; sí exijo que `trust proxy` se configure
  correctamente como parte de esta misma tarea, o el control de IP no protege nada.
- **Tope de `PENDING` por teléfono vs. solo rate-limit de IP:** un atacante decidido rota IPs fácilmente
  pero no rota números de teléfono con la misma facilidad (aunque puede inventarlos, ya que no hay OTP) —
  por eso el segundo control es necesario incluso con el primero en su lugar. Los dos son complementarios,
  no redundantes.
- **Copy específico vs. genérico en el bloqueo por teléfono:** un mensaje específico ("ya tienes reservas
  pendientes") es mejor UX para un cliente real que se equivocó, pero permite a un tercero no autorizado
  inferir que ESE número de teléfono ya es cliente de ESE negocio (hallazgo F4, no mitigable sin OTP).
  Recomiendo mantener el copy específico — el founder ya excluyó OTP para este MVP a sabiendas de que
  `phoneNumber` no está verificado; esta fuga es consecuencia directa de esa decisión, no un problema nuevo
  que resolver aquí.
- **Honeypot con éxito falso vs. rechazo explícito:** éxito falso (201, sin persistir nada) es superior:
  no delata al operador del bot (que podría adaptar su script), y no genera ruido en la cola de
  confirmación del `Operator`, a diferencia de un rechazo explícito que un bot podría aprender a evitar sin
  perder nada.

### Recomendación

Proceder a implementación con los números y el copy exactos de abajo, más los 8 hallazgos de
`appsec-review-hito8-fase2-public-booking-write.md` incorporados como criterios de aceptación (en
particular F1, F2, F3 y F7, que son defectos de diseño, no solo endurecimiento opcional). Ningún hallazgo
bloquea la Fase 2; F4, F5, F6 y F8 son riesgos residuales aceptados o notas para fases futuras.

---

### Números exactos

| Control | Límite | Ventana | Alcance | Justificación |
|---|---|---|---|---|
| Rate-limit por IP (ráfaga) | **5 requests** | **10 minutos** | por IP, solo esta ruta | Un cliente real, incluso con reintentos por conflictos de horario, no necesita más de ~5 intentos en 10 min; un script sin pausas los agota casi instantáneamente. |
| Rate-limit por IP (sostenido) | **20 requests** | **24 horas** | por IP, solo esta ruta | Cierra el hueco de un bot que se autolimita a ritmo lento para esquivar el límite de ráfaga (p.ej. 1 cada 2 min = 720/día sin este segundo tope); 20/día sigue dando margen a una IP compartida (oficina, CGNAT) con varios clientes reales el mismo día. |
| Tope de `Booking PENDING` simultáneos | **3** | (sin ventana, es un conteo del estado actual) | por `(tenantId, phoneNumber)` | Cubre a un cliente reservando para sí y hasta 2 acompañantes sin sistema de cuentas; más de 3 reservas sin confirmar a la vez con el mismo negocio es el patrón exacto de saturación de agenda que este control existe para evitar. Nunca es global entre tenants: el mismo teléfono puede tener 3 `PENDING` con cada negocio distinto sin penalización cruzada. |
| Tope de creación por teléfono (ventana 24h) | **5** creaciones exitosas | **24 horas móviles** | por `(tenantId, phoneNumber)` | Como no hay endpoint público para cancelar, el tope de 3 simultáneos ya frena por sí solo mientras el `Operator` no libere cupo; este segundo tope evita que, una vez el `Operator` empieza a confirmar/cancelar durante el día, el mismo teléfono reponga cupo indefinidamente. Solo cuenta creaciones que sí insertaron una fila `Booking` — no cuenta intentos bloqueados por los otros 2 controles ni por validación. |
| Honeypot | Campo `website` (string), oculto visualmente en el futuro formulario (Fase 3) | — | por request | Nombre de señuelo estándar: muchos bots genéricos rellenan cualquier campo con apariencia de "sitio web/empresa" sin verificar si es visible. Ver diseño de comparación abajo. |

**Orden obligatorio de verificación en el endpoint** (más barato primero, ver hallazgo F7 del appsec-review):
rate-limit IP → resolución de `:slug` → validación Zod → honeypot (corta sin tocar la BD si se dispara) →
tope por teléfono → upsert de `User` → `bookingService.createBooking` (sin modificar).

**Comparación del honeypot:** disparar por **"no vacío" tras `trim()`**, no por igualdad exacta contra un
valor esperado — el campo debe estar siempre vacío para un humano (está oculto, sin valor por defecto), así
que cualquier contenido no vacío (incluyendo tipos no-string, coeccionados a texto) es señal de bot. El
campo debe declararse en el schema Zod como `z.unknown().optional()` — NUNCA con un tipo/longitud estricto
— para que la decisión "fingir éxito" ocurra siempre en el controller, nunca como un 400 de Zod (hallazgo
F1).

**`startTime` y desfase de reloj:** aceptar hasta **5 minutos en el pasado** (tolerancia de reloj de
cliente/latencia de red); rechazar con 400 cualquier `startTime` anterior a `ahora − 5 min`. Esta regla es
NUEVA y vive en un archivo de validación propio del endpoint público (no en `booking.rules.ts`, que
comparten las mutaciones internas del `Operator` y no deben adquirir esta restricción).

### Copy de error exacto (español, cliente final)

**1) Rate-limit por IP (ráfaga o sostenido — mismo mensaje para ambos, para no revelar cuál se disparó):**
- HTTP `429`, cabecera `Retry-After` con los segundos exactos hasta que se libere el cupo.
- Body: `{ "success": false, "error": { "code": "RATE_LIMITED", "message": "Has realizado demasiadas solicitudes. Inténtalo de nuevo en unos minutos." } }`

**2) Tope de `PENDING` simultáneos por teléfono (3 alcanzados):**
- HTTP `409`.
- Body: `{ "success": false, "error": { "code": "PENDING_LIMIT_REACHED", "message": "Ya tienes reservas pendientes de confirmación con este negocio. Espera a que se confirmen antes de solicitar una nueva." } }`

**3) Tope de creación 24h por teléfono (5 alcanzadas):**
- HTTP `429`.
- Body: `{ "success": false, "error": { "code": "DAILY_LIMIT_REACHED", "message": "Has alcanzado el límite de solicitudes de reserva para este número en las últimas 24 horas. Inténtalo de nuevo más tarde." } }`

**4) `startTime` en el pasado (fuera de la tolerancia de 5 min):**
- HTTP `400`.
- Body: `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "La fecha y hora de la reserva debe ser futura." } }`

**5) Honeypot disparado — éxito falso, silencioso, sin distinguir de un éxito real:**
- HTTP `201` (idéntico código y forma que un éxito genuino).
- Body: `{ "success": true, "data": { "status": "PENDING" } }` — exactamente el mismo body que debe devolver
  un éxito real (recomiendo que la respuesta de éxito real NO incluya el `id` interno del `Booking` ni datos
  de recurso/servicio, precisamente para que ambas respuestas sean indistinguibles byte a byte; el cliente
  final no tiene ni necesita un portal para consultar el estado de su reserva en este MVP). No se escribe
  ninguna fila en `User` ni `Booking` cuando se dispara.

### Criterios de aceptación técnicos (listos para el campo `acceptance` de la tarea)

1. Nuevo archivo `apps/api/src/routes/public-booking.routes.ts` monta, en este orden exacto: middleware de
   rate-limit por IP (nuevo) → `resolvePublicTenant` (reutilizado sin cambios) → `validate` con un nuevo
   `createPublicBookingSchema` (`.strict()`, Zod) → controller nuevo.
2. `createPublicBookingSchema` acepta exactamente `{name, phoneNumber, resourceId, serviceId, startTime,
   website}`; `website` es `z.unknown().optional()`; `phoneNumber` reutiliza el regex de
   `validation/user.rules.ts` (`/^\+?[0-9]{6,15}$/`) sin duplicarlo; `startTime` se valida como fecha
   parseable Y, vía `.refine()`, no anterior a `ahora − 5 minutos` (nueva función pura en un archivo nuevo
   `validation/public-booking.rules.ts`, NO en `booking.rules.ts`). Cualquier campo extra no listado → `400`.
3. Nuevo `services/public-booking.service.ts` que: (a) revisa el honeypot y devuelve el éxito falso sin
   tocar la BD si está relleno tras `trim()`; (b) busca o crea el `User` por `(tenantId, phoneNumber)`
   (reutilizando `userRepository`, índice único de Hito 4); (c) cuenta `Booking` en `PENDING` de ese
   `userId` en ese `tenantId` → `409 PENDING_LIMIT_REACHED` si ≥ 3; (d) cuenta `Booking` creados por ese
   `userId` en las últimas 24h → `429 DAILY_LIMIT_REACHED` si ≥ 5; (e) delega en
   `bookingService.createBooking(tenantId, {...})` **sin modificar ese archivo**.
4. Middleware de rate-limit por IP: `Map` en memoria con ventana de 10 min/5 requests y ventana de 24h/20
   requests, ambas por IP, ambas solo en esta ruta; `app.set('trust proxy', ...)` fijado explícitamente al
   número de saltos de proxy real del despliegue (documentar el valor elegido y por qué en
   `apps/api/CLAUDE.md`); barrido periódico o tope de tamaño con desalojo LRU para evitar crecimiento sin
   límite del `Map` (hallazgo F3).
5. Ningún log de los 3 controles (rate-limit, tope por teléfono, honeypot) imprime `phoneNumber`/`name` en
   texto plano — reutilizar `utils/pii.ts#maskPhoneNumber`.
6. Cero cambios en `booking.service.ts`, `booking.rules.ts`, `resolve-public-tenant.ts`, cualquier
   `public-*.controller.ts` de Fase 1, `package.json`, o `prisma/schema.prisma`/migraciones (a menos que
   `Booking` carezca de un campo `createdAt` indexable para el tope de 24h, en cuyo caso ESO sí requiere el
   gate de aprobación de migraciones de la sección 4.1 de `/CLAUDE.md` raíz — verificar antes de implementar).
7. Evidencia de pruebas contra Postgres real (mismo estilo que `docs/hitos/08a_public_portal_fase1_read.md`):
   éxito real (201, `PENDING` creado); honeypot disparado (201 idéntico, cero filas nuevas verificadas por
   `SELECT` directo); 4º intento simultáneo del mismo teléfono (409); 6º intento en 24h del mismo teléfono
   (429, tras liberar cupo de `PENDING`); 6º request de la misma IP en 10 min (429 con `Retry-After`);
   `startTime` a `ahora−2min` (201) y a `ahora−10min` (400); slug/`resourceId`/`serviceId` inválidos o de
   otro tenant (404 uniforme, reutilizando el comportamiento ya probado de `booking.service.ts`).
8. `npm run lint:server` y `npm run build:server` sin errores.
9. Segunda pasada de `appsec-review` contra el diff real antes de mergear (ver appsec-review, sección
   "Coverage / residual risk").

### Authority / scope

Aprobación de founder recibida: diseño en principio (payload, reutilización de `booking.service.ts`,
`PENDING` como estado inicial, exclusión de Redis/CAPTCHA/OTP). Pendiente: el "Aprobado" explícito y literal
de la sección 4 de `/CLAUDE.md` raíz para el punto 4 ("exponer nuevos endpoints públicos"), en el formato
que esa sección exige — ver "Decisión necesaria" abajo. Ningún límite de esta revisión toca autenticación,
encriptación ni middlewares de seguridad existentes (punto 3 de la misma sección) — todo lo nuevo es
aditivo y aislado en archivos nuevos.

### Work product

- `docs/hitos/appsec-review-hito8-fase2-public-booking-write.md` (revisión de seguridad completa, 8
  hallazgos).
- Este memo: `docs/hitos/cto-memo-hito8-fase2-public-booking-write.md`.
- Fuentes revisadas (sin modificar): `apps/api/src/middleware/resolve-public-tenant.ts`,
  `apps/api/src/services/booking.service.ts`, `apps/api/src/validation/booking.rules.ts`,
  `apps/api/src/validation/user.rules.ts`, `apps/api/CLAUDE.md`, `/CLAUDE.md`,
  `docs/hitos/08a_public_portal_fase1_read.md`, commit `fb7405e`.

### Evidence

| Check | Estado | Método | Resultado |
|---|---|---|---|
| Existencia de precedente arquitectónico de Fase 1 (slug-only, 404 uniforme, `req.publicTenant` aislado) | PASS | Lectura directa de `resolve-public-tenant.ts` y `public-resource.controller.ts` | Confirmado, patrón reutilizable tal cual |
| `booking.service.ts` ya implementa 404 cross-tenant, 409 `isActive`, 409 anti-solapes en transacción | PASS | Lectura directa de `booking.service.ts` | Confirmado, reutilizable sin cambios |
| Regex de teléfono ya existe y es reutilizable | PASS | Lectura directa de `user.rules.ts` | `/^\+?[0-9]{6,15}$/`, exportado como función pura |
| Riesgo de honeypot + `.strict()` | PASS (hallazgo confirmado por inspección, no por ejecución) | Análisis de diseño contra la regla `.strict()` de la sección 5 de `/CLAUDE.md` raíz | Ver F1 del appsec-review |
| Revisión de código real del endpoint nuevo | NOT RUN | — | No existe código todavía; requiere segunda pasada tras implementación |

### Tradeoffs / residual risks

- F4 (enumeración de relación cliente-tenant vía respuestas del tope por teléfono) queda como riesgo
  aceptado, inherente a la decisión firme de no usar OTP — no resoluble dentro de los 3 controles aprobados.
- F8 (carrera estrecha en el tope de `PENDING` por teléfono, análoga a la ya aceptada en anti-solapes desde
  Hito 4) queda como riesgo aceptado de baja severidad.
- Rate-limit por IP en memoria: limitación ya conocida y aceptada por el founder (no sobrevive restart, no
  funciona con múltiples instancias) — sin cambios respecto a lo ya decidido, solo documentado de nuevo aquí
  para que quede junto a los números exactos.

### CEO handoff

Registrar en el tracker la tarea `hito8-fase2-public-booking-write` (departamento `developers`,
`dependsOn: ["hito8-fase1-public-read"]`), con el campo `acceptance` poblado con los 9 puntos de la sección
"Criterios de aceptación técnicos" de este memo. Antes de que developers implemente, obtener del founder el
"Aprobado" explícito en el formato de la sección 4 de `/CLAUDE.md`:
**[Acción propuesta]** Exponer `POST /api/public/tenants/:slug/bookings`, primer endpoint público de
escritura del sistema. **[Archivos afectados]** Nuevos: `routes/public-booking.routes.ts`,
`controllers/public-booking.controller.ts`, `services/public-booking.service.ts`,
`schemas/public-booking.schema.ts`, `validation/public-booking.rules.ts`, middleware de rate-limit nuevo;
posible edición de `app.ts` para montar la ruta. Sin cambios en `booking.service.ts`/`booking.rules.ts`/
Fase 1. **[Riesgo potencial]** Saturación de agenda con reservas falsas (mitigado por los 3 controles con
números fijados arriba); enumeración de relación cliente-tenant vía el tope por teléfono (F4, aceptado);
rate-limit en memoria no sobrevive restart/múltiples instancias (ya aceptado).

### Founder decision needed

Confirmar "Aprobado" explícito sobre el paquete completo de números y copy de este memo (o pedir ajustes
puntuales) antes de que developers inicie la implementación — es el único paso de autoridad pendiente; el
resto de la revisión técnica está resuelto y no requiere arbitraje del CEO.
