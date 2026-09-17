# AppSec review (SECOND PASS, real diff) — hito8-fase2-public-booking-write

**Revisor:** CTO (Claude, Inc.) — manual `appsec-review`, aplicado directamente (no sub-agente autónomo).
**Fecha:** 2026-09-17.
**Naturaleza de la revisión:** Segunda pasada, exigida por mi propio memo de diseño
(`docs/hitos/cto-memo-hito8-fase2-public-booking-write.md`, criterio de aceptación #9) y por mi propio
appsec-review de diseño (`docs/hitos/appsec-review-hito8-fase2-public-booking-write.md`, sección "Coverage /
residual risk"). A diferencia de esa primera pasada (`NOT RUN` en casi todo por no existir código), esta
revisión lee el código real, tal como quedó en el working tree tras la implementación de developers y la
revisión funcional del CEO. **No se editó ni implementó nada durante esta revisión** — es solo lectura.

## Scope / authority

- Repositorio: `PROYECTO_ALPHA` (Core Reservas), rama `main`, working tree sin commitear sobre `fb7405e`.
- Superficie revisada (código real, no espec):
  - Nuevos: `apps/api/src/validation/public-booking.rules.ts`, `apps/api/src/schemas/public-booking.schema.ts`,
    `apps/api/src/services/public-booking.service.ts`, `apps/api/src/controllers/public-booking.controller.ts`,
    `apps/api/src/middleware/public-booking-rate-limit.ts`, `apps/api/src/routes/public-booking.routes.ts`.
  - Editados: `apps/api/src/app.ts` (diff real vía `git diff`), `apps/api/src/errors/domain-error.ts` (diff real).
  - Leídos como contexto/verificación cruzada (no modificados): `apps/api/src/errors/domain-error.ts` (base
    `DomainError`), `apps/api/src/middleware/error-handler.ts`, `apps/api/src/middleware/validate.ts`,
    `apps/api/src/middleware/resolve-public-tenant.ts`, `apps/api/src/services/booking.service.ts`,
    `apps/api/src/repositories/user.repository.ts`, `apps/api/CLAUDE.md`, `docs/architecture.md`,
    `apps/api/package.json` (via `git diff --stat`), `docker-compose.yml`, `docs/hitos/08b_public_portal_fase2_write.md`.
- Entorno de prueba: **ninguno propio** — no reejecuté `curl`/Postgres/tests unitarios en esta pasada; la
  evidencia funcional citada es la ya producida por el CEO/developers en `docs/hitos/08b_public_portal_fase2_write.md`,
  contrastada aquí por lectura estática del código que la produjo (ver tabla de Checks, columna "Método").
- Exclusiones: sin escaneo de terceros, sin instalación de herramientas, sin ejecución de la app propia en
  esta sesión.
- Autoridad: revisión técnica del CTO. No sustituye ni repite la verificación funcional ya hecha por el CEO
  contra Postgres real; se enfoca en lo que una revisión de código (no de comportamiento observado) puede
  confirmar o refutar.

## Threat model

Sin cambios respecto a la revisión de diseño (mismos activos, actores, frontera de confianza — ver
`appsec-review-hito8-fase2-public-booking-write.md`). Confirmado por lectura del código real: la secuencia de
middlewares/servicio implementada coincide exactamente con la frontera de confianza descrita en esa revisión
(rate-limit IP → `resolvePublicTenant` → Zod `.strict()` → honeypot → prefetch de `Service` → find-or-create
`User` → tope `PENDING` → tope 24h → `bookingService.createBooking` sin modificar).

## Release advice

**Proceder con condiciones.** Ninguno de los hallazgos nuevos de esta pasada es bloqueante para el
comportamiento de seguridad del endpoint (los tres son de severidad baja/informativa, en la misma clase de
riesgo ya aceptada para F4/F5/F8). Una condición SÍ debe resolverse antes de dar el hito por cerrado, porque
es un incumplimiento directo, no opcional, de la sección 6 de `/CLAUDE.md` raíz: **SP1** (actualización de
`apps/api/CLAUDE.md`/`docs/architecture.md`) — es un cambio de documentación, no de código, no requiere una
tercera pasada de `appsec-review` una vez aplicado. SP2 y SP3 son mejoras recomendadas, no bloqueantes.

## Foco específico pedido (puntos 1-5 del encargo)

**1. `trust proxy`:** confirmado `app.set("trust proxy", false)` en `apps/api/src/app.ts` (línea añadida justo
antes del montaje de middlewares, antes de cualquier ruta). El comentario en el propio archivo documenta el
valor Y el razonamiento exigido por F2 (byte a byte: por qué `false` y no un número de saltos), y es **exacto
respecto a la topología real** — verifiqué `docker-compose.yml`: solo contiene el servicio `db` (Postgres);
no hay ningún reverse proxy, load balancer ni contenedor para `apps/api` en este repositorio. `apps/api` se
arranca directo vía `npm run dev:server`. La justificación del comentario ("cada entorno actual recibe
conexiones directas") es correcta y verificable, no una afirmación sin respaldo. Cierre de F2: **correcto en
el código**, con una salvedad documental (ver SP1): el comentario afirma que "esta misma nota" vive también en
`apps/api/CLAUDE.md` — **falso**, ese archivo no fue tocado (confirmado por `git status`) y no contiene
ninguna sección de Hito 8 Fase 2 ni mención a `trust proxy`.

**2. Honeypot Zod:** confirmado literalmente `website: z.unknown().optional()` en
`apps/api/src/schemas/public-booking.schema.ts:47`, dentro de un objeto `.strict()`. No es un tipo estricto
disfrazado — `z.unknown()` no impone ninguna restricción de forma, exactamente como pedía F1. La decisión
"¿está relleno?" vive en `validation/public-booking.rules.ts#isHoneypotFilled`, llamada desde el service,
después de que el schema ya pasó — orden correcto. Ver SP2 para un matiz de implementación encontrado en esa
función.

**3. Barrido/tope del `Map` de rate-limit:** revisé línea por línea `middleware/public-booking-rate-limit.ts`.
- `pruneOld` filtra por `timestamp > now - SUSTAINED_WINDOW_MS` — correcto, ventana de 24h.
- `touch(ip)` reinserta la clave al final del `Map` (que preserva orden de inserción) sin tocar el valor —
  implementación de LRU correcta usando la semántica nativa de `Map`.
- `evictIfAtCapacity()` solo desaloja cuando `requestLog.size >= MAX_TRACKED_IPS` (50 000) **y** se llama
  únicamente antes de insertar una IP **nueva** (`if (!requestLog.has(ip))`) — no desperdicia desalojos en
  actualizaciones de IPs ya trackeadas. Desaloja `requestLog.keys().next().value`, que tras el uso consistente
  de `touch()` es siempre la IP realmente menos usada recientemente — lógica de LRU correcta, no encontré bug.
- El `setInterval` de barrido (`SWEEP_INTERVAL_MS` = 5 min) está `unref()`'d (no mantiene vivo el proceso) y
  su lógica reutiliza `pruneOld` — coherente con el resto del módulo.
- **Concurrencia:** todo el middleware es síncrono (ninguna función usa `await`); en el modelo de un único
  hilo de Node.js, una request no puede interlearse con otra request ni con el callback del `setInterval` a
  mitad de esta función — no hay ventana de carrera dentro de este archivo. No encontré bug de lógica en
  `pruneOld`/`evictIfAtCapacity`/`touch`. F3 queda **correctamente cerrado en el código**, consistente con la
  prueba de carga sintética (60 000 IPs, LRU confirmado) documentada en la sección 6 del doc de cierre — no
  reejecuté esa prueba yo mismo en esta pasada (ver Coverage).

**4. Las 3 desviaciones declaradas (sección 5 de `08b_public_portal_fase2_write.md`):**
- **(a) Tolerancia de reloj validada en el service, no vía `.refine()`:** verifiqué la causa raíz citada —
  leí `middleware/validate.ts:22-24`: en efecto, TODO issue de Zod se serializa como
  `` `${path}: ${message}` `` y se envuelve en `` `Invalid request body: ${details}` `` sin excepción posible
  por campo. La ruta elegida (`isNotBeforeClockTolerance` como predicado puro, invocado desde el service, que
  lanza su propio `ValidationError` con el copy exacto) es la única forma de cumplir el copy exacto exigido
  por el memo sin tocar `validate.ts` (compartido por todos los demás endpoints — tocarlo SÍ habría requerido
  evaluar el gate de "middlewares de seguridad" de la sección 4.3 de `/CLAUDE.md` raíz, correctamente evitado).
  **Aceptable, no introduce riesgo nuevo** — incluso mejora la trazabilidad: el archivo nuevo documenta por
  qué la regla vive fuera del schema, con referencia cruzada a F1 (mismo patrón ya usado ahí).
- **(b) Prefetch de `Service`:** confirmado en `public-booking.service.ts:88-91` — necesario porque el
  contrato público no acepta `endTime` y `bookingService.createBooking` (sin modificar) sí lo requiere. Efecto
  secundario menor, no de seguridad: `Service` se resuelve dos veces (una vez aquí solo por `tenantId`, sin
  chequear `isActive`; otra vez dentro de `createBooking`, que sí chequea `isActive` y lanza `409` si no lo
  está) — una lectura extra a Postgres por request, sin impacto de seguridad, ya que el chequeo de `isActive`
  sigue ocurriendo antes de cualquier escritura, solo que en la segunda llamada. **Aceptable.**
- **(c) `errors/domain-error.ts` editado:** confirmado por `git diff` — el cambio es exactamente 2 clases
  nuevas (`PendingLimitError` 409/`PENDING_LIMIT_REACHED`, `DailyLimitError` 429/`DAILY_LIMIT_REACHED`),
  ambas subclases de `DomainError` con el mismo patrón que las 5 clases preexistentes; **cero líneas de las
  clases existentes tocadas**. No afecta autenticación, criptografía ni middlewares de seguridad (sección 4.3
  de `/CLAUDE.md` raíz no aplica — es un archivo de tipos de error, no una ruta de auth). **Aceptable, riesgo
  nuevo: ninguno.**

**5. Riesgo residual del find-then-create no atómico de `User`:** confirmado en
`public-booking.service.ts#findOrCreatePublicUser` (líneas 138-146) — `findByTenantAndPhone` seguido de
`create` sin transacción ni manejo del código Prisma `P2002`. Verifiqué las tres piezas que determinan el
impacto real de este riesgo:
- **¿Crashea el proceso?** No — `express: "^5.2.1"` (confirmado en `apps/api/package.json`), y Express 5
  reenvía automáticamente una promesa rechazada de un handler `async` al error handler global (mismo
  mecanismo ya documentado para `resolve-public-tenant.ts`). El perdedor de la carrera recibe una respuesta
  JSON `500 {"code":"INTERNAL_ERROR",...}` estandarizada, no un crash ni un hang.
- **¿Filtra PII en el log del 500?** No — `error-handler.ts#logError` solo loguea `err.message`. El mensaje
  de Prisma para `P2002` en este esquema reporta los NOMBRES de los campos del índice único
  (`tenantId`, `phoneNumber`), nunca sus VALORES — confirmé esto contra la forma estándar de los errores
  `PrismaClientKnownRequestError` (campo `meta.target`, no incluido siquiera en el mensaje corto que
  `logError` imprime). No se viola la regla de PII de la sección 4 de `/CLAUDE.md` raíz ni en este camino de
  fallo.
- **¿Es la misma clase de riesgo que F8 (ya aceptado)?** Sí — misma naturaleza (lectura-luego-escritura sin
  transacción, ventana de milisegundos, requiere dos requests genuinamente simultáneas con el MISMO teléfono
  NUEVO para el MISMO tenant). Recomiendo aceptar con el mismo criterio que F8, **no bloqueante**, con una
  mejora de bajo costo como fast-follow (no en este PR): capturar `P2002` en `findOrCreatePublicUser` y
  reintentar `findByTenantAndPhone` (o mapear a `ConflictError` limpio) para que el perdedor reciba un `409`
  en vez de un `500`. Ver SP3 en la tabla de hallazgos.

## Hallazgos nuevos (no estaban en F1-F8 de la revisión de diseño)

| ID | Severidad / confianza | Ubicación (código real) | Condición / impacto | Fix / regression check |
|---|---|---|---|---|
| SP1 | Baja / confirmado (incumplimiento de gobernanza, no vulnerabilidad) | `apps/api/CLAUDE.md`, `docs/architecture.md` (NO tocados — confirmado por `git status` y grep) vs. comentario en `apps/api/src/app.ts` que afirma "ver `apps/api/CLAUDE.md` for this same note" | La sección 6 de `/CLAUDE.md` raíz exige actualizar `docs/architecture.md` y el `CLAUDE.md` local "al finalizar un módulo clave" — el primer endpoint público de escritura del sistema califica. Ninguno de los dos se actualizó. Además, el comentario nuevo en `app.ts` afirma que la nota de `trust proxy` "se mantiene junto al resto de la documentación operativa del módulo" en `apps/api/CLAUDE.md` — afirmación falsa hoy: un futuro desarrollador que siga esa referencia no encontrará nada. | Antes de comitear: añadir a `apps/api/CLAUDE.md` una entrada "Hito 8, Fase 2" (mismo formato que la entrada Fase 1 ya existente) con el valor de `trust proxy` + razón, los 2 códigos de error nuevos, y los 4 números de control (5/10min, 20/24h, 3 PENDING, 5/24h); actualizar `docs/architecture.md` si documenta el inventario de endpoints. Sin cambio de código — no requiere nueva pasada de appsec-review. |
| SP2 | Baja / confirmado por lectura de código, no explotado en pruebas | `apps/api/src/validation/public-booking.rules.ts#isHoneypotFilled` (líneas 61-66) | `String(website).trim().length > 0` es la implementación real. Para `website: []` (array vacío), `String([])` produce `""` (string vacío) → `isHoneypotFilled` devuelve `false` → el honeypot NO se dispara y la request sigue el camino REAL (creación de `Service`/`User`/`Booking`), en vez de recibir el éxito falso sin escritura que el diseño exige para "cualquier contenido no vacío, incluyendo tipos no-string". Un humano real nunca envía un array en este campo (está oculto, sin default), así que la mera presencia de un array — vacío o no — ya es señal de bot que el predicado actual no captura en el caso vacío. Severidad baja: requiere que el atacante conozca esta implementación exacta (no es explotable por un bot genérico que solo rellena strings), y el peor caso es que ESE bot específico pasa a la ruta normal (sujeta a los otros 2 controles de abuso), no que se salte ningún control adicional. | Cambiar el predicado a "el campo está presente" (`website !== undefined && website !== null`) en vez de depender de `String(...).trim().length`, o usar `JSON.stringify(website)` en vez de `String(website)` para que un array/objeto vacío también produzca contenido no vacío tras serializar (`"[]"`/`"{}"`, longitud > 0). Regression check: `curl` con `website: []` y `website: {}` deben producir la MISMA respuesta 201 que un éxito genuino (como ya se prueba para `123`/`true`), verificado con `SELECT` directo confirmando 0 filas nuevas — añadir estos 2 casos a la próxima tanda de pruebas. |
| SP3 | Baja / riesgo residual, mismo criterio ya aceptado para F8 | `apps/api/src/services/public-booking.service.ts#findOrCreatePublicUser` (líneas 138-146) | Confirmado (ver sección "Foco específico", punto 5): find-then-create no atómico; el perdedor de una carrera de dos requests simultáneas con el mismo teléfono NUEVO recibe `500 INTERNAL_ERROR` genérico en vez de un `409` limpio. Confirmado que NO crashea el proceso (Express 5 reenvía la promesa rechazada) y que NO filtra PII en el log (`P2002` solo reporta nombres de campo). | Aceptar como riesgo residual de baja severidad, mismo criterio que F8. Mejora opcional, no bloqueante, para un fast-follow: capturar el código Prisma `P2002` en `findOrCreatePublicUser`, reintentar `findByTenantAndPhone` una vez, y devolver ese `User` si la segunda lectura lo encuentra (o lanzar un `ConflictError` limpio si por algún motivo sigue sin aparecer). Regression check: test de integración con 2 requests disparadas en paralelo (`Promise.all`) con el mismo teléfono nuevo — ambas deben terminar en `201`/`409` limpios, nunca en `500`. |

## Dependencies

Confirmado por `git diff --stat -- package.json apps/api/package.json apps/web/package.json`: **sin cambios**
en ningún `package.json` del monorepo. Cero dependencias nuevas — coherente con el diseño aprobado y con la
exclusión de `express-rate-limit`/Redis. No hay superficie de cadena de suministro nueva que auditar en este
diff.

## Secrets hygiene

Hice `grep` de `console\.` sobre los 6 archivos nuevos: las únicas 3 líneas de log
(`public-booking.service.ts:82`, `:99`, `:110`) usan literalmente `maskPhoneNumber(input.phoneNumber)` en su
interpolación — confirmado por lectura directa, no solo por el `grep` de una corrida de prueba. Ningún otro
archivo nuevo llama a `console.*`. El único log NO enmascarado que toca esta ruta es el genérico
`error-handler.ts#logError` (preexistente, sin cambios en este diff), que loguea `err.message` para
CUALQUIER error del sistema, no solo los de este endpoint — analizado en el punto 5 arriba: no incluye
`phoneNumber` en ninguno de los mensajes de error nuevos de este diff (`ValidationError`,
`PendingLimitError`, `DailyLimitError` construyen sus mensajes con copy fijo, sin interpolar PII; el único
camino con datos dinámicos que podría preocupar es el `P2002` de Prisma, y ese reporta nombres de campo, no
valores). Sin hallazgos nuevos de higiene de secretos/PII.

## Checks

| Check | Estado | Método | Evidencia |
|---|---|---|---|
| `trust proxy` = `false` en `app.ts`, con comentario justificando valor+razón | PASS | Lectura de `git diff -- apps/api/src/app.ts` + `docker-compose.yml` (confirma que solo Postgres está containerizado, sin proxy) | Ver "Foco específico", punto 1 |
| `website` es `z.unknown().optional()` literal, sin tipo estricto | PASS | Lectura directa de `schemas/public-booking.schema.ts:47` | Línea citada arriba, punto 2 |
| Barrido periódico (`setInterval`, `unref()`'d) implementado correctamente | PASS | Lectura de `middleware/public-booking-rate-limit.ts:120-131` | Sin bug de lógica encontrado |
| Tope duro + desalojo LRU (`evictIfAtCapacity`, `touch`) implementado correctamente | PASS | Lectura de `middleware/public-booking-rate-limit.ts:88-111` | Sin bug de concurrencia (middleware 100% síncrono) |
| Las 3 desviaciones declaradas por developers no introducen riesgo nuevo | PASS | Lectura cruzada de `validate.ts`, `booking.service.ts`, `errors/domain-error.ts` contra las justificaciones de la sección 5 del doc de cierre | Ver "Foco específico", punto 4 |
| Riesgo residual del `User` find-then-create: no crashea, no filtra PII | PASS (riesgo aceptado, no un "PASS" de ausencia de riesgo) | Lectura de `error-handler.ts`, confirmación de `express: "^5.2.1"` en `package.json` | Ver "Foco específico", punto 5 y SP3 |
| Cero dependencias nuevas | PASS | `git diff --stat -- package.json apps/api/package.json apps/web/package.json` (sin salida) | Comando ejecutado, sin cambios |
| Ningún log de los 3 controles imprime PII en texto plano | PASS | `grep` de `console\.` en los 6 archivos nuevos + lectura de cada línea encontrada | 3/3 líneas usan `maskPhoneNumber` |
| `apps/api/CLAUDE.md`/`docs/architecture.md` actualizados (sección 6 raíz) | FAIL | `git status` (sin cambios en ninguno de los 2 archivos) + lectura de `apps/api/CLAUDE.md` (sin sección Hito 8 Fase 2) | Ver SP1 |
| `isHoneypotFilled` captura TODO tipo no-string, incluyendo array/objeto vacío | FAIL (caso `website: []`) | Lectura de `validation/public-booking.rules.ts:61-66`, trazado manual de `String([])` | Ver SP2 |
| Reproducción end-to-end contra Postgres real (curl + SQL) de esta pasada | NOT RUN (por esta pasada) | — | No reejecuté las pruebas funcionales; me apoyé en la evidencia ya documentada en `docs/hitos/08b_public_portal_fase2_write.md` (secciones 5-6), contrastada por lectura estática del código que la produce — no es una re-ejecución independiente |

## Coverage / residual risk

- Esta pasada es una revisión de código real (diff + archivos completos), no una re-ejecución de las pruebas
  funcionales del CEO — esas pruebas (`curl` + `SELECT` directos contra Postgres, sección 6 del doc de
  cierre) no fueron repetidas por mí en esta sesión; las tomé como evidencia ya validada por el CEO y las
  usé para verificar consistencia con el código, no como sustituto de mi propia lectura de código.
- No re-ejecuté el test de carga sintético de 60 000 IPs para F3 — confirmé la lógica por lectura, que es
  suficiente para descartar un bug de concurrencia (el middleware es síncrono), pero no repetí la medición
  empírica.
- F4 (enumeración de relación cliente-tenant, ya aceptado en la revisión de diseño) y F5/F6/F8 no requerían
  nueva verificación de código — sin cambios de postura respecto a la revisión de diseño.
- SP2 es un hallazgo de código, no verificado contra tráfico real — no hay evidencia de que algún bot real
  haya explotado esta forma específica (`website: []`); es una lectura estática del predicado, marcada
  explícitamente como tal.
- No audité `apps/web` (Fase 3, fuera de alcance) ni ningún cambio de infraestructura de despliegue real
  (no existe todavía un entorno de producción para este sistema, según `docker-compose.yml` y `CLAUDE.md`).

## CEO handoff

- Departamento: **developers**.
- Tarea propuesta: cerrar `hito8-fase2-public-booking-write` con estas 3 condiciones/mejoras:
  1. **Bloqueante para el cierre de gobernanza (no para el código):** actualizar `apps/api/CLAUDE.md` y
     `docs/architecture.md` con la sección Hito 8 Fase 2 (SP1) antes de comitear — cambio de documentación
     puro, sin re-revisión de seguridad necesaria después.
  2. **Recomendado, no bloqueante:** corregir `isHoneypotFilled` para capturar `website: []`/`{}` (SP2) y
     añadir esos 2 casos a la matriz de pruebas de honeypot.
  3. **Aceptado como riesgo residual, fast-follow opcional:** manejar `P2002` en `findOrCreatePublicUser`
     para devolver `409` limpio en vez de `500` en la carrera de creación de `User` (SP3).
- Acceptance criteria: los 3 arriba, más los ya cerrados de la revisión de diseño (F1-F3, F7 confirmados en
  código real en esta pasada; F4/F5/F6/F8 sin cambios de postura).

## Founder decision needed

Ninguna — todos los hallazgos de esta pasada están dentro de la autoridad técnica ya delegada al CTO
(hallazgos de código, no de negocio) y no tocan autenticación, cifrado, ni exponen un endpoint público nuevo
más allá del ya aprobado explícitamente. El founder no necesita emitir un nuevo "Aprobado" para SP1/SP2/SP3.
