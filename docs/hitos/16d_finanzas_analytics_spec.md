# Hito 16d — Spec de analítica "Finanzas" para el Tenant (memo del CFO)

**Alcance:** documento de solo lectura y análisis. No modifica código, no dispara ningún
gate, no autoriza ninguna migración ni dependencia. Responde al encargo conjunto del
founder a Finance/Growth/Sales; por decisión del CEO, este único documento —liderado por
Finance— cubre las 4 categorías de KPI pedidas para no fragmentar una funcionalidad
cohesiva. Define **qué se muestra y con qué fórmula se calcula**, no cómo se ve la
pantalla — el layout ("Bento Box") es trabajo paralelo de Diseño; este documento coordina
en espíritu (qué datos, qué agrupaciones, qué prioridad), no en píxeles.

**Objeto de la vista:** "Finanzas" es una vista nueva en el Dashboard del **Operator**
(dueño/staff de un `Tenant`), accesible desde la barra de navegación — analítica **del
negocio del propio cliente** dentro de la plataforma. NO es la contabilidad de Core
Reservas como empresa (eso es el propio departamento de Finance de Claude Inc., un
dominio distinto).

**Verificación propia contra el código real, HEAD `450b7ea`** (el CEO advirtió
explícitamente que las tres rondas anteriores dieron por buenos datos de producto sin
verificar — no repito ese error):

- `prisma/schema.prisma` leído completo. Confirmado tal cual:
  - `Service.price` es `Decimal` **obligatorio** (no nullable) — sí existe, como ya
    documentó `docs/hitos/15b_precios_monetizacion.md` §0. Referencio ese hallazgo, no lo
    presento como propio.
  - **`Service` no tiene campo de moneda.** Tampoco existe en `Tenant` ningún campo
    `currency`/`currencyCode` — revisé el modelo `Tenant` completo (líneas 10-33): solo
    `logoUrl`, `primaryColor`, `secondaryColor`, `timezone`, `businessHours`, `configJson`,
    `whatsappNumber`. `configJson` es `Json?` sin convención documentada (confirmado
    también en `apps/api/CLAUDE.md`, sección de emails: "`configJson` no tiene convención
    ni se expone"). Es la misma limitación real que `15b` §0 ya identificó — la reafirmo
    aquí porque es la premisa de la métrica 1, no como descubrimiento nuevo.
  - `Booking.status` es el enum `PENDING | CONFIRMED | CANCELLED | COMPLETED`
    (líneas 96, 105-110). Campos de fecha: `startTime`/`endTime` (la cita en sí) y
    `createdAt`/`updatedAt` (líneas 94-99). **No existe un campo `completedAt` ni
    ningún historial de transiciones de estado** — solo `updatedAt`, que se pisa en
    CUALQUIER cambio al `Booking` (no solo el cambio de estado a `COMPLETED`). Esto es
    relevante para la métrica 4.
  - `User` (líneas 35-48): `tenantId`, `name`, `phoneNumber`, `email?`, `createdAt`,
    relación `bookings Booking[]`. Único índice `(tenantId, phoneNumber)`. Sin campo de
    "último contacto" ni de segmentación — se deriva todo de su lista de `Booking`.
  - `Resource` (líneas 50-61): nombre, `isActive`, sin coste ni tarifa propia.
- `apps/api/src/services/booking.service.ts` leído completo: confirma el ciclo de vida
  real. `createBooking` siempre crea en `PENDING` (línea 90: `status:
  BookingStatus.PENDING`). `updateBookingStatus` aplica una máquina de estados estricta
  con compare-and-swap sobre `expectedStatus` (detalle en `apps/api/CLAUDE.md`).
  Confirma dos hechos que importan para todo este spec:
  1. **Quién mueve el estado a `COMPLETED` es el propio Operator del `Tenant`**, vía
     `PATCH /api/bookings/:id`, sin ninguna verificación externa (no hay integración
     de pago, no hay confirmación del cliente final). El mismo actor cuyo negocio se
     mide es quien genera el dato de "reserva completada".
  2. No hay ningún registro de auditoría de transiciones — solo el estado actual y
     `updatedAt`. No se puede reconstruir hoy "cuándo" pasó a `COMPLETED`, solo que lo
     está ahora.
- `docs/hitos/15b_precios_monetizacion.md` leído completo: ya documentó (i) que
  `Service.price` no tiene moneda, (ii) que el propio negocio introduce ese precio sin
  verificación, y (iii) el riesgo de manipulación de cualquier métrica que dependa de que
  el Tenant marque honestamente sus `Booking` como `COMPLETED`. Este spec hereda
  literalmente ese riesgo para las métricas 1 y 2, y lo extiendo a la métrica 4 (alertas
  de churn), que también depende de `status`.

**Materialidad/umbral de este documento:** al ser un spec de producto (no una pieza
contable con cifras en dólares), "materialidad" aquí significa: toda fórmula debe ser
reproducible por cualquiera con acceso a la base de datos del Tenant, usando solo campos
que existen hoy en el schema — cero campos inventados, cero cifra que dependa de un
sistema externo no construido.

---

## 1. Proyección de ingresos esperados (basada en `Booking` `CONFIRMED`)

**Definición:** suma de `Service.price` de todas las `Booking` en estado `CONFIRMED`
cuyo `startTime` cae dentro del periodo de proyección elegido por el Operator (por
defecto: "próximos 7 días" y "próximos 30 días", ambas vistas — no una sola).

```
ProyeccionIngresos(tenantId, desde, hasta) =
  SUM( Service.price )
  FOR EACH Booking WHERE
    Booking.tenantId = tenantId
    AND Booking.status = 'CONFIRMED'
    AND Booking.startTime >= desde
    AND Booking.startTime < hasta
  JOIN Service ON Booking.serviceId = Service.id
```

- **Por qué `CONFIRMED` y no `PENDING`:** `PENDING` es una solicitud sin decisión del
  negocio todavía (puede rechazarse); `CONFIRMED` es el compromiso real más cercano a
  "ingreso esperado". `COMPLETED` ya ocurrió — va en la métrica de ingreso realizado
  (ver nota abajo), no en la proyección hacia adelante.
- **Por qué `startTime` y no `createdAt`:** la proyección es "cuánto va a facturar este
  negocio en los próximos N días de agenda", no "cuántas reservas se crearon". Dos
  reservas creadas hoy con `startTime` en 3 días y en 25 días pertenecen a periodos de
  proyección distintos.
- **Ingreso realizado (complementaria, mismo cálculo con `status = 'COMPLETED'` y
  ventana hacia atrás, p.ej. "últimos 30 días")**: útil para comparar proyección vs.
  realizado del periodo anterior, pero no sustituye a la proyección — se documenta aquí
  porque el Operator normalmente querrá ambas cifras una al lado de la otra. Fórmula
  idéntica, cambia solo el filtro de `status` y el sentido de la ventana temporal.

**Tratamiento honesto de la falta de moneda (obligatorio, no se puede maquillar):**
`Service.price` es un `Decimal` sin unidad. Sumar precios de distintos `Service` de un
mismo `Tenant` YA asume que todos están en la misma moneda — asunción razonable dentro
de un único negocio real (un peluquero en Madrid no cobra un servicio en USD y otro en
EUR), pero es una **asunción, no un hecho verificado por el schema**, porque no hay
ningún campo que lo confirme.

Propuesta concreta, en dos capas:
1. **Hoy (sin cambio de schema):** la vista de Finanzas etiqueta la cifra como
   **"unidades de precio"** o, si el Operator ya configuró `primaryColor`/`logoUrl`/etc.
   propios (i.e. ya personalizó su Tenant), se puede rotular con un símbolo genérico
   neutro (p.ej. sufijo configurable en `configJson`, ver punto 2) en vez de asumir "$"
   o "€" — mostrar "$" sin verificarlo sería presentar como dato limpio algo que no lo
   es, exactamente lo que el CEO pidió evitar.
2. **Mejora futura (requiere gate, NO asumido aprobado aquí):** añadir
   `Tenant.currencyCode` (p.ej. `String` ISO 4217, default `"USD"` o vacío en el alta) vía
   migración aditiva — mismo patrón ya usado para `Booking.contactName` (Hito 9g): campo
   nullable/con default, sin backfill forzado, aprobado explícitamente por el founder
   bajo el gate de la constitución raíz (§4.1: alteración de esquema). Sin esa migración,
   cualquier símbolo de moneda que la vista muestre hoy es una decoración de UI, no un
   dato verificado — debe declararse así en el propio copy de la pantalla (trabajo de
   Diseño/Marketing, no de este documento, pero la restricción de fondo es de Finance).

**Calculable hoy:** SÍ, con la limitación de moneda arriba declarada como advertencia
visible, no oculta.

---

## 2. Matriz de popularidad y rentabilidad por `Service`

Dos ejes independientes, cruzados en una sola tabla de resultados por `Service` (el
cruce en sí no requiere una fórmula nueva — es la unión de los dos ejes por `serviceId`):

**Eje A — Popularidad (volumen real, no proyectado):**
```
Popularidad(serviceId, periodo) =
  COUNT( Booking )
  WHERE Booking.serviceId = serviceId
    AND Booking.status = 'COMPLETED'
    AND Booking.startTime DENTRO de periodo
```
Se usa `COMPLETED`, no `CONFIRMED` ni el total de filas, porque "popularidad" debe medir
demanda que realmente se materializó, no citas agendadas que luego se cancelaron.

**Eje B — Rentabilidad proyectada (ingreso, no margen):**
```
IngresoPorServicio(serviceId, periodo) =
  SUM( Service.price )
  WHERE Booking.serviceId = serviceId
    AND Booking.status = 'COMPLETED'
    AND Booking.startTime DENTRO de periodo
```
**Nombrar esto con precisión: es "ingreso generado", no "rentabilidad" en sentido
contable.** El schema no tiene ningún campo de coste (ni por `Service`, ni por
`Resource`, ni por `Booking`) — no hay forma de calcular margen real (ingreso menos
coste) con los datos existentes. Presentarlo como "rentabilidad" sin esta aclaración
sería inventar un dato. La vista debe rotular esta columna como "Ingreso generado
(COMPLETED)", nunca "margen" ni "beneficio".

**Cruce (matriz 2x2 cualitativa, sin fórmula nueva):** clasificar cada `Service` en
alto/bajo volumen × alto/bajo ingreso usando la mediana (o percentil configurable) de
cada eje entre los `Service` activos del propio Tenant — nunca un umbral fijo en
absoluto (un negocio pequeño y uno grande no son comparables en términos absolutos, y no
hay datos de otros tenants que deban mezclarse aquí por privacidad/aislamiento
multi-inquilino).

**Calculable hoy:** SÍ para ambos ejes, con el matiz de nombrado obligatorio arriba
(ingreso ≠ rentabilidad) y la misma advertencia de moneda de la métrica 1 (el eje B
hereda el mismo problema).

---

## 3. Tasa de recurrencia / retención de clientes

**Definición propuesta de "cliente recurrente":** un `User` con **2 o más `Booking` en
estado `COMPLETED`** — nunca `PENDING`/`CANCELLED` (no demuestran que el cliente
realmente volvió a recibir el servicio) — cuyos `startTime` caen en fechas distintas
(evita contar dos servicios simultáneos de una misma visita como "recurrencia", aunque
el schema permite técnicamente dos `Booking` del mismo `User` solapadas en distintos
`Resource`; se distingue por fecha de calendario, no por rango horario exacto, para
mantener la regla simple y auditable).

```
EsRecurrente(userId, ventana) =
  COUNT(DISTINCT DATE(Booking.startTime))
  WHERE Booking.userId = userId
    AND Booking.status = 'COMPLETED'
    AND Booking.startTime DENTRO de ventana
  >= 2

TasaRecurrencia(tenantId, ventana) =
  COUNT(User recurrentes) / COUNT(User con >= 1 Booking COMPLETED en la ventana)
```

**Ventana temporal propuesta:** 90 días móviles, por defecto — razonamiento: el schema
no da ninguna pista de la cadencia natural del negocio (un peluquero puede tener ciclo
de 3-4 semanas, un dentista de 6 meses), así que no hay un valor "correcto" derivable de
los datos. 90 días es un punto de partida razonado (trimestre natural, suficientemente
largo para capturar la mayoría de servicios recurrentes de proximidad, suficientemente
corto para ser accionable) — debe marcarse como **parámetro configurable por Tenant**, no
como una constante universal, precisamente porque ningún dato del schema lo valida.

**Cliente nuevo (complementario, misma ventana):** un `User` cuyo **primer**
`Booking COMPLETED` de toda su historia cae dentro de la ventana — se calcula con
`MIN(Booking.startTime WHERE status='COMPLETED')` agrupado por `userId`, sin límite
superior de fecha (mira toda la historia del `User`, no solo la ventana, para saber si
es realmente su primera vez).

**Calculable hoy:** SÍ, sin limitación de schema. Es la métrica más limpia de las 4
categorías — depende solo de `Booking.status`/`startTime` y `Booking.userId`, ningún
campo de precio ni moneda involucrado.

---

## 4. Alertas tempranas de inactividad / churn

Dos lecturas válidas, ambas cubiertas porque el propio encargo lo pide y el schema
soporta ambas con los mismos campos base:

### 4.1 Churn de un cliente final (`User`) del Tenant

**Señal:** días transcurridos desde el `startTime` de su último `Booking COMPLETED` (o,
si nunca tuvo uno `COMPLETED`, desde su `createdAt` como `User`) hasta hoy.

```
DiasInactivo(userId) = HOY - MAX(Booking.startTime WHERE userId AND status='COMPLETED')
                         (o HOY - User.createdAt si no tiene ningún COMPLETED)
```

**Umbral propuesto:** múltiplo de la ventana de recurrencia de la métrica 3 — p.ej.
"alerta amarilla" a partir de 2× la ventana de recurrencia sin ningún `Booking
COMPLETED` nuevo (180 días con la ventana por defecto de 90), "alerta roja" a partir de
3×. Razonamiento: reutilizar el mismo parámetro configurable evita inventar un segundo
número no derivado de ningún dato — es coherente con "si tarda el doble de su ciclo
habitual sin volver, probablemente se fue". **Esto sigue siendo una estimación
razonada, no una predicción validada con datos históricos reales** (el producto no
tiene aún histórico suficiente en ningún Tenant piloto para calibrar el umbral con
datos propios — ver Riesgos).

**Falso positivo conocido:** un cliente que solo usa el servicio una vez al año
(corte estacional, revisión anual) disparará la alerta con cualquier umbral basado en
un ciclo corto. No hay forma de distinguir "cliente de baja frecuencia genuina" de
"cliente que se fue" con los datos actuales — se documenta como limitación, no se
resuelve aquí.

### 4.2 Churn de actividad del propio `Tenant` (el negocio pierde tracción)

**Señal:** variación del volumen de `Booking` creados (`createdAt`) o completados
(`status='COMPLETED'`, agrupado por `startTime`) periodo contra periodo.

```
VariacionActividad(tenantId, periodoActual, periodoAnterior) =
  ( COUNT(Booking COMPLETED en periodoActual) - COUNT(Booking COMPLETED en periodoAnterior) )
  / COUNT(Booking COMPLETED en periodoAnterior)
```

**Umbral propuesto:** alerta si la variación es ≤ -25% comparando semana vs. semana
anterior, o ≤ -40% comparando mes vs. mes anterior (umbrales más laxos en la ventana
corta porque el ruido semana a semana es mayor en un negocio pequeño con pocos
`Resource`). Ambos umbrales son estimación razonada del CFO, no un benchmark de
mercado — mismo estándar de honestidad que `15b_precios_monetizacion.md` aplicó a sus
propias cifras en USD.

**Caso especial obligatorio — Tenant nuevo:** con `COUNT(Booking anterior) = 0` la
fórmula de variación porcentual es indefinida (división por cero). La vista debe
tratar explícitamente "sin historial suficiente" (menos de un periodo completo desde
el alta del Tenant, o menos de un número mínimo de `Booking COMPLETED`, p.ej. 5, para
que un 0→1 no se lea como "+∞%") como un estado distinto a "alerta de churn" — mostrar
"datos insuficientes", nunca una cifra de variación engañosa.

**Riesgo de manipulación (ambas lecturas, 4.1 y 4.2):** ambas dependen enteramente de
`Booking.status`, el mismo campo que `15b_precios_monetizacion.md` ya identificó como
controlado por el propio Tenant sin verificación externa. Un negocio que deja de marcar
reservas como `COMPLETED` (por descuido o porque no quiere que una futura comisión del
Modelo B se calcule sobre ellas) generará una falsa alerta de churn — tanto de sus
propios clientes como de su propia actividad — sin que el sistema pueda distinguir
"el negocio dejó de tener citas" de "el negocio dejó de marcar el estado". Esta
fragilidad no es nueva de este documento: es la misma que 15b documentó para el
cobro, ahora heredada por la analítica.

**Calculable hoy:** SÍ para ambas lecturas (4.1 y 4.2), con el riesgo de manipulación y
el caso de Tenant nuevo declarados arriba como limitaciones activas, no resueltas.

---

## 5. Resumen: calculable hoy vs. requiere cambio de modelo/gate

| # | Métrica | ¿Calculable hoy? | Qué exigiría lo contrario |
|---|---|---|---|
| 1 | Proyección de ingresos (`CONFIRMED`) | SÍ, con etiqueta de "unidades de precio" en vez de un símbolo de moneda no verificado | `Tenant.currencyCode` — migración aditiva, gate §4.1 de la constitución raíz, NO asumido aprobado aquí |
| 1b | Ingreso realizado (`COMPLETED`, complementaria) | SÍ, misma limitación de moneda | Igual que arriba |
| 2 | Popularidad por `Service` (volumen `COMPLETED`) | SÍ, sin limitación de schema | — |
| 2b | "Rentabilidad" por `Service` (renombrada a Ingreso generado) | SÍ como ingreso; NO como margen/rentabilidad real | Campo de coste por `Service`/`Resource`/`Booking` — no existe hoy en ningún nivel del schema; requeriría migración y decisión de producto sobre qué es "coste" en un negocio de servicios (¿coste de tiempo del `Resource`? ¿materiales?) |
| 3 | Recurrencia/retención | SÍ, sin limitación de schema (la métrica más limpia de las 4) | — (la ventana de 90 días es un parámetro configurable razonado, no un bloqueo) |
| 4a | Churn de `User` | SÍ, con umbral estimado (no calibrado con datos reales) y el falso positivo de baja frecuencia declarado | Histórico real de varios Tenants piloto para calibrar el umbral con datos propios en vez de una estimación razonada |
| 4b | Churn de actividad del `Tenant` | SÍ, con el caso de Tenant nuevo tratado aparte | Igual que 4a para calibrar el umbral |

**Ningún cambio de schema se asume aprobado por este documento.** El único cambio
mencionado (`Tenant.currencyCode`) es una recomendación a evaluar por el founder bajo el
gate de la constitución raíz — no se ha ejecutado ninguna migración, ni se ha modificado
`prisma/schema.prisma`.

---

## 6. Prioridad de construcción y riesgos honestos

### Prioridad relativa (de qué construir primero)

1. **Recurrencia/retención (métrica 3).** Es la única de las cuatro sin ninguna
   limitación de schema y sin riesgo de moneda — el ROI de implementación es el más
   alto porque no depende de ninguna decisión de producto pendiente (moneda, umbrales
   calibrados con datos reales). Construirla primero también da la base de datos
   (`Booking COMPLETED` por `User` agrupado por fecha) que las métricas 4a/4b reutilizan
   directamente.
2. **Popularidad por `Service` (eje A de la métrica 2).** Mismo razonamiento: cuenta
   `Booking COMPLETED`, sin precio ni moneda de por medio. Alto valor para el Operator
   (qué servicio funciona) con cero deuda de producto pendiente.
3. **Alertas de churn (métrica 4, ambas lecturas).** Reutiliza la agregación de (1) y
   (2); el trabajo adicional es solo el umbral y el estado "datos insuficientes" para
   Tenants nuevos. Construir después de (1) porque comparte la misma base de datos —
   hacerlo antes duplicaría trabajo.
4. **Proyección de ingresos e ingreso por servicio (métricas 1 y 2b).** Van últimas
   deliberadamente: son las únicas que exponen la limitación de moneda al usuario final
   de forma visible en una cifra en pantalla (no solo en un conteo). Requieren que
   Diseño/Marketing acuerden el copy de "unidades de precio" ANTES de mostrar la cifra
   — lanzar esto antes que las demás arriesga presentar un número con símbolo de
   moneda no verificado, exactamente el error que el CEO pidió evitar en esta ronda.

### Riesgos honestos (por métrica, consolidados)

- **Manipulación del propio Tenant vía `status`** (afecta 1, 2, 2b, 4a, 4b — es decir,
  todo excepto la parte de conteo bruto de `PENDING`/`createdAt`): el mismo actor que
  se está midiendo controla el dato de entrada (`COMPLETED`) sin verificación externa
  (sin `Payment` en el schema, confirmado en `15b` §0). Un negocio con incentivo a
  parecer más o menos activo de lo que es (por orgullo, por una futura comisión tipo
  Modelo B, o por simple descuido operativo) puede sesgar todas estas métricas sin que
  el sistema lo detecte. No hay mitigación disponible con el schema actual.
- **Datos insuficientes en negocios nuevos** (afecta 3, 4a, 4b con más fuerza que 1/2):
  un Tenant recién dado de alta no tiene ventana histórica suficiente para que
  "recurrencia" o "variación periodo contra periodo" signifiquen nada — deben mostrarse
  como "datos insuficientes", nunca como un 0% o un "-100%" engañoso. Este caso debe
  tratarse explícitamente en la implementación (ver §4.2 arriba), no como un edge case
  silencioso.
- **Ausencia de moneda (afecta 1, 2b):** ya cubierto en detalle arriba. Riesgo concreto
  si se ignora: dos Tenants distintos (uno en EUR, otro en USD) verían cifras
  compradas mentalmente por el Operator contra una expectativa de "$" o "€" que el
  sistema nunca verificó — riesgo de confianza en el producto, no solo un detalle
  técnico.
- **Ausencia de coste (afecta 2b):** cualquier lectura de "ingreso" como "rentabilidad"
  sin la aclaración de nombrado de §2 sería, literalmente, inventar un dato de margen
  que el schema no soporta. Es un riesgo de comunicación tanto como de producto.
- **Falta de historial de transiciones de estado (afecta 4a en particular):** sin
  `completedAt` ni auditoría de cambios de `status`, "cuándo" se completó una reserva
  se aproxima con `startTime` (la fecha de la cita), no con el momento real en que el
  Operator pulsó el botón. Es una aproximación razonable (la cita ya pasó, se asume
  servida en su fecha), pero no es el dato exacto de cuándo se registró el cambio.

---

**Entregable:** `docs/hitos/16d_finanzas_analytics_spec.md`. Sin gates disparados, sin
código modificado, sin migración ejecutada. Ninguna fórmula de este documento debe
implementarse asumiendo aprobado el cambio de schema sugerido en la métrica 1 (§5) sin
la aprobación explícita del founder bajo el gate §4.1 de la constitución raíz.
