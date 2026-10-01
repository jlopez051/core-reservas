# Hito 19d — Viabilidad financiera: ¿Producción, Bot de WhatsApp, u otra dirección? (memo del CFO)

**Encargo:** el founder pidió a todo el taskforce un estudio del estado actual y una
recomendación de hacia dónde ir ahora. Esta pieza es la vista financiera: coste de cada
camino, su impacto en el modelo de precios/comisión ya definido, y una recomendación de
secuencia razonada. Tarea registrada por el CEO en el tracker como
`hito19-finance-viability-assessment`; la entrega es este memo, no el `task submit`.

**Disclaimer profesional estándar del departamento:** este documento es apoyo a la
decisión, no asesoría contable, fiscal ni de auditoría profesional. Ninguna cifra de
terceros (Meta, proveedores de hosting, Resend) presentada aquí es una cotización real
obtenida en esta sesión — son estimaciones de orden de magnitud, declaradas como tales en
cada tabla, y deben confirmarse contra la fuente oficial en el momento real de contratar
antes de comprometer ningún gasto. Ninguna cifra de este documento debe citarse en otro
documento del proyecto como dato de mercado verificado.

**Materialidad aplicada en este memo:** dado que el founder opera con presupuesto mínimo
y hoy no hay ingreso alguno, trato como materialmente relevante cualquier partida ≥5
USD/mes o cualquier variación ≥20% sobre un caso base — umbral bajo, deliberadamente, para
un negocio pre-ingresos.

---

## 0. Qué se hereda de trabajo previo (no se repite, se cita)

- `docs/hitos/15b_precios_monetizacion.md` (CMO): dos modelos de tarifa ya diseñados —
  **Modelo A** (suscripción fija por Tenant: Starter 25, Growth 49, Pro 89 USD/mes) y
  **Modelo B** (comisión fija de 0,50 USD por `Booking COMPLETED`). Recomienda Modelo A
  para el Piloto 0, y ya calculó el punto de equilibrio de costes fijos de producción
  (36 USD/mes caso base, 10,83–66,25 USD/mes de rango) contra ambos modelos. Cifras propias
  de ese memo, no verificadas por mí de nuevo — las cito como entrada de este análisis,
  extendiéndolas con el coste del bot que `15b` no cubría.
- `docs/hitos/14a_deployment_topology_cto.md` (CTO): Opción A (VPS único + proxy de borde)
  recomendada para el piloto, **10-50 USD/mes**, es la fuente real de la que `15b` tomó su
  rango de hosting. La cito directamente, no la re-derivo.
- `docs/hitos/14b_domain_email_runbook.md`: verificación de dominio en Resend **no tiene
  coste propio** más allá del dominio/subdominio ya comprado — Resend no cobra por
  verificar DNS. El coste real de "llegar a clientes reales por email" es el dominio
  (ya contado en `15b`) más, potencialmente, el primer nivel de pago de Resend si el
  volumen de envíos supera el tier gratuito (no cuantificado en `14b`, ver sección 1.1).
- `docs/hitos/16d_finanzas_analytics_spec.md` / `17c_finanzas_panel.md`: el panel
  "Finanzas" ya construido en el Dashboard es analítica **del negocio de cada Tenant**
  (proyección de ingresos, popularidad por servicio, recurrencia, alertas de churn) — no
  es la contabilidad de Core Reservas como empresa. Lo confirmo para que no se confunda con
  el objeto de este memo, que sí es la viabilidad financiera de Core Reservas como negocio.
- `docs/hitos/15a_analisis_competitivo.md` (CMO): el bot de WhatsApp está "aparcado" por
  decisión explícita del founder; es la pieza que convertiría la ventaja frente a
  "WhatsApp a mano" en una ventaja clara, pero no existe hoy. El producto ya tiene un
  argumento defendible sin el bot frente a papel y marketplaces de nicho.
- **Lo que NO existe en el repo, verificado con `ls docs/hitos/`:** ningún documento de
  Developers/CTO estima la infraestructura del bot de WhatsApp (cola de mensajes, estado
  de conversación). `16c_dev_technical_feasibility.md` cubre el motor de Moods/animación,
  no el bot. Esto significa que la sección 1.2 de abajo es una estimación de orden de
  magnitud propia del CFO, sin insumo técnico de Developers que la respalde — se declara
  así explícitamente, no se presenta como si Developers ya la hubiera dimensionado.

---

## 1. Costes estimados de cada camino

**Encabezado obligatorio de esta sección: todas las cifras siguientes son estimaciones de
orden de magnitud, no cotizaciones reales de ningún proveedor.** Ninguna se obtuvo
consultando una API de precios en esta sesión. Antes de comprometer gasto real, cada una
debe confirmarse contra la página de precios vigente del proveedor concreto.

### 1.1 Camino "Producción" — poner el sistema actual delante de clientes reales

| Partida | Fuente / razonamiento | Rango mensual (estimación) |
|---|---|---|
| Hosting (VPS Opción A, `14a`) | 2 vCPU/2-4GB cubre el tráfico de un piloto; incluye proxy de borde | 10 – 50 USD |
| Postgres gestionado (opcional, si no se self-hostea en el mismo VPS) | `14a` §1, Opción A | 0 (self-hosted) – 25 USD |
| Dominio | Rango típico de registro anual, `15b` §4.1 | 0,83 – 1,25 USD |
| Resend (email transaccional) | Verificación de dominio en sí: **0 USD** (Resend no cobra por DNS). Tier gratuito probablemente cubre el volumen de 1-2 tenants piloto; el primer nivel de pago de Resend, si se supera, es del orden de **20 USD/mes** [ESTIMACIÓN, no confirmada contra la página de precios vigente de Resend en esta sesión] | 0 – 20 USD |
| Monitorización/backups mínimos | Estimación propia | 0 – 15 USD |

- **Caso base** (punto medio razonado, reutilizando el cálculo ya hecho en `15b`): VPS 25 +
  dominio 1 + herramientas 10 = **36 USD/mes**.
- **Caso bajo:** 10,83 USD/mes. **Caso alto:** 66,25 – 86,25 USD/mes si además se supera el
  tier gratuito de Resend.
- **Lectura financiera:** este camino tiene el coste más bajo y más conocido de los dos.
  Toda partida menos una (el nivel de pago de Resend) ya está dimensionada por un documento
  previo verificado contra código real (`14a`). Es, con diferencia, el camino con menos
  incertidumbre de coste de los dos evaluados en este memo.

### 1.2 Camino "Bot de WhatsApp" — API oficial de Meta Cloud API + infraestructura de cola/estado

**Esta sección usa conocimiento general de cómo Meta factura la Cloud API, con el
disclaimer explícito de que las tarifas y hasta la propia estructura de precios cambian con
frecuencia (Meta ha modificado su modelo de facturación de conversaciones más de una vez en
los últimos años) y deben confirmarse en `developers.facebook.com/docs/whatsapp/pricing` en
el momento real de implementación, no asumirse de este memo.**

**Estructura de facturación (conocimiento general, a confirmar):**
- Meta cobra por **conversación** (ventana de 24h), categorizada como *marketing*,
  *utility*, *authentication* o *service*. El precio por conversación varía por país/región
  de destino y por categoría — no es un precio único global.
- Las conversaciones de tipo **service**, iniciadas por el cliente final dentro de la
  ventana de 24h (p. ej. el cliente escribe "¿tenéis hueco mañana?" y el bot responde), han
  sido tradicionalmente **gratuitas o de coste muy bajo** en el modelo de Meta.
- Las conversaciones de tipo **utility** (confirmaciones de reserva, recordatorios
  enviados por el propio negocio, que es exactamente el caso de uso de Core Reservas) y
  **marketing**, al ser iniciadas por el negocio, sí tienen coste por conversación. Un
  rango ilustrativo de orden de magnitud, **no una cotización real**, usado solo para poder
  hacer una sensibilidad numérica en la sección 2: **0,02 – 0,15 USD por conversación**
  business-initiated, con fuerte variación esperada por país (mercados como India suelen
  estar en el extremo bajo; EE.UU./Europa Occidental, más alto).
- Requisito adicional no monetario pero con fricción real: verificación de la cuenta de
  Meta Business, número de teléfono dedicado para la API (no puede ser el WhatsApp personal
  del founder), y una cuenta de facturación de Meta vinculada con tarjeta — esto no tiene
  coste fijo mensual propio más allá del consumo por conversación, pero es trabajo de
  configuración no trivial antes del primer mensaje.

**Riesgo de arquitectura no resuelto, que afecta directamente al coste:** el `CLAUDE.md`
raíz (§1) describe el stack como *"WhatsApp Web API (o similar)"* — una librería no
oficial que automatiza el cliente web de WhatsApp — no la Cloud API oficial de Meta. Son
dos caminos económicamente muy distintos:
- **Meta Cloud API oficial:** cumple los términos de servicio, tiene el coste por
  conversación de arriba, es estable a largo plazo.
- **Librería no oficial tipo WhatsApp Web:** coste directo de mensajería **0 USD**, pero
  viola los términos de servicio de WhatsApp — el propio `CLAUDE.md` raíz §3 ya exige
  "mecanismos de Rate Limiting y delays simulados" para "prevención de baneos", lo cual es
  una admisión implícita de que este camino tiene riesgo real y conocido de que Meta
  bloquee el número, sin aviso ni recurso, en cualquier momento. Financieramente esto no es
  un coste que se pueda presupuestar como una partida mensual — es un **riesgo de
  continuidad del servicio** para todos los tenants que dependan del bot el día que ocurra
  un baneo. No cuantifico este riesgo en USD/mes porque no es una partida de coste
  recurrente, sino una cola de "todo o nada" que ninguna estimación de orden de magnitud
  puede capturar honestamente sin datos reales de tasa de baneo.
- **Esta decisión (oficial vs. no oficial) no está tomada en ningún documento del repo
  verificado** — es una decisión de producto/legal pendiente, no solo de coste, y bloquea
  poder dar una cifra de coste única y confiable para este camino.

**Infraestructura adicional (cola/estado de conversación) — sin estimación de Developers,
propia del CFO:** el bot necesita persistir en qué punto del flujo está cada conversación
(para el "Fallback a Humano" tras 2 fallos, §3 de la constitución raíz) y, si en algún
momento `apps/api` corre en más de una instancia, un almacén compartido — el mismo Redis
que `14a` ya señaló como pendiente para los limitadores de tasa, ahora con una segunda
razón de negocio para existir. Estimación propia de orden de magnitud para un Redis
gestionado de nivel más pequeño (Upstash/Redis Cloud free-to-entry tier): **10 – 15
USD/mes**. Esta cifra no viene de Developers — no hay documento suyo que la respalde — se
declara como estimación del CFO, más frágil que la de hosting de la sección 1.1.

**Coste total del camino "Bot", desglosado:**

| Partida | Naturaleza | Rango mensual (estimación) |
|---|---|---|
| Infraestructura de cola/estado (Redis) | Fija | 10 – 15 USD |
| Conversaciones Meta Cloud API | **Variable**, escala con volumen de reservas del tenant | Ver sensibilidad, sección 2 — no es una cifra fija de "USD/mes" porque depende de cuántas reservas gestione cada tenant |
| Verificación de cuenta Meta Business | Única, no recurrente | 0 USD directo, coste de tiempo de configuración |

**Diferencia estructural clave frente al camino Producción:** el coste de Producción es
prácticamente todo fijo (hosting no varía mucho con el uso a la escala de un piloto). El
coste del Bot tiene un componente variable que crece con el volumen de reservas de cada
tenant — esto tiene una consecuencia directa sobre el modelo de precios que se desarrolla
en la sección 2, y es la razón por la que este camino no se puede resumir en una sola
cifra de "X USD/mes" con la misma confianza que el camino de Producción.

---

## 2. Impacto en el modelo de precios/comisión ya definido (`15b`)

### 2.1 Camino Producción — no cambia el modelo, solo confirma su punto de equilibrio

Nada en el camino de Producción introduce coste variable por tenant. El punto de
equilibrio ya calculado en `15b` §4.2 (1-3 tenants Starter, según escenario de costes)
sigue siendo válido sin ajuste. Este camino es compatible con Modelo A tal como está
diseñado hoy, sin ninguna revisión necesaria.

### 2.2 Camino Bot — rompe una premisa implícita de Modelo A, no solo añade coste fijo

Modelo A se recomendó en `15b` precisamente porque "el cobro es independiente del uso
real" — un tenant paga la misma cuota fija sin importar cuánto use el sistema. El bot
introduce el primer coste que **sí varía con el uso de un tenant concreto**, y ese coste
lo paga Core Reservas, no el tenant (bajo el diseño actual de Modelo A, donde no hay
recargo por uso). Esto puede convertir a un tenant de alto uso en un tenant de margen
negativo, algo que Modelo A no tenía que contemplar hasta ahora.

**Sensibilidad numérica** (verificada por cálculo, no mental), reutilizando los 3
escenarios de actividad que `15b` §4.3 ya estimó para Modelo B (40/100/media 100/alta 200
`Booking COMPLETED`/mes) y una **suposición propia, declarada aquí por primera vez**: 2
conversaciones business-initiated por reserva (confirmación + recordatorio) — no
verificada contra ningún flujo real del bot porque el bot no existe todavía:

| Actividad | Reservas/mes | Conversaciones/mes (×2) | Coste bot @0,02 USD/conv | Coste bot @0,15 USD/conv |
|---|---|---|---|---|
| Baja | 40 | 80 | 1,60 USD | 12,00 USD |
| Media | 100 | 200 | 4,00 USD | 30,00 USD |
| Alta | 200 | 400 | 8,00 USD | 60,00 USD |

Comparado contra la cuota Starter de Modelo A (25 USD/mes), como % de esa cuota consumido
solo por mensajería del bot (sin contar hosting):

| Actividad | @0,02 USD/conv | @0,15 USD/conv |
|---|---|---|
| Baja | 6,4% | 48,0% |
| Media | 16,0% | **120,0%** |
| Alta | 32,0% | **240,0%** |

**Lectura obligatoria:** en el extremo alto del rango de precio de Meta (que no está
confirmado, es un placeholder ilustrativo), un tenant Starter con actividad media o alta ya
**no es rentable** para Core Reservas — el coste de mensajería por sí solo supera toda la
cuota que ese tenant paga, antes de sumar un centavo de hosting. En el extremo bajo del
rango, el impacto es manejable (6-32% de la cuota). La honestidad exigida aquí es que **no
se sabe hoy en qué extremo de ese rango cae el negocio real** — es la razón de peso número
1 de la recomendación de la sección 3.

**Mismo ejercicio sobre Modelo B** (comisión fija de 0,50 USD/reserva `COMPLETED`): el
coste de mensajería por reserva, a 2 conversaciones, es 0,04 USD (extremo bajo) o 0,30 USD
(extremo alto). Eso deja un margen de 0,46 USD (92% de la comisión intacto) en el extremo
bajo, pero solo 0,20 USD (40% de la comisión) en el extremo alto — antes de contar ningún
otro coste. Modelo B es, en este sentido, más transparente sobre el riesgo (el coste
variable compite directamente contra un ingreso también variable, en la misma unidad de
"por reserva"), pero `15b` ya documentó que Modelo B tiene su propio problema de
manipulación no resuelto — este memo no cambia esa conclusión, solo añade que ahora
también tiene expuesto un riesgo de margen por mensajería.

### 2.3 Punto de equilibrio de costes fijos, revisado con la infraestructura del bot añadida

Sumando el Redis del bot (10-15 USD/mes) a los tres escenarios de costes fijos ya
calculados en `15b` §4.1 (sin tocar el coste variable de conversaciones, que no es un
coste fijo amortizable por tenant):

| Escenario de costes | Sin bot (`15b`) | Con infra de bot (Redis) | Tenants Starter necesarios (con bot) |
|---|---|---|---|
| Caso bajo | 10,83 USD | 20,83 USD | 1 |
| Caso base | 36 USD | 46 USD | 2 |
| Caso alto | 66,25 USD | 76,25 – 81,25 USD | 4 |

El punto de equilibrio de **costes fijos** apenas se mueve (sigue siendo 1-4 tenants
Starter). **El verdadero riesgo financiero del bot no está en el punto de equilibrio de
costes fijos — está en el margen por tenant**, que la tabla de la sección 2.2 muestra que
puede volverse negativo bajo Modelo A tal como está diseñado hoy, sin ningún tope de uso.
Cualquier decisión de construir el bot bajo Modelo A sin revisar antes ese modelo (p. ej.
añadiendo un tope de conversaciones/mes por escalón, igual que ya existe un tope de
`Resource`/`Operator`) traslada un riesgo de margen no acotado a Core Reservas.

---

## 3. Recomendación financiera razonada sobre la secuencia

**Recomendación: Producción primero, Bot de WhatsApp después — y solo con datos reales de
por medio.**

Razones, en orden de peso, con los supuestos explícitos que las sostienen:

1. **Diferencia de certeza de coste, no solo de magnitud.** El camino de Producción tiene
   un rango de coste conocido y ya verificado contra código real (`14a`, `14b`): 10,83 –
   66,25+ USD/mes, casi todo fijo. El camino del Bot tiene un componente variable cuyo
   precio real no está confirmado (el rango de 0,02-0,15 USD/conversación de este memo es
   un placeholder ilustrativo, no una cotización) y cuya arquitectura de cumplimiento
   (Meta Cloud API oficial vs. librería no oficial) ni siquiera está decidida en el repo.
   Con recursos limitados, comprometer gasto en el camino de mayor incertidumbre primero es
   el orden de mayor riesgo financiero, no de menor.
2. **El camino de Producción es un prerrequisito del Bot, no una alternativa a él.** Sin
   dominio verificado, sin Resend fuera del sandbox y sin un despliegue real, no hay ningún
   cliente real al que enviarle un mensaje de WhatsApp de todas formas — el propio encargo
   de este hito (dominio/Resend para "llegar a clientes reales") es condición necesaria
   para que el bot tenga a quién servir. Secuenciar Producción primero no retrasa el bot
   más allá de lo que ya está retrasado por esa dependencia real.
3. **El bot amenaza el modelo de precios ya elegido, no solo añade una línea de coste.**
   La sección 2.2 muestra que, en el extremo alto del rango de precio de Meta, un tenant de
   uso medio-alto bajo Modelo A puede volverse no rentable para Core Reservas. Lanzar el
   bot sin conocer antes el precio real de Meta para los mercados objetivo, y sin haber
   ajustado Modelo A con un tope de conversaciones por escalón, es aceptar un riesgo de
   margen no acotado — exactamente lo que un founder con recursos limitados no se puede
   permitir.
4. **El camino de Producción genera la señal más barata para validar el negocio.** Esto
   repite, deliberadamente, la misma lógica que `15b` §5 ya usó para elegir Modelo A sobre
   Modelo B: la pregunta que más rápido y más barato se responde es binaria — *¿un negocio
   real acepta pagar 25 USD/mes por esto, sí o no?* — y esa pregunta se responde con
   Producción sola, sin necesitar el bot. Analytics competitivo (`15a`) ya documenta que el
   producto tiene argumento defendible frente a papel y marketplaces de nicho sin el bot;
   el bot es la pieza que faltaría para competir con "WhatsApp a mano", pero esa no es la
   comparación que decide si el primer tenant paga o no.
5. **El bot, cuando se aborde, debería secuenciarse él mismo en dos pasos, no uno:**
   primero confirmar la tarifa real de Meta Cloud API para los mercados objetivo del piloto
   (llamada de 10 minutos a la documentación oficial, coste cero, elimina la mayor
   incertidumbre de este memo) y decidir oficial-vs-no-oficial con Legal/Developers; después,
   con datos reales de volumen de al menos un tenant de pago ya operando bajo Producción,
   calcular el coste real por tenant y ajustar Modelo A (tope de conversaciones por
   escalón) antes de comprometer el gasto de desarrollo del bot en sí — que este memo no
   ha cuantificado porque es tiempo de Developers, no una partida de infraestructura.

**Supuestos explícitos de esta recomendación (para que quien decida sepa qué se está
dando por hecho):**
- El founder sigue operando con presupuesto limitado y cero ingreso confirmado hoy — el
  mandato de "menor riesgo financiero para empezar" pesa más que "velocidad de llegar al
  bot".
- El rango de precio de Meta Cloud API (0,02-0,15 USD/conversación) es un placeholder de
  sensibilidad, no una cotización — la recomendación no depende de qué extremo del rango
  resulte cierto, precisamente porque ambos extremos apuntan a la misma secuencia
  (confirmar antes de comprometer).
- No se ha evaluado en este memo el coste de desarrollo (tiempo/Developers) de construir el
  bot en sí — solo la infraestructura y el coste operativo de mensajería. Ese coste de
  desarrollo es otra pieza que debería pesar en la decisión final del founder y no es
  competencia de Finance dimensionarlo.

---

**Entregable:** `docs/hitos/19d_finance_viability.md`. Documento de solo lectura y
análisis — no modifica código, no dispara ningún gate, no autoriza ningún gasto. Ninguna
cifra de este documento debe citarse en otro documento del proyecto como dato de mercado
verificado sin repetir el disclaimer de la cabecera.
