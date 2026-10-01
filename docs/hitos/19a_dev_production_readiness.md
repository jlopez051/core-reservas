# Hito 19a — Estudio de estado y recomendación: producción vs. WhatsApp

**Tarea del tracker:** `hito19-dev-production-readiness` (departamento `developers`).
**Autor:** Developers, Task Force Core Reservas.
**Naturaleza:** memo de análisis. Cero código, cero migraciones, cero dependencias tocadas.
**Verificado contra el repo real** en `HEAD` actual (working tree con `docs/architecture.md` modificado en este
mismo hito, `.claude/`/`.claudeignore` sin relación con el código, `docs/hitos/18d_fase3_crossbrowser_a11y.md`
nuevo — confirmado por `git status`).

---

## 0. Resumen ejecutivo

El proyecto tiene **dos caminos casi terminados en diseño pero sin ejecutar** (producción) y **un camino sin
empezar en absoluto** (WhatsApp). No son simétricos: producción es hoy, sobre todo, trabajo de ejecución de
infraestructura ya decidida y probada en local; WhatsApp es una arquitectura completa que no existe ni en
schema de datos. Recomendación: **producción primero**, con WhatsApp como el siguiente hito propio, por una
razón técnica concreta además de la de producto: la API oficial de Meta exige un webhook público con TLS real
para registrarse, así que WhatsApp no puede completarse sin que exista ya una infraestructura de producción real.

---

## 1. Inventario honesto de lo que falta para producción real

### 1.1 Qué ya existe (verificado, no asumido)

| Pieza | Estado | Evidencia |
|---|---|---|
| CI (workflow) | Escrito, **nunca ejecutado** | `.github/workflows/ci.yml` existe; `git remote -v` no devuelve nada — el repo no tiene remoto de git, así que GitHub Actions nunca ha corrido ni una vez. `npm run verify` sí se ha corrido en local repetidamente (última vez confirmada: Hito 18 Fase 3, 335 tests, 46 suites, todo verde). |
| Topología de despliegue | Decidida (Opción A: VPS único + Caddy/nginx), **nunca ejecutada contra infraestructura real** | `docs/hitos/14a_deployment_topology_cto.md` (comparación de 3 opciones con coste/complejidad/`TRUST_PROXY` correcto por opción) |
| Artefactos de despliegue (`Dockerfile`s, `Caddyfile`, script de migración) | Construidos y probados **solo en local** (build real, smoke test contra el Postgres de desarrollo, contenedores destruidos al terminar) | `docs/hitos/15d_security_deploy_artifacts.md` — `apps/api/Dockerfile`, `apps/web/Dockerfile`, `deploy/Caddyfile`, `apps/api/scripts/migrate-deploy.sh`, todos confirmados presentes en el repo en esta revisión |
| `trust proxy` | Configurable (no hardcoded), default seguro (`false`) | `apps/api/src/app.ts:81` (`app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY))`), `security-config.ts`. Correcto como `1` **solo** bajo la topología Opción A con un proxy de borde real — ese proxy de borde no existe todavía en ningún entorno real. |
| Guardias de arranque en producción | Resueltas | `JWT_SECRET` (Hito 12 M2) y `PLATFORM_API_KEY` (Hito 15d) rechazan arrancar con `NODE_ENV=production` si el secreto está ausente, es corto, es un placeholder conocido o tiene poca entropía. |
| Verificación de dominio en Resend | Runbook completo, **no ejecutado** | `docs/hitos/14b_domain_email_runbook.md` — tarea explícitamente del founder (requiere comprar dominio, tocar DNS, cuenta de Resend), no de desarrollo. Hoy el envío solo llega de forma fiable a la propia cuenta de Resend del founder (sandbox). |
| Backups de Postgres | **No existen en ninguna forma** | `14a` lo dice explícitamente: "ninguna opción los tiene hoy"; ni self-hosted (`pg_dump`/cron) ni gestionado (confirmar retención del plan) están configurados. |
| Rate limiters | En memoria, por proceso — **suficiente solo para instancia única** | `apps/api/src/utils/sliding-window-limiter.ts`. Con más de un proceso de `apps/api` vivo a la vez (autoscaling), el límite efectivo se relaja silenciosamente (`14a`). Un almacén compartido (Redis) es trabajo de código nuevo, fuera de alcance hasta que haya necesidad real de escalar horizontalmente. |

### 1.2 Hallazgos H1–H6 de `CEO-decision-proximo-hito.md` (2026-09-21) — estado real verificado en código

| # | Hallazgo original | Estado hoy | Evidencia |
|---|---|---|---|
| H1 | Sin tope de antelación en reservas públicas | **Resuelto** (Hito 12 M2) | `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, `validation/booking-advance.rules.ts`; confirmado server-side y no manipulable por el cliente en la revisión de `13a_appsec_review_consolidada.md`. |
| H2 | Sin endpoint de huecos libres; sesgo de solapes | **Evitado, no resuelto arquitectónicamente** | Hito 13 M6 (selector de fechas futuras) se implementó **sin** endpoint nuevo — el cálculo de huecos es 100% client-side (`apps/web/lib/business-hours.ts`), decisión de arquitectura explícita de CEO+CTO precisamente para no disparar el gate 4.4 (`architecture.md`, sección "Selector de día"). El hallazgo M6-1 de `13a` (¿de dónde sale la disponibilidad de un día futuro?) sigue siendo la pregunta correcta si en algún momento se quiere un endpoint real de disponibilidad — hoy simplemente no se construyó ese endpoint. |
| H3 | Dos revisiones de seguridad nunca ejecutadas (Fase 4 email, Hito 9 Fase A) | **Resuelto** | `docs/hitos/13a_appsec_review_consolidada.md` cubre explícitamente "todo lo añadido en Hitos 9 y 12 M2/M3/M5, que nunca pasó por appsec-review". Veredicto: GO. |
| H4 | Resend en sandbox, solo entrega a la cuenta propietaria | **Sin cambios de código; sigue pendiente de acción externa del founder** | Runbook listo (`14b`), no ejecutado. Bloquea solo la entrega a clientes reales, no el desarrollo. |
| H5 | "Hoy" del negocio puede no ser "hoy" del cliente cerca de medianoche | **Resuelto** (Hito 13 M6) | Aviso de zona horaria implementado en el selector de fecha, solo cuando aplica (`architecture.md`, sección M6). |
| H6 | Nada de producción: sin CI probado, sin despliegue, `trust proxy` inseguro por defecto | **Parcialmente resuelto** | `trust proxy` ya no es un `false` fijo sin salida — es configurable con guardas correctas (Hito 12 M2) y la topología correcta para usarlo ya está decidida (`14a`) y sus artefactos construidos y probados en local (`15d`). Lo que sigue exactamente igual que en 2026-09-21: **CI nunca se ha ejecutado en GitHub Actions** (no hay remoto) y **nada se ha desplegado contra un proveedor cloud real**. |

**Hallazgos nuevos desde entonces, todavía abiertos (no bloqueantes para el código ya desplegado, sí relevantes para producción):**
- **M6-2** (`13a`): el cupo del rate-limit sostenido (20 peticiones/24h) se comparte entre todos los clientes de una misma instancia de `apps/web` mientras no haya un proxy de borde real fijando `TRUST_PROXY` correctamente — la propia revisión advierte que la probabilidad de disparo sube con el selector de fechas ya en producción (M6). Se resuelve con la ejecución real de la Opción A, no con código nuevo.
- **SP3**: `findOrCreatePublicUser` sigue sin ser atómico (find-then-create sin transacción) — riesgo aceptado, sin cambios.
- **S-1**: parcialmente resuelto (ver H6) — falta la ejecución real, no el código.

### 1.3 Estimación de esfuerzo relativa para cerrar producción

| Pieza | Esfuerzo relativo | Por qué |
|---|---|---|
| Ejecutar Opción A (VPS + Caddy, dominio, TLS, firewall, variables de entorno reales) | **Mediano** | El diseño y los artefactos (`Dockerfile`s, `Caddyfile`, script de migración) ya están construidos y probados en local; falta la ejecución contra infraestructura real, que trae su propia fricción (DNS, primer arranque real, ajuste fino) pero no diseño nuevo. |
| Conseguir que CI corra de verdad en GitHub Actions | **Pequeño** | El workflow ya existe; falta crear el remoto y empujar. Riesgo real: el entorno de GitHub Actions puede revelar diferencias con el entorno local que nunca se han visto (Node exacto, memoria, timeouts). |
| Verificación de dominio en Resend | **Pequeño**, pero es tarea del founder, no de desarrollo | Runbook completo, solo requiere ejecutar los pasos. |
| Backups de Postgres (configurar + probar una restauración real) | **Pequeño-mediano** | Hoy no existe nada; hay que decidir self-hosted vs. gestionado y, en cualquier caso, probar una restauración real al menos una vez (un backup nunca probado no cuenta como backup, per `14a`). |
| Rate limiter compartido (Redis) para escalar horizontalmente | **No necesario todavía** | Bajo la Opción A (instancia única) el problema queda neutralizado por la propia topología. Solo se vuelve necesario si se decide escalar `apps/api` a más de un proceso. |

---

## 2. Qué exigiría técnicamente el bot de WhatsApp

### 2.1 API oficial (Meta Cloud API) vs. librería no oficial (tipo `whatsapp-web.js`)

| | API oficial (Meta Cloud API) | Librería no oficial (`whatsapp-web.js` y similares) |
|---|---|---|
| Aprobación previa | Requiere cuenta de Meta Business verificada, número de teléfono registrado y verificado, y (para conversaciones iniciadas por el negocio) plantillas de mensaje pre-aprobadas por Meta | Ninguna — se conecta simulando un cliente de WhatsApp Web real |
| Cumplimiento de ToS | Cumple los términos de Meta | **Viola los Términos de Servicio de WhatsApp** — es ingeniería inversa del protocolo de WhatsApp Web, no una integración soportada. Los mecanismos anti-baneo de `CLAUDE.md` sección 3 (rate limiting, delays simulados, prevención de bucles) **reducen el riesgo de detección, pero no eliminan la violación de ToS en sí** — el número puede ser suspendido por Meta en cualquier momento, sin aviso ni vía de apelación garantizada, con o sin buen comportamiento del bot |
| Coste | **No puedo verificar aquí el precio actual por conversación de Meta** — su modelo de facturación (por conversación, con categorías que cambian de nombre y tarifa periódicamente) debe consultarse directamente en la documentación oficial de Meta antes de comprometer presupuesto; no debe asumirse ni inventarse una cifra en este memo | Gratis en cuanto a licencia (proyecto open source), pero el coste real es el riesgo de baneo del número de negocio, que interrumpe el servicio a todos los tenants sin aviso |
| Estabilidad | Alta — API HTTP estable con versión, changelog público | Baja — depende de ingeniería inversa de un protocolo que Meta puede cambiar sin aviso, rompiendo la librería |
| Requisito técnico distintivo | **Webhook público HTTPS** con certificado TLS válido para que Meta entregue mensajes entrantes — Meta no completa el registro del webhook sin una URL pública real y verificable | No requiere webhook público — usa una sesión persistente tipo navegador (Puppeteer/Chromium headless) que mantiene una conexión saliente, con su propio problema de sesión/reconexión |

**Implicación arquitectónica clave para este proyecto:** la API oficial **no puede activarse sin que ya exista
infraestructura de producción real** (dominio + TLS + endpoint público alcanzable) — el propio proceso de
registro de Meta lo exige. Esto no es una preferencia de arquitectura, es un requisito duro del proveedor.

### 2.2 Gates que dispara, según `CLAUDE.md` sección 4

- **Gate 4.2 (dependencias):** cualquiera de las dos rutas añade dependencias nuevas a `package.json` —
  el SDK/cliente HTTP para la Cloud API (aunque técnicamente podría construirse solo con `fetch` nativo, sin
  SDK, minimizando esto), o `whatsapp-web.js` + su dependencia de Puppeteer/Chromium (mucho más pesada, con
  su propia superficie de mantenimiento) para la vía no oficial. **Requiere "Aprobado" explícito del founder
  antes de instalar nada**, según el patrón ya establecido en este proyecto (ningún hito hasta ahora ha
  tocado dependencias sin esa aprobación).
- **Gate 4.4 (endpoints públicos nuevos):** la API oficial de Meta **exige** un webhook público nuevo
  (`POST /api/whatsapp/webhook` o equivalente) para recibir mensajes entrantes y confirmaciones de entrega.
  Este es exactamente el mismo tipo de decisión que `13a_appsec_review_consolidada.md` ya identificó para
  M6-1: **no debe escribirse una sola línea de este endpoint sin que el founder dé el "Aprobado" explícito
  primero**, y ese diseño debería pasar por su propia revisión de `appsec-review` antes de implementación —
  mismo patrón que ya se usó para el endpoint de reservas públicas (Hito 8 Fase 2).
- **Gate 4.3 (auth/seguridad):** verificar la firma de cada webhook entrante de Meta (`X-Hub-Signature-256`)
  es, en sentido estricto, middleware de seguridad nuevo — también requeriría aprobación explícita.

### 2.3 Arquitectura de estado de conversación / colas — hoy no existe nada de esto

Verificado contra `prisma/schema.prisma`: no hay ningún modelo `Conversation`, `Message`, `ConversationState`
ni nada equivalente. El único rastro de WhatsApp en todo el código es el campo `Tenant.whatsappNumber
String` (obligatorio en el schema, pero usado hoy solo como un dato de contacto que ningún flujo real
consume) y comentarios de documentación que anticipan el bot como "futuro consumidor" de la lógica ya
existente (`tenant.service.ts`, `user.service.ts` documentan explícitamente que sus invariantes de negocio
"deben valer igual para cualquier llamador no-HTTP futuro, ej. el bot de WhatsApp" — la lógica de dominio
sí se diseñó pensando en esto, pero no existe el módulo que la invoque).

Lo que haría falta construir, sin nada de lo cual exista hoy:
1. **Modelo de datos de conversación** (migración → gate 4.1): al menos un estado por `(Tenant, User)` que
   recuerde en qué paso del flujo de reserva está el cliente (equivalente conversacional al `booking.rules.ts`
   ya existente, que es una máquina de estados para `Booking`, no para una conversación).
2. **Contador de fallos de comprensión por chat**, para implementar el "Fallback a Humano" de `CLAUDE.md`
   sección 3 (más de 2 fallos → pausar automatización + emitir evento al Dashboard) — hoy no hay ningún
   mecanismo de eventos/alertas hacia `apps/web` para nada, ni siquiera para esto.
3. **Cola o worker separado del ciclo request/response de Express**, para los delays asíncronos simulados
   anti-baneo (`CLAUDE.md` sección 3) y para procesar webhooks de forma resiliente (reintentos, no bloquear
   el hilo principal de la API). Hoy `apps/api` es puramente síncrono request→response; no hay ningún
   worker, cola ni cron.
4. **Rechazo educado de multimedia**: técnicamente sencillo con la Cloud API (el payload del webhook ya
   tipa el mensaje entrante como `text`/`image`/`audio`/`document`/`sticker`), más frágil con una librería
   no oficial (depende de cómo esa librería exponga los tipos de mensaje).
5. **Reutilización de la lógica de negocio existente**: `booking.service.ts`, `tenant.service.ts`, etc. ya
   están diseñados para ser agnósticos del llamador HTTP (comentarios explícitos en el código lo confirman),
   así que el bot no tendría que reimplementar las reglas de reserva — sí tendría que traducir texto libre de
   WhatsApp a las mismas llamadas de servicio que hoy dispara el portal público.

**Conclusión de esta sección:** esto es, en la propia caracterización que ya hizo el CTO en
`cto-memo-hito9-blueprint-architecture.md` al descartar WhatsApp como alternativa rápida para las
notificaciones de estado, **"un hito propio, no un fast-follow de una tarde"** — y esa cita es de hace varios
hitos; nada de la arquitectura de conversación/colas se ha construido desde entonces.

---

## 3. Recomendación técnica razonada sobre el orden

**Recomendación: producción primero, WhatsApp después — con un memo de arquitectura del CTO antes de la
primera línea de código de WhatsApp, tal como el propio `CEO-decision-proximo-hito.md` ya preveía.**

### 3.1 Por qué no "WhatsApp primero"

1. **Requisito técnico duro, no de preferencia:** la API oficial de Meta no permite registrar un webhook sin
   una URL pública con TLS real. Sin ejecutar al menos una versión mínima de la topología de producción
   (dominio + certificado + endpoint alcanzable), **no es posible siquiera completar el alta del canal
   oficial**. La vía no oficial evita este requisito técnico, pero lo hace violando los ToS de WhatsApp —
   cambiar de "qué infraestructura falta" a "qué riesgo de negocio se acepta", una decisión que le
   corresponde al founder, no a developers, y que este memo no recomienda tomar solo para saltarse el
   requisito de infraestructura.
2. **Si se lanzara igualmente contra el entorno de desarrollo:** el bot estaría escribiendo `Booking`s y
   `User`s reales de clientes finales contra la base de datos de desarrollo local (`core_reservas_dev`, sin
   backups, sin TLS, sin dominio real) — el mismo problema que ya se evitó deliberadamente en cada hito
   anterior (ningún dato de prueba real de negocio se ha mezclado con datos reales en todo el proyecto, según
   la disciplina que documentan Hitos 14-18).
3. **Superficie de gates sin resolver:** WhatsApp dispara 4.2 (dependencias) y, con la vía oficial, 4.4
   (webhook público) — ambos requieren aprobación explícita ANTES de escribir código, y ninguno de los dos
   diseños existe todavía siquiera en forma de memo de arquitectura (a diferencia de producción, donde
   `14a`/`15d` ya resolvieron el diseño y probaron la ejecución en local).

### 3.2 Por qué no "solo producción, sin WhatsApp, indefinidamente"

El objetivo declarado del proyecto (`CLAUDE.md` sección 1, y el propio `package.json` raíz: "SaaS
multi-inquilino de gestión de reservas **vía WhatsApp** y Dashboard") no se cumple con un portal web aunque
esté en producción real — sería un MVP de reservas por dashboard/portal web, no el producto que el founder
definió. Dicho esto, el portal web + dashboard **sí es hoy un producto completo y usable de forma
independiente** (backend, frontend, emails, RBAC, portal público, panel de finanzas — todo construido,
probado y, según `18d`, visualmente "pulido" y verificado en Chromium+WebKit, con limitaciones honestas:
Firefox real sigue sin verificar por un bloqueo de firma de código que requiere una acción manual de una
persona, y el móvil probado es emulación, no un dispositivo físico real). Eso significa que un piloto en
producción con solo el canal web **sí es un hito con valor real y verificable**, no un callejón sin salida —
simplemente no es el producto final.

### 3.3 Por qué el orden "producción → WhatsApp" y no al revés, en una frase

**Producción es hoy, sobre todo, ejecución de un diseño ya cerrado y probado en local (riesgo técnico bajo,
esfuerzo mediano); WhatsApp es una arquitectura nueva de punta a punta que ni siquiera tiene su primer memo
de diseño, y su propia dependencia técnica (webhook con TLS real) obliga a que la producción exista primero
de todos modos.**

### 3.4 Condición del founder que motivó aparcar WhatsApp — ¿ya se cumple?

`CEO-decision-proximo-hito.md` (2026-09-21) registra que el founder aparcó WhatsApp "hasta tener un producto
pulido". El rediseño visual (Hitos 16-18) está commiteado y en gran parte verificado (`18d`): Chromium y
WebKit reales sin errores, 0 violaciones de accesibilidad automatizada en los dos tiers probados, móvil
emulado sin regresión. **No está 100% cerrado**: Firefox real queda pendiente de una acción manual de una
persona (un solo comando `codesign`, ya documentado en `18d` sección 4.3) y no hay verificación con un lector
de pantalla real ni un dispositivo físico. Esto es relevante para el founder porque, si su criterio de
"pulido" exige cierre total cross-browser, técnicamente aún falta ese paso pequeño y puntual — pero no cambia
la recomendación de orden: ese cierre es independiente de la secuencia producción-antes-que-WhatsApp.

---

## 4. Lo que necesito del founder para poder avanzar

1. Confirmar el orden recomendado (producción → WhatsApp) o indicar uno distinto.
2. Si se confirma "producción primero": aprobar el arranque de la ejecución de la Opción A (VPS + Caddy) —
   esto no dispara ningún gate por sí solo (no toca `package.json`, no es una migración, no expone un
   endpoint nuevo), pero sí implica gasto real (dominio, VPS, Postgres gestionado si se elige) que el
   founder debe decidir, no developers.
3. Ejecutar personalmente el runbook de Resend (`14b`) y, si el criterio de "pulido" lo exige, el comando de
   `codesign` de `18d` sección 4.3 para cerrar la verificación de Firefox real.
4. Cuando se decida empezar WhatsApp: encargar al CTO un memo de arquitectura previo (mismo patrón que
   `cto-memo-hito9-blueprint-architecture.md`), que entre otras cosas debe fijar API oficial vs. no oficial
   antes de que developers toque `package.json`.
