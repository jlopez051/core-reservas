# 19e — Legal Compliance Assessment (Hito 19, taskforce completo)

**Departamento:** Legal (Claude, Inc.) — General Counsel, vía `compliance-check`.
**Tarea del tracker:** `hito19-legal-compliance-assessment` (registrada y arrancada por el CEO; este documento es
la entrega — el CEO hace `task submit`/`review`).
**Fecha:** 2026-09-30. **Encargo:** el founder pidió al taskforce completo un estudio del estado actual y una
recomendación de dirección (piloto real en producción vs. construir el bot de WhatsApp vs. otra vía). Esta pieza
cubre la lectura legal/compliance de esa decisión.

**Fuentes leídas:** `/CLAUDE.md` raíz (§4 Gobernanza/Seguridad/PII), `docs/hitos/13a_appsec_review_consolidada.md`
(estado de seguridad del único endpoint público, GO con riesgos residuales aceptados), `docs/hitos/12c_m3_emails_operator.md`
(identidad del remitente en emails al cliente final), `prisma/schema.prisma` (modelos `Tenant`, `User`, `Resource`,
`Service`, `Booking`), y un `grep` de "whatsapp" en `apps/` que confirma que el único artefacto de WhatsApp hoy en
código es el campo `Tenant.whatsappNumber` (texto libre capturado del `Operator`) — **no existe bot de WhatsApp, ni
código de mensajería saliente, ni integración con la API de Meta en ningún punto del repositorio.**

---

## COMPLIANCE PRE-FLIGHT — Core Reservas, piloto real en producción — 2026-09-30

**Scope:** SaaS multi-inquilino de gestión de reservas. Qué: portal público de reservas (ya en código, GO de
seguridad) + dashboard de administración (`Operator`) + emails transaccionales de marca blanca. A quién: negocios
reales (`Tenant`, el cliente pagador de la plataforma) y sus clientes finales (`User`, quien reserva, sin cuenta ni
login, sin haber aceptado nada de la plataforma directamente). Dónde: sin jurisdicción fijada explícitamente en el
código ni en la documentación revisada — el copy está en español y el dominio de prueba usa `resend.dev`; se asume
mercado hispanohablante (España/LatAm) a falta de que el founder confirme. Cuándo: el founder pregunta si procede
YA a un piloto real con negocios y clientes de verdad.

### DATA & ACTIVITY MAP

- **Personal data:**
  - Del `Tenant` (negocio cliente de la plataforma): nombre del negocio, logo, colores, `whatsappNumber`, sin
    campo de email de contacto propio (confirmado en `12c_m3_emails_operator.md`: "`Tenant` NO tiene campo de
    email de contacto"). Dato de negocio, no dato sensible de persona física salvo que el `Tenant` sea autónomo.
  - Del `User` (cliente final, la persona que reserva): **nombre completo, número de teléfono, email opcional**
    (`prisma/schema.prisma:46-59`), más `Booking.contactName` (nombre capturado por reserva, puede diferir del
    nombre del `User`). Estos son datos personales de un tercero que **nunca interactúa directamente con la
    plataforma como responsable** — es el `Tenant` quien los introduce (vía dashboard) o el propio cliente final
    quien los teclea en el portal público sin ver ningún aviso de privacidad (confirmado: el `POST` público de
    reservas no tiene ningún paso de consentimiento ni enlace a política de privacidad en el flujo revisado por
    appsec). **Ningún dato de categoría especial** (salud, biometría, menores) aparece en el esquema.
  - PII en tránsito: `Booking.contactName` y `User.email` viajan en el HTML de los emails transaccionales
    (`12c_m3_emails_operator.md`); `User.phoneNumber` y `User.email` se muestran en claro en el dashboard del
    `Operator` (`booking-contact.tsx`, enlaces `tel:`/`mailto:`).
- **Flow:** Collection — el cliente final teclea su nombre/teléfono/email en el portal público (sin autenticación,
  sin gate de consentimiento) o el `Operator` los introduce manualmente. Storage — Postgres, sin cifrado a nivel de
  campo documentado para `phoneNumber`/`email` (se asume cifrado en reposo a nivel de infraestructura, no
  verificado en esta pasada). Sharing — hoy sale a: (a) el proveedor de email transaccional (Resend, ya en uso,
  `RESEND_API_KEY`), (b) el propio `Tenant` vía dashboard. **Sharing futuro con Meta/WhatsApp Business API** es
  la pieza que el founder está evaluando y que multiplicaría el número de terceros que procesan esta PII. Retention
  — sin política de retención ni borrado documentada en el código ni en los hitos revisados: no hay TTL, no hay
  flujo de "derecho al olvido", no hay purga automática de `Booking`/`User` antiguos.
- **Regulated activity:** ninguna de pagos (no hay integración de cobro en el esquema), ninguna de menores
  (sin verificación de edad, pero el dominio de negocio — reservas de servicios profesionales — no apunta a
  audiencia infantil), ninguna de decisiones automatizadas con efecto legal. **Sí hay una actividad regulada
  relevante: mensajería comercial a un tercero identificado por teléfono** (el email transaccional de hoy, y el
  WhatsApp que se evalúa) — cae bajo reglas de marketing/comunicaciones electrónicas y, para WhatsApp
  específicamente, bajo los términos de plataforma de Meta.

### APPLICABLE REGIMES

| Regime | Applies? | Requirements triggered |
|---|---|---|
| Privacidad / protección de datos (estilo RGPD, aplicable por defecto al copy en español y el perfil de negocio hispanohablante hasta que el founder confirme jurisdicción) | **YES** | Base legal para tratar PII del cliente final (hoy inexistente como documento — ver gap 1); aviso de privacidad accesible en el punto de recogida (portal público y punto de captura del `Operator`); acuerdo de encargado de tratamiento (DPA) con Resend y, si se contrata, con Meta/el proveedor de WhatsApp Business API; registro de actividades de tratamiento; definición de retención/borrado. |
| Protección al consumidor | **UNCLEAR** | El `Tenant` es un negocio real contratando un SaaS (B2B, cubierto por ToS de plataforma) pero el `User` es un consumidor final frente al `Tenant` (B2C) para el servicio que reserva — la relación contractual de la reserva en sí (cancelaciones, no-shows, precios) es entre `Tenant` y `User`, no de la plataforma; sin embargo la plataforma sí controla el flujo (confirmaciones, recordatorios, cancelación) y puede quedar expuesta si ese flujo induce a error. Resolver con el founder: ¿la plataforma se declara mero proveedor de herramienta (processor) o interviene como parte de la experiencia de reserva (más expuesta)? |
| Reglas de marketing / comunicaciones electrónicas | **YES** | Los emails transaccionales de confirmación/cancelación (`12c`) hoy viajan sin base de consentimiento documentada más allá de "el cliente reservó" (aceptable como comunicación transaccional strictu sensu, discutible si se añaden recordatorios o mensajes promocionales); el futuro bot de WhatsApp añade una capa de consentimiento distinta y más estricta (ver sección WhatsApp abajo) que las reglas de email no cubren. |
| Sector-specific | **N/A** | Ningún dato de salud, financiero, ni de menores en el esquema actual. |
| Compromisos contractuales existentes | **UNCLEAR** | No se ha revisado ningún ToS, DPA ni MSA firmado hasta la fecha porque **no existe ninguno todavía** — no hay documento de plataforma que constriña ni que proteja a la plataforma frente al `Tenant` o al `User`. Esto es en sí mismo el hallazgo central de este pre-flight. |
| Términos de plataforma de terceros (Meta/WhatsApp Business Platform) | **YES, condicional** — aplica en cuanto se decida construir el bot; no aplica hoy porque el bot no existe en código | Ver sección dedicada abajo. |

### REQUIRED APPROVALS & NOTICES

- Términos de Servicio para el `Tenant` (contrato SaaS plataforma-negocio) — **needed**, no existe ningún borrador
  en el repositorio ni en los hitos revisados.
- Términos de uso / aviso para el `User` (cliente final que reserva) — **needed**, el flujo de reserva pública no
  presenta ningún texto legal ni enlace antes de enviar el `POST` (confirmado por lectura de
  `13a_appsec_review_consolidada.md`, que documenta el `schema` exacto del `POST` sin ningún campo de
  consentimiento: `name, phoneNumber, resourceId, serviceId, startTime, email, website`).
- Política de privacidad (aviso RGPD-style, cubriendo tanto al `Tenant` como al `User`) — **needed**. El
  enmascarado de PII en logs (`CLAUDE.md` §4, ya implementado y verificado por appsec: "ninguna interpola
  `phoneNumber` en claro, `email`, ni ningún secreto") es un control técnico interno correcto pero **no sustituye**
  un aviso de privacidad orientado al usuario final — resuelve "qué no debe salir en un log", no "qué le decimos al
  cliente final sobre el tratamiento de sus datos, con qué base legal, por cuánto tiempo, y con qué derechos".
- Acuerdo de encargado de tratamiento (DPA) con Resend — **unclear**, no verificado en esta pasada si Resend ofrece
  DPA estándar aceptado (es una práctica de mercado habitual en proveedores de email transaccional, pero no
  confirmado documentalmente para este proyecto).
- Aprobación explícita del founder para cualquier endpoint público nuevo (gate 4, punto 4 de `/CLAUDE.md` raíz) —
  **ya vigente como proceso**, recordada aquí porque cualquier endpoint de webhook de WhatsApp entrante (necesario
  para recibir respuestas del cliente final) sería, por definición, un endpoint público nuevo y dispara este gate.

### GAP LIST

| # | Gap | Remediation | Owner | Due |
|---|-----|-------------|-------|-----|
| 1 | Sin base legal documentada para tratar PII del `User` (nombre, teléfono, email) que introduce el `Tenant` o el propio cliente final | Redactar aviso de privacidad + fijar base legal (interés legítimo del `Tenant` para gestionar su propia reserva es defendible, pero debe documentarse y comunicarse, no asumirse) | Legal (founder + counsel externo para el texto vinculante) | Antes de aceptar el primer `Tenant` real |
| 2 | Sin ToS de plataforma para el `Tenant` (SaaS) | Redactar ToS SaaS estándar (uso aceptable, límites de responsabilidad, terminación, SLA si aplica) | Legal + founder | Antes de firmar el primer contrato de piloto |
| 3 | Sin aviso/términos para el `User` en el punto de reserva pública | Añadir enlace a política de privacidad + checkbox o texto de aviso en el paso final del portal (`step2-schedule` u homólogo) antes de enviar el `POST` | Legal (texto) + Developers (implementación, no requiere endpoint nuevo) | Antes del piloto real |
| 4 | Sin política de retención/borrado de `Booking`/`User` | Definir TTL razonable y mecanismo de borrado a petición (aunque sea manual/soporte en fase piloto) | Legal + CTO | Antes del piloto real, puede ser manual en v1 |
| 5 | DPA con Resend no confirmado | Verificar/firmar DPA estándar de Resend | Legal | Antes del piloto real (bajo esfuerzo, proveedor establecido) |
| 6 | (Condicional, solo si se construye WhatsApp) Sin flujo de consentimiento explícito ni gestión de la ventana de servicio de 24h de Meta | Ver sección WhatsApp — diseño de flujo + plantillas pre-aprobadas antes de escribir el primer commit del bot | Legal + CTO + Developers | Antes de iniciar el desarrollo del bot, no después |

---

## Implicaciones de cumplimiento específicas del bot de WhatsApp (evaluación de diseño, no de código — el bot no existe)

Esta sección es una lectura de exposición sobre una decisión que el founder aún no ha tomado, en línea con la nota
de `13a_appsec_review_consolidada.md` (hallazgo M6-1: cuando una pieza no tiene código, el pre-flight legal es una
condición de diseño previa a la implementación, no un veredicto sobre código escrito).

1. **Términos de la WhatsApp Business Platform (Meta).** Usar WhatsApp para mensajería comercial automatizada
   exige registrar un número de negocio bajo la API oficial (directamente o vía Business Solution Provider) y
   aceptar las Meta Business Terms y la WhatsApp Business Messaging Policy. Enviar mensajes de negocio a números
   de consumidores finales sin pasar por esa API (p.ej. automatizando WhatsApp Web con una sesión de usuario
   normal) viola los términos de servicio del producto y expone la cuenta del `Tenant` (o de la plataforma, según
   quién la titularice) a baneo permanente del número — que es precisamente el riesgo que `CLAUDE.md` §3 ya
   reconoce en su punto de "Prevención de Baneos (Anti-Spam)". La constitución técnica del proyecto ya asume la
   vía no oficial como plan por defecto sin nombrarla como tal; el riesgo legal y el riesgo técnico apuntan al
   mismo sitio: usar la API oficial de Meta.

2. **Consentimiento explícito del cliente final para recibir mensajes.** La política de WhatsApp Business exige
   opt-in verificable antes de enviar el primer mensaje de negocio a un número — no basta con que el cliente final
   haya escrito su teléfono en un formulario de reserva de un tercero (el `Tenant`). Hoy, el `User.phoneNumber` se
   captura para gestionar la reserva (finalidad limitada: confirmar/recordar/cancelar SU reserva), no para abrir
   un canal de mensajería general — usarlo para WhatsApp sin un opt-in propio y específico es, a la vez, un
   incumplimiento de política de plataforma de Meta (baneo del número) y una extralimitación de finalidad bajo el
   régimen de privacidad ya señalado en el gap 1 (el dato se recogió para una cosa y se usaría para otra sin
   nueva base legal ni aviso).

3. **Ventana de servicio de 24 horas.** Meta solo permite mensajes de formato libre dentro de las 24h siguientes
   al último mensaje del cliente final; fuera de esa ventana, únicamente plantillas pre-aprobadas por Meta (con
   revisión de contenido y, para plantillas de utilidad/marketing, categorización que afecta a coste y a
   velocidad de aprobación). Esto condiciona directamente el flujo conversacional que `CLAUDE.md` §3 exige
   (fallback a humano tras 2 fallos de comprensión, rechazo educado de multimedia, rate limiting): **cualquier
   recordatorio de reserva, confirmación tardía o reactivación de un chat "frío" que caiga fuera de la ventana de
   24h no puede ser un mensaje libre generado por el bot — tiene que ser una plantilla pre-aprobada**, lo que
   implica: (a) un catálogo de plantillas fijas por tenant o compartidas, sometidas a aprobación de Meta con
   antelación (proceso de días, no de minutos — no se puede improvisar en el piloto), y (b) que el diseño del bot
   debe distinguir explícitamente "dentro de ventana" (conversación libre) de "fuera de ventana" (solo plantilla)
   antes de escribir el primer commit, exactamente como el hallazgo M6-1 de appsec pide para la disponibilidad de
   fechas: esto es una decisión de arquitectura previa, no un detalle de implementación.

4. **Intersección con el gate de gobernanza ya existente.** Un webhook entrante de WhatsApp (para recibir
   respuestas del cliente y activar la ventana de 24h) es, por definición, un endpoint público nuevo — dispara el
   punto 4 de la sección 4 de `/CLAUDE.md` raíz y requiere "Aprobado" explícito del founder antes de implementarse,
   igual que ya se documentó para el endpoint de disponibilidad de M6 en la revisión de appsec. Esta pieza legal
   confirma que, además del gate técnico, hay un gate de cumplimiento paralelo (consentimiento + plantillas) que
   debe resolverse en el mismo momento de diseño, no en secuencia.

---

## Recomendación legal razonada

**No es una decisión de negocio — es una lectura de qué deja al founder con menos riesgo legal sin resolver
mientras arranca.**

El piloto en producción con el flujo actual (portal web + dashboard + emails transaccionales, SIN WhatsApp) es el
camino de **menor exposición legal inmediata y más fácil de cerrar**: el gap central es la ausencia de ToS/aviso
de privacidad — un problema de documentación y de un pequeño cambio de UI (enlace + texto antes del `POST`), no de
arquitectura ni de terceros regulados. Puede resolverse en días, no depende de la aprobación de Meta, y no
introduce un nuevo proveedor de plataforma con su propio régimen de cumplimiento.

Construir el bot de WhatsApp ahora, en cambio, apila DOS regímenes de exposición nuevos y no triviales sobre una
base legal (ToS/privacidad) que **todavía no existe**: (a) el consentimiento específico y verificable del cliente
final para mensajería, que hoy no tiene ni el mecanismo de captura ni el texto legal que lo sustente, y (b) la
dependencia operativa de un proceso de aprobación de terceros (plantillas de Meta) que no está bajo control del
equipo y que puede bloquear el flujo conversacional en producción si no se diseña primero. Empezar por WhatsApp
significa construir mensajería regulada por un tercero sobre una plataforma que todavía no le ha dicho a nadie, por
escrito, qué hace con sus datos.

**Recomendación: producción SÍ, con el flujo actual (sin WhatsApp), condicionada a cerrar los gaps 1-5 (ToS,
aviso de privacidad, consentimiento en el portal, retención, DPA de Resend) antes de aceptar el primer `Tenant`
real — son gaps de bajo esfuerzo y ya identificados. El bot de WhatsApp debe tratarse como una fase 2 separada,
con su propia condición de diseño previa (opt-in específico + estrategia de plantillas para la ventana de 24h)
fijada por Legal/CTO/Developers ANTES del primer commit, siguiendo el mismo patrón que appsec ya exige para
M6-1.** Esto dejará al founder operando con el menor riesgo legal sin resolver posible mientras genera ingresos
reales, en vez de bloquear el piloto entero a la espera de resolver primero el régimen más complejo (WhatsApp).

## ESCALATE TO HUMAN COUNSEL WHEN

- Antes de publicar cualquier ToS o política de privacidad con fuerza vinculante real frente a un `Tenant` o
  `User` de pago — este memo es issue-spotting, no redacción de contrato vinculante.
- Antes de firmar cualquier acuerdo con Meta/un Business Solution Provider para la API de WhatsApp Business.
- Si el founder confirma operación en una jurisdicción con régimen de protección de datos distinto al asumido
  aquí (p. ej. EE. UU. con leyes estatales tipo CCPA, o cualquier mercado con reglas de notificación de brechas
  propias) — el análisis de base legal y retención cambia con la jurisdicción.
- Si en algún momento el esquema incorpora datos de categoría especial (salud, menores, biometría) — hoy no
  ocurre, pero el modelo `Booking`/`Service` es genérico y un `Tenant` de nicho sanitario podría introducirlos sin
  que el sistema lo detecte (recordar la prohibición de terminología de nicho de `CLAUDE.md` §2 no impide que el
  DATO en sí sea sensible aunque el campo se llame `Service`).

## NEXT ACTIONS

1. Founder — encargar redacción vinculante de ToS (Tenant + User) y política de privacidad a counsel externo — antes de aceptar el primer `Tenant` real.
2. Developers — añadir enlace a política de privacidad + texto/checkbox de aviso en el último paso del portal público de reserva, sin tocar el `POST` existente ni crear endpoint nuevo — antes del piloto real.
3. CTO/Legal — verificar y, si falta, firmar DPA estándar con Resend — antes del piloto real.
4. Founder/CTO/Developers — si se decide avanzar con el bot de WhatsApp, fijar como decisión de diseño previa: mecanismo de opt-in específico del cliente final + estrategia de plantillas pre-aprobadas para fuera de la ventana de 24h — antes del primer commit del bot, no después.

---

*Issue-spotting support, not legal advice — engage counsel for binding decisions.*
