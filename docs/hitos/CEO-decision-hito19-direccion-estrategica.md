# Memo del CEO: dirección estratégica tras el rediseño visual (2026-09-30)

Basado en el taskforce completo de Hito 19: 6 departamentos (Developers, Designers, Marketing,
Finance, Legal, Small Business) más consulta directa al CTO, los 7 con investigación real contra el
código, la base de datos y la documentación del proyecto — no opiniones sin verificar. Detalle
completo en `docs/hitos/19a` a `19f` y `cto-memo-hito19-direccion-estrategica.md`.
Recomendación del CEO, no decisión: el founder decide.

## 1. El resultado más importante: convergencia unánime, por razones independientes

Los 7 informes recomiendan el mismo orden — **producción/piloto real primero, bot de WhatsApp
después** — pero cada uno llega ahí por un camino distinto, lo que hace la conclusión más sólida que
si fuera una sola opinión repetida:

- **CTO**: razón técnica dura, no solo preferencia. La API oficial de Meta exige un webhook público
  con TLS real — no puede construirse sin que la producción ya exista.
- **Developers**: cero arquitectura del bot hoy (sin modelo `Conversation`/`Message` en el esquema);
  la topología de producción (Hito 14a) ya está diseñada y probada en local, solo falta ejecutarla.
- **Legal**: construir el bot ahora apilaría dos regímenes de cumplimiento nuevos (consentimiento de
  mensajería, aprobación de plantillas de Meta) sobre una base legal — ToS, privacidad — que ni
  siquiera existe todavía para el producto actual.
- **Finance**: el coste de producción es conocido y casi fijo (11-66 USD/mes); el coste del bot es
  incierto y, en el extremo alto de las estimaciones, puede volver no rentable a un tenant Starter
  bajo el modelo de precios actual sin un tope de uso.
- **Small Business**: el bot obliga por diseño (`CLAUDE.md` sección 3) a que el founder sea guardia
  de soporte en tiempo real tras cada 2 fallos del bot — insostenible para un operador único sin
  equipo, mientras el portal-only tiene un techo de soporte conocido.
- **Marketing**: el portal ya es competitivo visualmente, pero el producto no puede captar un solo
  cliente real hoy por 3 bloqueadores de configuración (no de diseño): nunca desplegado, email en
  sandbox, sin página de privacidad.
- **Designers**: el mandato "Stripe/Linear/Awwwards" se cumplió en el portal ancho, pero el Dashboard
  del operador (el sitio real donde trabajaría el primer tenant piloto) sigue con huecos reales.

## 2. Hallazgo que cambia la lectura de los últimos 3 hitos

Marketing y Small Business, de forma independiente, señalan lo mismo: el **Piloto 0** (guion
comercial completo, `docs/hitos/15c_piloto0_validacion.md`, cerrado el 2026-09-28) **nunca se
ejecutó**. En su lugar, el equipo invirtió los Hitos 16, 17 y 18 en pulir visualmente el producto —
repitiendo exactamente el patrón de "gastar antes de validar" que el propio founder pidió evitar el
21 de septiembre (`CEO-decision-proximo-hito.md`, "pausa de gasto hasta validar").

Esto no invalida el trabajo de rediseño (Designers confirma que el portal ancho genuinamente compite
ahora, y era una condición real que el founder puso para retomar WhatsApp), pero sí significa que
**la condición que el founder fijó — "producto pulido" — ya está cumplida**, y el siguiente paso
lógico no es pulir más, es validar con un negocio real.

## 3. Bloqueadores concretos encontrados (verificados en código, no supuestos)

Ninguno de estos requiere trabajo de ingeniería nuevo — son configuración, texto y una decisión de
gasto:

| # | Bloqueador | Owner | Esfuerzo | Fuente |
|---|---|---|---|---|
| B1 | Nunca desplegado a una URL pública real | Founder + CTO/Developers | Una tarde técnica + hasta 48h de DNS | `15d`, `19a`, `19f` |
| B2 | `RESEND_FROM_EMAIL` nunca configurado (email sigue en sandbox) | Founder | Runbook ya escrito (`14b`) | `19c` |
| B3 | Aviso de privacidad del Paso 3 con texto antiguo pese a que Legal ya entregó el reemplazo (`14c`, hace 2 días); cero página de política de privacidad en todo el repo | Developers (aplicar) + CMO (firmar) | Horas | `19c`, `19e` |
| B4 | 5 gaps legales de bajo esfuerzo antes de aceptar el primer tenant real (ToS, privacidad, consentimiento en portal, retención, DPA de Resend) | Founder (counsel externo para lo vinculante) | Días | `19e` |
| B5 | Bug real: `settings/page.tsx` desinforma al operador diciendo que la foto de portada "aún no se usa en el portal público", aunque `hito18-expose-cover-image` ya lo cerró | Developers | Trivial | `19b` |
| B6 | Firefox real del Portal Split-Screen sin verificar (causa raíz diagnosticada, un solo comando `codesign` pendiente de una persona) | Founder | Un comando | `18d` |

Ninguno de estos dispara los gates de aprobación de `CLAUDE.md` sección 4 por sí solo (no son
migraciones, ni dependencias nuevas, ni endpoints públicos nuevos, ni auth) — **excepto el gasto real
de desplegar** (dominio + VPS, ~11-66 USD/mes), que si necesita tu confirmación explícita antes de
ejecutarse, no por ser un gate de la constitución sino porque es dinero real saliendo de tu bolsillo.

## 4. Decisión recomendada

**Aprobar "Hito 20: Piloto Real"**, en este orden:

1. **Cerrar B1-B6** (días, no semanas — la mayoría no requiere ingeniería nueva, solo ejecutar lo ya
   diseñado en hitos anteriores).
2. **Ejecutar el Piloto 0 ya guionizado** (`docs/hitos/15c_piloto0_validacion.md`) con un negocio real
   — es la primera auditoría de diseño/producto con contenido que el propio equipo no controla, y la
   única forma de confirmar o desmentir las evaluaciones de este memo con datos reales en vez de
   estimaciones.
3. **Solo entonces, decidir sobre el bot de WhatsApp** con datos reales del piloto: ¿el segmento
   objetivo lo exige como condición de compra, o es un "nice to have" que el negocio ya resuelve hoy
   escribiendo WhatsApp a mano? Si la respuesta es sí, el CTO ya tiene lista la arquitectura de
   arranque (API oficial de Meta, nunca una librería no oficial — viola su ToS y el propio `CLAUDE.md`
   sección 3 de prevención de baneos) para un memo previo al primer commit.

## 5. Por qué esta y no otra

- **WhatsApp primero**: descartado por los 7 departamentos, con razones independientes que se
  refuerzan entre sí (técnica, legal, financiera, operativa). No es una preferencia de diseño, es
  que construirlo ahora repetiría exactamente el patrón de "ingeniería sin validar" que ya costó 3
  hitos de más.
- **Seguir puliendo el producto sin desplegar**: descartado — Designers, Marketing y Small Business
  coinciden en que ya hay suficiente para un piloto real; el riesgo ahora es el opuesto, seguir
  invirtiendo en pulido sin datos de un cliente real.
- **Desplegar sin cerrar los gaps legales**: descartado por Legal — son días de esfuerzo, no semanas,
  y exponer el endpoint público de reservas a clientes reales sin aviso de privacidad es el tipo de
  riesgo más barato de evitar de todo este memo.

## 6. Riesgos de esta recomendación (declarados por los propios departamentos)

- Si el Piloto 0 revela que el dueño-operador objetivo sí exige el bot como condición de compra, este
  orden retrasa ese aprendizaje (Marketing lo declara explícitamente).
- Ninguna cifra de coste del bot de WhatsApp en el memo de Finance es una cotización real — el precio
  real de Meta Cloud API no se verificó en esta sesión.
- Esta recomendación sigue siendo de un CEO de un solo asistente sintetizando 7 informes también de
  un solo asistente cada uno — no hay validación externa independiente de ninguno.
