## CTO memo — hito19-direccion-estrategica (estudio de taskforce completo, decisión de dirección)

**Alcance:** el founder pidió al CEO convocar a los 8 departamentos más CTO para un estudio del estado
actual y una recomendación de dirección: ¿producción, bot de WhatsApp, u otra cosa? Este memo es la pieza
técnica de ese estudio — arquitectura de producción, arquitectura del bot, secuencia recomendada y riesgos
residuales. No sustituye el resto del taskforce (Marketing/Diseño/Legal/Finanzas tienen sus propios
informes); cubre exclusivamente lo que me corresponde como par ejecutivo técnico. Cero código, cero
instalación, cero gate disparado por este memo en sí — es análisis, no implementación.

**Punto de partida que este memo no reabre:** el CEO ya recomendó (`CEO-decision-proximo-hito.md`,
2026-09-21) aparcar WhatsApp "hasta tener un producto pulido". Verifiqué que esa condición se cumplió:
Hitos 16-18 (Moods, Bento, tipografías reales, split-screen) están commiteados, y `18d_fase3_crossbrowser_a11y.md`
cierra la verificación cross-browser/a11y (WebKit real OK, móvil emulado OK, axe-core 0 violaciones; Firefox
real queda como único punto suelto, ver Riesgos residuales). El producto pulido ya existe. La pregunta que
el founder hace ahora — producción vs. WhatsApp vs. otra dirección — es exactamente la siguiente decisión
lógica, y este memo la responde con arquitectura, no con preferencia.

---

### Finding / impacto de negocio

**Ni "producción" ni "WhatsApp" son un solo movimiento — son dos programas de arquitectura con
prerrequisitos cruzados, y construir el segundo antes de resolver el primero garantiza reconstruir trabajo.**
Tres hallazgos concretos, verificados contra el código y contra memos previos ya cerrados (no repito su
verificación, la cito):

**1. Producción no está bloqueada por falta de análisis — está bloqueada por falta de ejecución de un plan ya
escrito.** `docs/hitos/14a_deployment_topology_cto.md` (mi propio memo, 2026-09-24) ya entregó 3 opciones de
topología con coste, `TRUST_PROXY` correcto por opción, y una recomendación firme (Opción A: VPS único con
proxy de borde). Nada de eso se ha ejecutado: `docker-compose.yml` sigue conteniendo solo `db`, no existe
`Dockerfile` para `apps/api` ni `apps/web`, `.github/workflows/ci.yml` existe pero **nunca se ha ejecutado**
(el repo no tiene remoto de git — `docs/architecture.md`, sección CI), y no hay ningún script de
`prisma migrate deploy` en el flujo de despliegue (solo `migrate dev`, que exige TTY y aprobación explícita).
Esto no es deuda de diseño — es deuda de ejecución sobre un diseño ya aprobado por mí mismo hace 6 días de
trabajo del proyecto.

**2. El bot de WhatsApp tiene una decisión de API que el propio `CLAUDE.md` raíz ya inclina hacia un lado, y
verifiqué esa inclinación contra la realidad actual de 2026, no contra una suposición de 2025.** Confirmé
con búsqueda web (septiembre-octubre 2026): las bibliotecas no oficiales (Baileys, whatsapp-web.js) simulan
una sesión de WhatsApp Web sobre una cuenta personal, violan los Términos de Servicio de Meta de forma
directa, y el riesgo de baneo es real e impredecible ("puedes operar meses sin problemas, o ser baneado en
una semana, sin patrón predecible" — consenso de las fuentes consultadas). La sección 3 de `/CLAUDE.md` raíz
exige explícitamente "prevención de baneos" como regla de dominio no negociable. Una biblioteca no oficial no
mitiga ese riesgo — lo es. La API oficial (Meta Cloud API) es, según las mismas fuentes, "el camino
ban-resistant y conforme a ToS para negocios". Esto no es una preferencia técnica mía — es la única opción
compatible con una regla que el founder ya escribió en la constitución del proyecto.

**3. El bot de WhatsApp no es una extensión del backend actual — necesita una pieza de arquitectura que hoy
no existe en absoluto: estado de conversación multi-turno persistente.** Verifiqué el backend real
(`apps/api/src`): es 100% stateless request/response (Express + Prisma, cada `POST`/`PATCH` lee, valida,
escribe, responde — sin memoria entre requests salvo lo que vive en Postgres como entidad de negocio). Los
únicos componentes con estado en memoria del sistema hoy son los limitadores de tasa
(`utils/sliding-window-limiter.ts`), y **ya están documentados como no aptos para más de una instancia**
(`14a`, `13a` hallazgo M6-2: "el límite efectivo pasa a ser `max × instancias`"). Un bot de WhatsApp con
flujo conversacional (CLAUDE.md §3: "si el bot falla en comprender la intención del usuario más de 2 veces en
el mismo flujo, debe pausar... y emitir un evento hacia el Dashboard") necesita, por definición, recordar en
qué paso de la conversación está cada número de teléfono, cuántos fallos lleva ese chat, y si está pausado —
estado que debe sobrevivir un restart del proceso y ser consistente si algún día hay más de una instancia. Eso
es una pieza nueva (store de conversación — Postgres o Redis, no memoria de proceso), no una reutilización de
lo que ya existe.

---

### Options / tradeoffs

#### A. Arquitectura para producción real — qué falta y riesgo por pieza

| Pieza | Estado hoy | Riesgo si se deja como está | Esfuerzo |
|---|---|---|---|
| CI (`ci.yml`) | Escrito, **nunca ejecutado** (sin remoto git) | Ningún cambio futuro está protegido por una corrida real de `verify` en un entorno limpio — el "verde" que reportan los hitos es siempre local, nunca reproducido en un entorno ajeno al del agente | Bajo: crear remoto, push, verificar una corrida real |
| Pipeline de despliegue | No existe (sin `Dockerfile`, sin proceso systemd/pm2 documentado) | Sin esto no hay "producción" en ningún sentido operable — es el bloqueante raíz de todo lo demás en esta tabla | Medio (`14a` ya lo dimensiona: Opción A, 10-50 USD/mes, 2 `Dockerfile`s o systemd + `Caddyfile`) |
| Gestión de secretos en entorno real | Solo `.env` local; `JWT_SECRET` tiene guardia de arranque en producción, **`PLATFORM_API_KEY` no tiene ninguna** (`13a`, hallazgo S-5 parcial) | Una clave de plataforma débil o de ejemplo en producción no es detectada por ningún chequeo automático — depende de que un humano la rote a mano | Bajo (documentar + rotar antes del primer despliegue) |
| `trust proxy` correcto | Configurable (`TRUST_PROXY`), default seguro (`false`), pero **sin ningún proxy de borde real desplegado hoy** ningún valor "correcto" existe todavía | Con Opción A de `14a` sin ejecutar, `TRUST_PROXY=1` sería inseguro si se fijara hoy (nada garantiza que `apps/api` no sea alcanzable directamente) | Ya resuelto en diseño (`14a`); falta desplegar la topología que lo hace correcto |
| Limitadores en memoria (rate-limit, login) | Funcionan correctamente **solo con una instancia** de `apps/api` | Cualquier topología con autoscaling o múltiples procesos relaja el límite silenciosamente sin que ningún test lo detecte (`14a` sección 3, último punto) | Alto si se necesita escalar — requiere Redis u otro store compartido; **no bloqueante mientras el piloto sea de instancia única (Opción A)** |
| Backups de Postgres | Ninguno (`14a`: "ninguna opción los tiene hoy") | Pérdida de datos sin recuperación posible ante un fallo de disco/corrupción | Bajo-medio (`pg_dump` por cron o Postgres gestionado con retención confirmada, más una restauración de prueba real) |
| Migraciones en producción | Sin script de `prisma migrate deploy` en ningún flujo de despliegue | Un despliegue real no tiene, hoy, ningún camino automatizado ni documentado para aplicar el esquema aprobado | Bajo (añadir al script de arranque/deploy) |
| Dominio de email verificado (Resend) | Sandbox — solo entrega a la cuenta propietaria (`CEO-decision-proximo-hito.md`, H4) | Ningún cliente final real recibe confirmaciones/cancelaciones por email hasta resolver esto | Bajo, pero es tarea de configuración externa con plazo propio, no de código |

Ninguna pieza de esta tabla requiere una decisión de arquitectura nueva — **todas ya están diseñadas y
documentadas** (`14a` es el plan completo). Lo que falta es ejecución bajo aprobación del founder, no más
análisis.

#### B. Arquitectura para el bot de WhatsApp

**Decisión de API — Meta Cloud API (oficial) vs. biblioteca no oficial (Baileys/whatsapp-web.js):**

| | Meta Cloud API (oficial) | Biblioteca no oficial |
|---|---|---|
| Cumplimiento de `/CLAUDE.md` §3 ("prevención de baneos") | Compatible por diseño — es el canal soportado por Meta para negocios | Incompatible en la práctica: automatizar una cuenta personal viola el ToS de Meta directamente; el riesgo de baneo no se "previene", se acepta |
| Gates que dispara | **4.2** (nueva dependencia — SDK oficial o llamadas HTTP directas a la Graph API) y **4.4** (webhook público entrante — Meta exige una URL HTTPS pública para recibir mensajes, con verificación de reto `GET` y firma `X-Hub-Signature-256`) | Mismo 4.2 (Baileys/whatsapp-web.js como dependencia) y potencialmente el mismo 4.4 si se expone un endpoint de estado; además ninguna mitigación real al riesgo que §3 exige prevenir |
| Coste | Desde julio 2025, precio por mensaje de plantilla entregado (no ya por conversación de 24h), variable por país y categoría — ejemplos verificados: ~$0.0014 India, ~$0.0034 EE.UU., $0.022-$0.055 Europa occidental (UK/Alemania), más el margen del BSP si se usa uno (~$0.003-$0.010/mensaje). Desde el 1 de octubre de 2026, Meta cobra también por respuestas de servicio más allá de las primeras 1.000/mes por número. Costo no trivial de estimar sin saber volumen esperado — ver Riesgos residuales | Sin coste de plataforma, pero con costo de negocio no acotable: baneo del número usado para operar el bot, sin aviso, sin recurso |
| Verificación de negocio | Requiere verificación de Meta Business (proceso externo, con plazo propio, no instantáneo) | No requiere verificación, precisamente porque no es un canal soportado |

**Recomendación de API: Meta Cloud API.** No es solo la opción más segura técnicamente — es la única
compatible con una regla de dominio que el propio proyecto ya se impuso por escrito.

**Pieza de arquitectura NUEVA que hoy no existe en absoluto (más allá de lo que ya exige CLAUDE.md §3):**

1. **Estado de conversación multi-turno persistente.** Necesita una tabla/entidad nueva (p.ej.
   `ConversationState` o similar, scoped por `tenantId` + `phoneNumber`, con el paso actual del flujo, el
   contador de fallos de comprensión, y un flag `pausedForHuman`) — esto es una migración de esquema (gate
   4.1), no solo una dependencia. No existe ningún precedente de esto en el código actual: todo lo que hoy
   toca `User`/`Booking` es transaccional y sin memoria de flujo entre requests.
2. **Cola de mensajes salientes con rate limiting real de WhatsApp (distinto del rate-limit HTTP que ya
   existe).** El `sliding-window-limiter.ts` actual protege `apps/api` de abuso de clientes HTTP entrantes —
   no tiene ningún mecanismo para espaciar mensajes SALIENTES hacia la Graph API de Meta (que tiene sus
   propios límites de volumen y throughput por número de teléfono). Esto es una pieza nueva: una cola
   (en proceso como mínimo, con más razón un store real si se considera más de una instancia) que
   serialice y espacie el envío, no solo el CLAUDE.md §3 "delays asíncronos simulados" (que es UX de
   conversación, no protección de cuota de plataforma).
3. **Verificación de firma del webhook entrante** (`X-Hub-Signature-256` de Meta) — pieza de seguridad nueva,
   distinta de `authenticate`/`platformAuth` ya existentes, porque el llamante no es un `Operator` ni la
   plataforma interna, es Meta. Cae directamente bajo el gate 4.3 ("modificar... middlewares de seguridad")
   además del 4.4.
4. **Canal de alerta "requiere atención humana" hacia el Dashboard.** CLAUDE.md §3 lo exige explícitamente.
   El patrón más cercano que ya existe es `PendingBookingsProvider` (sondeo cada 30s de `GET
   /api/bookings?status=PENDING`) — reutilizable como PATRÓN, no como código: haría falta un endpoint nuevo
   (`GET /api/conversations?status=NEEDS_HUMAN` o extender uno existente) y su propio estado en el frontend.
   No es trabajo grande, pero es pieza nueva, no una reutilización directa.
5. **Rechazo de multimedia.** El más simple de los cuatro — la Graph API entrega el tipo de mensaje entrante
   en el payload del webhook; es lógica de branching, no infraestructura nueva. Lo incluyo por completitud
   porque el encargo lo pide, no porque sea un riesgo arquitectónico.

Ninguna de estas 5 piezas es una extensión trivial de Clean Architecture ya existente — los puntos 1 y 2 son
infraestructura con estado que el proyecto no ha necesitado hasta ahora (todo lo construido en Hitos 1-18 es
deliberadamente stateless entre requests, salvo los limitadores en memoria, que ya están documentados como
limitados a una instancia).

---

### Recomendación

**Producción real primero, bot de WhatsApp segundo — en ese orden, no en paralelo.**

Razón de arquitectura, no de preferencia: **todas las piezas nuevas del bot dependen de una base de
producción real que hoy no existe.**

1. El webhook de Meta Cloud API (gate 4.4) exige una URL HTTPS pública, estable, con el `apps/api` **no
   alcanzable directamente** salvo por esa ruta — exactamente el requisito que `14a` ya identificó como el
   punto fuerte de la Opción A (VPS + proxy de borde) y el punto débil sin resolver de las Opciones B/C. Sin
   la topología de producción desplegada, no hay dónde recibir el webhook de forma segura.
2. El estado de conversación (punto B.1) necesita persistencia real y, si algún día hay más de una instancia
   de `apps/api`, un store compartido — construirlo hoy sobre la topología de desarrollo local (`docker-compose.yml`
   solo con `db`, sin backups, sin `trust proxy` resuelto) significa que el mismo trabajo de "hacerlo apto para
   producción" habría que rehacerlo dos veces: una para el estado de conversación, otra para todo lo demás que
   ya estaba pendiente. Invertir el orden no ahorra trabajo, lo duplica.
3. La cola de mensajes salientes (punto B.2) hereda exactamente la misma limitación ya documentada de los
   limitadores en memoria (`14a`, `13a` M6-2) si se construye antes de resolver la topología de instancia
   única/store compartido — es la MISMA clase de riesgo, aplicado a un componente nuevo, evitable simplemente
   secuenciando en el orden correcto.
4. Meta exige verificación de negocio para el Cloud API — es un trámite externo con plazo propio (análogo al
   dominio verificado de Resend, `CEO-decision-proximo-hito.md` H4) que conviene iniciar en paralelo a la
   ejecución de producción, no después, para no bloquear el inicio del bot por un trámite administrativo una
   vez la infraestructura ya esté lista.

**Secuencia recomendada:**

1. Ejecutar `14a` Opción A (VPS + proxy de borde) — topología, `Dockerfile`s, CI verificado contra un remoto
   real, secretos de producción reales, backups probados, `prisma migrate deploy` en el flujo de despliegue.
   Esto es trabajo ya diseñado, sin decisiones de arquitectura pendientes.
2. En paralelo (no bloqueante): iniciar verificación de negocio de Meta y confirmar dominio de Resend — ambos
   son trámites externos con plazo propio.
3. Memo de arquitectura completo del bot (CTO, antes de código — mismo patrón que `hito8-fase2` y `hito9`):
   diseño del `ConversationState`, la cola de salida, y el endpoint de webhook con verificación de firma,
   contra la topología de producción YA desplegada, no contra localhost.
4. `appsec-review` de diseño del webhook antes de escribir código (mismo patrón que M6-1 en `13a` — un
   endpoint público nuevo con gate 4.4 no se implementa sin esa revisión previa).
5. Implementación del bot, con el gate 4.1 (migración de `ConversationState`), 4.2 (dependencia del SDK/HTTP
   client de Meta) y 4.4 (webhook) aprobados explícitamente por el founder, en ese orden.

**Riesgo concreto de invertir el orden:** construir el bot ahora, sobre `docker-compose.yml` local y sin
topología de producción, obligaría a exponer un webhook público de alguna forma provisional (túnel tipo
ngrok, o un despliegue apresurado sin las salvaguardas de `14a`) — exactamente el patrón que `13a` (hallazgo
M6-1/M6-2) ya identificó como peligroso para un endpoint público nuevo sin rate-limit propio y sin topología
resuelta. El trabajo de producción no desaparece al construir el bot primero; se pospone y se hace peor,
bajo presión, con un endpoint público ya en producción encima.

---

### Authority / scope

Memo de dirección técnica del CTO — no toca autenticación, encriptación ni middleware de seguridad
existente, no expone ningún endpoint nuevo, no instala ninguna dependencia, no ejecuta ninguna migración.
No es una tarea del tracker de departamentos (instrucción explícita del founder para esta consulta) — no se
ha escrito ni modificado ningún estado del `company project`/tracker como parte de este memo. Las
aprobaciones de founder bajo la sección 4 de `/CLAUDE.md` raíz que este memo identifica (gates 4.1/4.2/4.4
para el bot; ninguna para la ejecución de `14a`, que ya fue diseñada sin gate salvo las migraciones/dependencias
puntuales que ella misma señala) siguen pendientes de solicitarse en el momento de cada tarea concreta, no
aquí.

### Work product

- Este memo: `docs/hitos/cto-memo-hito19-direccion-estrategica.md`.
- Fuentes revisadas (sin modificar): `/Users/juanlopez/PERSONAL PROJECTS/01_Activos/PROYECTO_ALPHA/CLAUDE.md`
  (completo, especialmente secciones 3 y 4), `docs/architecture.md` (completo), `docs/hitos/CEO-decision-proximo-hito.md`,
  `docs/hitos/14a_deployment_topology_cto.md`, `docs/hitos/13a_appsec_review_consolidada.md`,
  `docs/hitos/18d_fase3_crossbrowser_a11y.md`, `docs/hitos/cto-memo-hito9-blueprint-architecture.md`,
  `docs/hitos/cto-memo-hito8-fase2-public-booking-write.md`, `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`,
  `docs/hitos/cto-memo-hito8-fase4-email-provider.md`, `package.json` raíz, `apps/api/package.json`,
  `prisma/schema.prisma` (campo `whatsappNumber` existente, sin uso funcional), búsqueda web (WhatsApp Cloud
  API pricing octubre 2026; riesgo de baneo de bibliotecas no oficiales, septiembre-octubre 2026).

### Evidence

| Check | Estado | Método | Resultado |
|---|---|---|---|
| CI nunca ejecutado, sin remoto de git | PASS (hallazgo confirmado, ya documentado) | Lectura de `docs/architecture.md` sección CI | Confirmado, sin cambios desde su documentación original |
| No existe `Dockerfile` para `apps/api`/`apps/web`, `docker-compose.yml` solo levanta `db` | PASS | Lectura de `14a` (verificado contra HEAD `427e395`) + confirmación de que no hay commits de infraestructura desde entonces | Sin cambios |
| `TRUST_PROXY` configurable pero sin proxy de borde real desplegado | PASS | Lectura de `13a` (hallazgo M6-2, HEAD `5dc1484`) y `14a` | Sin cambios desde la última pasada de appsec-review |
| No existe ningún módulo de bot de WhatsApp en el código; solo `Tenant.whatsappNumber` como campo sin lógica asociada | PASS | `grep -ril whatsapp apps/*/src` (excluyendo `.next`/`dist`) + `grep whatsapp prisma/schema.prisma` | Coincide con lo ya reportado en `cto-memo-hito9-blueprint-architecture.md`: solo comentarios/referencias de tipo, cero lógica de bot |
| Bibliotecas no oficiales de WhatsApp violan ToS de Meta, riesgo de baneo real e impredecible | PASS | Búsqueda web, múltiples fuentes independientes, septiembre-octubre 2026 | Consistente entre fuentes; confirma la lectura de CLAUDE.md §3 como señal hacia la API oficial |
| Meta Cloud API: precio por mensaje de plantilla entregado, variable por país/categoría, cambio de modelo octubre 2026 | PASS | Búsqueda web, septiembre-octubre 2026 | Cifras de ejemplo obtenidas (no verificadas contra la página oficial de Meta en vivo — ver Riesgos residuales) |
| Producto "pulido" (condición del CEO de 2026-09-21) cumplida — Hitos 16-18 commiteados y verificados | PASS | Lectura de `docs/architecture.md` (secciones Hito 17a/18b/18c) + `18d_fase3_crossbrowser_a11y.md` + `git log` (commits recientes) | Confirmado; único punto suelto es Firefox real (ver Riesgos residuales), no bloqueante para esta decisión |
| Código real de producción o del bot | NOT RUN | — | Fuera de alcance explícito de este memo (mandato: estudio de dirección, cero código) |

### Tradeoffs / residual risks

- **Costes reales de Meta Cloud API no verificados contra la página oficial en vivo** — las cifras citadas
  vienen de búsqueda web con fuentes de terceros, mismo patrón de limitación de evidencia que ya declaré en
  `cto-memo-hito8-fase4-email-provider.md` para SendGrid. No cambia la recomendación de API (la razón de
  fondo es ToS/CLAUDE.md §3, no el coste), pero el coste real por mensaje debe reverificarse contra
  `developers.facebook.com` antes de presupuestar el bot, y depende de un dato que no tengo: volumen esperado
  de mensajes por tenant/mes.
- **Capacidad real de hosting no verificada** — los costes de `14a` (10-50 USD/mes, Opción A) son estimaciones
  de mercado de proveedores VPS genéricos, no una cotización real ni una prueba de carga contra el tráfico
  esperado del piloto. No tengo datos de volumen de tenants/reservas esperado para validar que un VPS de
  2 vCPU/2-4GB es suficiente más allá de la estimación cualitativa ya hecha.
- **Firefox real (Gecko) sigue sin verificar** (`18d`, bloqueo de firma de código, fix identificado no
  ejecutado por decisión correcta del entorno del agente) — no bloquea esta recomendación (es un detalle de
  verificación visual del portal ya construido, no de la decisión de dirección), pero queda como acción
  pendiente de una persona con macOS real antes de considerar el rediseño 100% cerrado.
- **Verificación de negocio de Meta** — no tengo visibilidad de cuánto tarda el proceso real de Meta Business
  Verification para este founder/negocio concreto; recomendé iniciarlo en paralelo a la ejecución de `14a`
  precisamente para no descubrir ese plazo tarde, pero no puedo estimarlo sin que el founder lo inicie.
- Este memo no resuelve la pregunta de negocio de si el volumen esperado justifica el coste por mensaje de
  Meta frente al valor de una reserva — eso es una decisión de Finanzas/founder con los datos reales de
  `docs/hitos/15b_precios_monetizacion.md`, no una pregunta que la arquitectura pueda responder sola.

### CEO handoff

Recomiendo registrar en el tracker, cuando el CEO decida avanzar: (1) tarea `hito19-produccion-ejecucion`
(departamento `developers`), acceptance = los 7 puntos de la tabla A de este memo, dependsOn ninguno (diseño
ya cerrado en `14a`); (2) tarea paralela, no bloqueante, de verificación de negocio de Meta y confirmación de
dominio Resend (posiblemente `small-business`/`developers` según quién gestione las cuentas externas); (3)
tarea futura `hito20-whatsapp-blueprint` (CTO, cero código) que solo se abre DESPUÉS de que (1) esté
desplegado — diseño del `ConversationState`, la cola de salida y el webhook firmado, seguido de su propio
`appsec-review` de diseño antes del primer commit, mismo patrón que Hito 8 Fase 2.

### Founder decision needed

1. **¿Aprueba avanzar con la ejecución de `14a` Opción A (producción real) como siguiente paso inmediato?**
   Es la recomendación de este memo; no requiere una decisión de arquitectura nueva, solo autorización para
   ejecutar un plan ya diseñado y los gates puntuales que esa ejecución dispare (migraciones de despliegue,
   secretos de producción, ningún endpoint nuevo).
2. **¿Autoriza iniciar en paralelo la verificación de negocio de Meta (trámite externo, sin gate técnico
   todavía) para no bloquear el inicio del bot más adelante por un plazo administrativo?**
3. **Confirmar que el bot de WhatsApp se construye sobre Meta Cloud API (oficial), no una biblioteca no
   oficial** — decisión de arquitectura que este memo recomienda con fundamento en CLAUDE.md §3, pero que
   formalmente corresponde al founder confirmar antes de que exista un blueprint de código.
