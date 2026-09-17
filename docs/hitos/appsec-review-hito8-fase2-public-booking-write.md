# AppSec review — hito8-fase2-public-booking-write

**Revisor:** CTO (Claude, Inc.) — manual `appsec-review`, aplicado directamente (no sub-agente autónomo).
**Fecha:** 2026-09-17.
**Naturaleza de la revisión:** Revisión de DISEÑO, previa a implementación. No existe todavía diff ni código
de `POST /api/public/tenants/:slug/bookings` — por instrucción explícita del founder, esta revisión ocurre
ANTES de que developers escriba una sola línea. En consecuencia, la tabla de "Checks" de más abajo documenta
qué debe verificarse cuando el código exista, no resultados de una ejecución real.

## Scope / authority

- Repositorio: `PROYECTO_ALPHA` (Core Reservas), rama `main`, working tree en el estado del commit `fb7405e`
  (cierre de Hito 8 Fase 1).
- Superficie revisada: la especificación de diseño de `POST /api/public/tenants/:slug/bookings` (Hito 8, Fase
  2) tal como fue aprobada en principio por el founder y entregada a este revisor.
- Código existente inspeccionado como contexto (no modificado, solo leído):
  `apps/api/src/middleware/resolve-public-tenant.ts`,
  `apps/api/src/controllers/public-resource.controller.ts`,
  `apps/api/src/services/booking.service.ts`,
  `apps/api/src/validation/booking.rules.ts`,
  `apps/api/src/validation/user.rules.ts`,
  `apps/api/CLAUDE.md`, `/CLAUDE.md` (raíz), `docs/hitos/08a_public_portal_fase1_read.md`.
- Exclusiones: sin escaneo de sistemas de terceros, sin instalación de herramientas, sin ejecución de la app
  ni de Postgres real (no hay código que ejecutar todavía).
- Autoridad: revisión técnica del CTO; no autoriza por sí sola exponer el endpoint — la sección 4 de
  `/CLAUDE.md` exige un "Aprobado" explícito del founder antes de exponer un nuevo endpoint público, además
  de la aprobación de diseño ya dada en principio.

## Threat model

- **Activos:** integridad de la agenda de cada `Tenant` (evitar que se llene de reservas falsas), PII de
  clientes finales (`name`, `phoneNumber`), disponibilidad del proceso `apps/api` (memoria, CPU, conexiones a
  Postgres), señal/ruido de la cola de confirmación del `Operator`.
- **Actores:** cliente final legítimo (sin cuenta, identificado solo por `phoneNumber`); bot/scraper genérico
  que rellena formularios sin discriminar; actor dirigido que ataca la API JSON directamente (sin pasar por el
  HTML/CSS del formulario); competidor u operador malicioso intentando enumerar clientes de un tenant rival.
- **Punto de entrada nuevo:** `POST /api/public/tenants/:slug/bookings` — primer endpoint de escritura sin
  `authenticate`/`authorize`/`platformAuth` del sistema.
- **Frontera de confianza:** Internet (no autenticado) → rate-limit por IP (nuevo) → `resolvePublicTenant`
  (reutilizado, resuelve `:slug`→`Tenant`, mismo 404 genérico) → validación Zod `.strict()` (nueva) →
  honeypot (nuevo, corta sin tocar BD si se dispara) → tope de `PENDING` por teléfono (nuevo, sí toca BD) →
  upsert de `User` por `(tenantId, phoneNumber)` (nuevo, reutiliza índice único de Hito 4) →
  `bookingService.createBooking` (reutilizado, SIN cambios) → transacción Prisma existente (anti-solapes +
  insert).
- **Flujo de datos sensible:** `phoneNumber` es el único identificador de cliente final en todo el flujo —
  nunca hay sesión, cookie ni JWT de por medio para este actor. Coherente con la visión del bot de WhatsApp
  (sección 1/3 de `/CLAUDE.md`), pero implica que CUALQUIER llamante puede alegar ser el dueño de cualquier
  `phoneNumber` sin prueba (ver hallazgo F4).

## Release advice

**Proceder a implementación, condicionado a incorporar TODOS los criterios de aceptación de la tabla de
hallazgos y de la sección "Números y copy exactos" del memo del CTO.** No es una revisión de diff (no existe
código aún); es la revisión de diseño exigida por el founder antes de escribir código. Se requiere una
**segunda pasada de `appsec-review` contra el diff real** antes de mergear (ver "Coverage / residual risk").

## Hallazgos

| ID | Severidad / confianza | Ubicación (spec) | Condición / impacto | Fix / regression check |
|---|---|---|---|---|
| F1 | Alta / confirmado por análisis de diseño | Schema Zod del honeypot + regla global `.strict()` (raíz `/CLAUDE.md` §5) | Si el campo honeypot se declara con un tipo/longitud estricto (p.ej. `z.string().max(0)`), Zod lo rechaza con `400` ANTES de que la capa de negocio pueda decidir "éxito falso silencioso" — esto (a) rompe el comportamiento deseado (el bot recibe un error distinto y aprende que fue detectado) y (b) filtra la existencia del campo trampa vía un código de error diferenciado. | Declarar el campo como `z.unknown().optional()` (nunca falla la validación Zod por sí mismo); la comprobación "¿vino relleno?" ocurre en el controller/service DESPUÉS de que el schema pase, no en el schema. Regression check: enviar `website: 123` (número) y `website: "  "` (solo espacios) — ambos deben producir la MISMA respuesta 201 "de éxito" que un envío legítimo, nunca un 400. |
| F2 | Alta / hallazgo de diseño | Middleware de rate-limit por IP (nuevo) | `req.ip` sin `app.set('trust proxy', ...)` configurado correctamente para la topología real de despliegue es o bien inútil (si `apps/api` está detrás de un proxy/load balancer, todas las requests comparten la IP del proxy → un solo bucket para todo el tráfico → un usuario legítimo puede agotar el cupo de todos, o el atacante nunca es distinguible) o bien falsificable (si se confía ciegamente en `X-Forwarded-For` sin fijar el número exacto de saltos de proxy, cualquier cliente puede enviar un `X-Forwarded-For` arbitrario y resetear su propio contador en cada request). | Fijar `trust proxy` al número exacto de saltos del despliegue real (1 si hay un único reverse proxy delante; `false`/sin configurar si `apps/api` recibe tráfico directo) ANTES de implementar el rate-limiter, y documentarlo en `apps/api/CLAUDE.md`. Regression check: con 2+ valores de `X-Forwarded-For` falsificados en requests sucesivas desde el mismo socket TCP, el contador de rate-limit debe seguir tratándolas como la misma IP real. |
| F3 | Media / hallazgo de diseño | Estructuras en memoria del rate-limit por IP y del contador por teléfono (nuevas) | Sin límite de tamaño ni expiración, cada IP/teléfono distinto que llega crea una entrada que nunca se libera — un atacante que rota IPs o teléfonos falsos puede agotar la memoria del proceso `apps/api` (auto-DoS), agravado por la decisión ya aceptada de no usar Redis. | Cada `Map` debe tener (a) barrido periódico (`setInterval`, p.ej. cada 5 min) que elimina entradas cuya ventana ya expiró, y (b) un tope duro de entradas simultáneas (p.ej. 50 000) con desalojo LRU si se alcanza, para acotar el peor caso incluso si el barrido se retrasa. Regression check: test unitario que inserta >tope entradas y confirma que el tamaño del `Map` nunca lo supera. |
| F4 | Media / riesgo residual aceptado, no bloqueante | Diseño sin OTP (decisión firme del founder) | Como no hay prueba de propiedad del `phoneNumber`, cualquier llamante puede enviar un `phoneNumber` ajeno en el body y, observando si la respuesta es `409` ("ya tienes N reservas pendientes") en vez de un flujo normal, inferir que ESE número ya es cliente activo de ESE tenant — una fuga de relación-cliente-negocio de baja severidad. Ninguno de los 3 controles aprobados (rate-limit IP, tope por teléfono, honeypot) lo mitiga, porque el problema es de identidad, no de volumen ni de bots. | No accionable dentro del alcance de este MVP (OTP está explícitamente excluido por el founder). Reportado como hallazgo separado, NO como bloqueo de la Fase 2, tal como pidió el founder. Mitigación futura si el negocio lo requiere: OTP por SMS antes de aceptar el número como identidad verificada (fuera de alcance ahora). |
| F5 | Baja / confirmado, ya cubierto | `bookingRepository.findOverlapping` + transacción Prisma existente (`booking.service.ts`, sin cambios) | Un mismo `phoneNumber` reenviando `resourceId`+`startTime` idénticos dos veces seguidas YA es rechazado por el anti-solapes existente (409, sea cual sea el `userId`/teléfono que lo solicite) — no hace falta un mecanismo de idempotencia nuevo. Único papercut: un doble-envío accidental (doble clic) del mismo cliente legítimo puede recibir un 409 "conflicto" confuso en vez de "ya se creó tu reserva". | No se requiere cambio de backend. Recomendado para Fase 3 (frontend): deshabilitar el botón de envío tras el primer clic / mostrar spinner. No bloqueante para esta fase. |
| F6 | Baja / anotación, no bloqueante | `app.ts` — `cors()` no tocado en Fase 1 | El futuro widget público de Fase 3 (`apps/web`) hará `POST` cross-origin (o same-origin vía rewrite) a este endpoint; si es cross-origin, faltará configurar CORS para `POST` + `Content-Type: application/json` antes de que el frontend pueda usarlo. | Ninguna acción en Fase 2 backend-only. Coordinar con developers antes de iniciar Fase 3. |
| F7 | Informativo / criterio de aceptación | Orden de middlewares del endpoint (nuevo) | El orden importa tanto para seguridad (rechazar barato antes de tocar BD) como para corrección (el honeypot debe cortar ANTES de cualquier escritura). | Orden obligatorio: (1) rate-limit por IP (sin BD) → (2) `resolvePublicTenant` (1 lectura) → (3) validación Zod `.strict()` (sin BD) → (4) honeypot (sin BD; si se dispara, responde 201 falso y termina, CERO escrituras) → (5) tope de `PENDING`/24h por teléfono (lectura) → (6) upsert de `User` → (7) `bookingService.createBooking` sin modificar. Regression check: con el honeypot relleno, confirmar por query directa a Postgres que NO se creó ninguna fila `User` ni `Booking`. |
| F8 | Baja / riesgo residual aceptado | Comprobación de tope de `PENDING` por teléfono (nueva, fuera de la transacción de solapes) | Dos requests casi simultáneas del mismo `(tenantId, phoneNumber)` pueden leer el mismo conteo (p.ej. 2) antes de que ninguna haya insertado, y ambas pasar el tope de 3 — condición de carrera de la misma naturaleza que la ya aceptada para anti-solapes desde Hito 4. | Aceptar como riesgo conocido de baja severidad (mismo postura de riesgo que Hito 4). Mejora opcional no bloqueante: mover también esta comprobación dentro de la misma `bookingRepository.transaction()` del anti-solapes para cerrar la ventana. |

## Dependencies

Ningún paquete nuevo es necesario ni recomendado: los 3 controles (rate-limit por IP, tope por teléfono,
honeypot) se implementan con estructuras en memoria del propio proceso (`Map`), sin librería externa — esto
evita disparar el approval gate de `package.json` (raíz `/CLAUDE.md` §4.2) y es coherente con la exclusión
deliberada de Redis para este MVP. Si developers prefiriera una librería de rate-limiting (p.ej.
`express-rate-limit`), eso SÍ requeriría el "Aprobado" explícito de instalación de dependencias antes de
añadirla — no está recomendado ni necesario aquí.

## Secrets hygiene

No aplica software de secretos en esta revisión de diseño (no hay credenciales nuevas). Requisito explícito
para la implementación: ningún evento de bloqueo (rate-limit IP, tope por teléfono, honeypot) puede loguear
`phoneNumber` o `name` en texto plano — reutilizar `apps/api/src/utils/pii.ts#maskPhoneNumber` en cualquier
log de estos 3 controles, igual que ya exige la sección 4 de `/CLAUDE.md` raíz.

## Checks (a ejecutar cuando exista el diff)

| Check | Estado | Método | Evidencia |
|---|---|---|---|
| Honeypot relleno → 0 escrituras en BD | NOT RUN | Insertar `website` no vacío, luego `SELECT` directo a `User`/`Booking` | Pendiente de diff |
| Honeypot relleno con tipo no-string → misma respuesta 201 que éxito | NOT RUN | `curl` con `website: 123` y `website: true` | Pendiente de diff |
| `trust proxy` configurado según topología real | NOT RUN | Inspección de `app.ts` + prueba con `X-Forwarded-For` falsificado | Pendiente de diff |
| Barrido/tope de tamaño de los `Map` de rate-limit | NOT RUN | Test unitario de carga sintética | Pendiente de diff |
| Tope de `PENDING` por teléfono responde 409 al 4º intento simultáneo | NOT RUN | `curl` secuencial con mismo `phoneNumber` | Pendiente de diff |
| Tope de creación 24h por teléfono responde 429 al 6º intento | NOT RUN | `curl` secuencial con mismo `phoneNumber`, tras confirmarse/cancelarse los anteriores | Pendiente de diff |
| Mensajes 404 de tenant/recurso/servicio siguen el patrón uniforme existente | NOT RUN | `curl` con slug/`resourceId`/`serviceId` inválidos y de otro tenant | Pendiente de diff |
| Ningún log contiene `phoneNumber`/`name` en texto plano | NOT RUN | `grep` sobre logs de una corrida de prueba con los 3 controles disparados | Pendiente de diff |
| `startTime` en el pasado inmediato (dentro de la tolerancia) se acepta; más allá, se rechaza | NOT RUN | `curl` con `startTime` = ahora−2min (debe pasar) y ahora−10min (debe fallar 400) | Pendiente de diff |

## Coverage / residual risk

- Esta revisión cubre DISEÑO, no código — no hay diff, dependencias resueltas ni superficie de secretos reales
  que auditar todavía. Es intencional (el founder pidió la revisión antes de implementar).
- **Obligatorio:** una segunda pasada de `appsec-review` contra el diff real antes de mergear, enfocada en:
  configuración real de `trust proxy` en `app.ts`, tipado real del campo honeypot en el schema Zod, la
  implementación real del barrido/tope de los `Map`, y reproducción con `curl` de las 3 respuestas de error
  exactas (copy + código HTTP) contra Postgres real, siguiendo el mismo estilo de evidencia que
  `docs/hitos/08a_public_portal_fase1_read.md`.
- F4 (enumeración de relación cliente-tenant vía no-OTP) queda como riesgo aceptado, no resuelto por esta
  fase — ver memo del CTO para la decisión de negocio asociada.

## CEO handoff

- Departamento: **developers**.
- Tarea propuesta en el tracker: `hito8-fase2-public-booking-write` (no existe aún — crearla con este
  documento y el memo del CTO como `acceptance`).
- Gate de aprobación pendiente: raíz `/CLAUDE.md` §4, punto 4 ("exponer nuevos endpoints públicos") — el
  founder aprobó el DISEÑO en principio, pero el formato de aprobación explícita de la sección 4 (acción +
  archivos + riesgo) debe presentarse y recibir "Aprobado" literal antes de que developers exponga la ruta.
- Acceptance criteria detallados: ver memo del CTO `cto-memo-hito8-fase2-public-booking-write.md` (números
  exactos y copy de error exacto, listos para pegar en el campo `acceptance` de la tarea).
