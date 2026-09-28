# Hito 15b — Precios y monetización (memo del CMO)

**Alcance:** documento de solo lectura y análisis. No modifica código, no dispara ningún
gate, no autoriza ningún gasto. Responde al encargo del founder de diseñar 2 modelos de
tarifas y calcular su punto de equilibrio, en el contexto explícito de: producto
pre-ingresos, cero clientes de pago hoy, cero coste de infraestructura pagado hoy, y pausa
de gasto hasta validar el modelo de negocio.

**Toda cifra en USD de este documento es una estimación de trabajo propia del CMO, no un
dato de mercado verificado.** Se marca así en cada sección para que no se confunda con un
benchmark de competidores ni con un precio ya validado por un cliente real.

---

## 0. Lo que el modelo de datos permite y no permite (verificado en `prisma/schema.prisma`, HEAD `427e395`)

- Entidades reales: `Tenant` (negocio), `User` (cliente final), `Resource` (personal/sala),
  `Service` (con `price: Decimal` obligatorio), `Booking` (con `status`:
  `PENDING | CONFIRMED | CANCELLED | COMPLETED`), `Operator` (con `role`:
  `TENANT_ADMIN | TENANT_STAFF`).
- **El sistema no cobra dinero ni gestiona pagos.** No existe ningún modelo `Payment`,
  `Invoice` ni `Subscription` en el schema. El negocio cobra a su cliente en persona, fuera
  del sistema — esto es un hecho de producto, no una limitación de este documento.
- **`Service.price` no tiene campo de moneda** (confirmado en
  `docs/hitos/14e_concierge_onboarding_runbook.md`, líneas 10-17 y 173-175): es "un número
  sin unidad", cargado a mano por el negocio piloto, y **no se muestra al cliente final** en
  ningún email ni en el portal público hoy. Esto es relevante para el Modelo B (sección 2).
- Consecuencia directa para AMBOS modelos de tarifa: hoy no existe infraestructura de
  facturación de ningún tipo. Cobrar cualquiera de los dos modelos por debajo requeriría
  construir algo nuevo (aunque sea tan simple como una transferencia manual mensual para
  1-2 tenants piloto, o algo tipo Stripe Billing para escalar). Esto no es una
  recomendación de construir nada — es una nota para dimensionar el esfuerzo real de
  cualquier decisión que salga de este memo.

---

## 1. Modelo A — Suscripción mensual fija por Tenant

Escalones propuestos, dimensionados por límites de `Resource`/`Operator` (las dos
entidades del schema que determinan cuánto "tamaño de negocio" cabe en cada plan):

| Escalón | Límite `Resource` | Límite `Operator` | Precio propuesto (estimación propia, NO dato de mercado) |
|---|---|---|---|
| Starter | hasta 2 | hasta 1 | **25 USD/mes** |
| Growth | hasta 5 | hasta 3 | **49 USD/mes** |
| Pro | hasta 15 | hasta 8 | **89 USD/mes** |

Notas sobre estas cifras:
- Son un punto de partida razonado (negocio pequeño de barrio con 1-2 sillas/salas vs. uno
  con varias sucursales/empleados), no un precio validado por ningún cliente ni comparado
  contra competidores reales — ese benchmark es tarea del análisis competitivo que corre en
  paralelo, no de este documento.
- Hacer cumplir estos límites (bloquear la creación de un `Resource` #3 en el plan Starter,
  por ejemplo) es trabajo de Developers que no existe hoy en el código; no se ha verificado
  aquí si hay alguna validación de cuota en las rutas de `Resource`/`Operator`.

---

## 2. Modelo B — Comisión por reserva completada

Propuesta: **importe fijo de 0,50 USD por cada `Booking` que el propio negocio marque como
`COMPLETED`** (estimación propia). Se descarta como propuesta principal una comisión en
porcentaje del `Service.price` por dos motivos verificados en el schema y en `14e`:

1. `Service.price` no tiene moneda — sumar/cobrar un porcentaje de un número sin unidad
   entre tenants que pueden estar operando en divisas distintas produce una cifra que no
   es comparable ni auditable.
2. El propio negocio es quien escribe `Service.price` al darse de alta (ver runbook de
   onboarding concierge, `14e`) — igual que puede elegir no marcar una reserva como
   `COMPLETED`, también podría introducir un precio artificialmente bajo si supiera que de
   ahí sale una comisión. Un importe fijo por reserva no depende de ese campo y es más
   difícil de manipular por esa vía concreta.

**Limitación real del Modelo B, que no se puede ocultar ni suavizar:** el sistema no sabe
si el cliente final pagó de verdad. La comisión, sea fija o porcentual, solo puede
calcularse sobre reservas que el propio negocio marcó como `COMPLETED` en el sistema. Esto
crea un incentivo directo y no resuelto para que el negocio **no** marque reservas como
completadas — o las marque tarde, o las deje en `CONFIRMED` indefinidamente — precisamente
para no generar comisión. No hay ningún control en el modelo de datos actual que impida o
detecte este comportamiento (no hay auditoría de cambios de `status`, no hay verificación
cruzada con ningún medio de pago). Cualquier proyección de ingresos del Modelo B (sección 4)
debe leerse como un techo optimista, no como una cifra garantizada.

---

## 3. Pros y contras para este producto concreto

Contexto que pesa en ambos análisis: marca blanca, negocios pequeños, pocos `Resource` por
tenant, cero relación previa de facturación con el cliente.

### Modelo A — suscripción fija

**Pros**
- Ingreso predecible (MRR real) desde el primer tenant que paga — encaja con el mandato del
  founder de "validar el modelo de negocio" con la señal más limpia posible: pagó o no pagó.
- No depende de que el negocio reporte honestamente nada dentro del sistema; el cobro es
  independiente del uso real.
- Facturación simple de implementar para un piloto: 1-2 tenants se pueden cobrar por
  transferencia manual mensual sin construir nada nuevo.

**Contras**
- Para un negocio muy pequeño (1 `Resource`, sin ingresos probados de que el sistema le
  trae valor), 25 USD/mes fijos son una barrera de entrada real antes de que exista
  confianza. Riesgo de rechazo o de churn temprano si el negocio no ve uso reflejado en
  facturación.
- No captura valor de un tenant que usa mucho el sistema (alto volumen de reservas) frente
  a uno que apenas lo usa — ambos pagan lo mismo dentro del mismo escalón.
- Exige hacer cumplir límites de `Resource`/`Operator` por plan, que hoy no existen en el
  código (dato verificado: no se ha comprobado ninguna cuota en las rutas actuales).

### Modelo B — comisión por reserva completada

**Pros**
- Fricción de entrada mínima: "no pagas si no reservas" es un argumento de venta fácil para
  el primer tenant piloto, que todavía no confía en el producto.
- Incentivo alineado en el papel: el negocio solo paga cuando (según su propio reporte)
  obtuvo valor.

**Contras**
- Riesgo de manipulación explícito y no mitigable con el modelo de datos actual (ver
  sección 2) — el propio mecanismo de cobro depende de un campo que el pagador controla.
- Ingreso variable e impredecible mes a mes, más difícil de proyectar contra costes fijos
  (ver sección 4) que una cuota fija.
- Más complejidad operativa: hay que contar `Booking`s en `COMPLETED` por tenant y por
  periodo y facturar un importe variable, cuando hoy no existe ningún mecanismo de
  facturación en el sistema (ver sección 0).

---

## 4. Punto de equilibrio

### 4.1 Costes fijos mensuales estimados (estimación propia de trabajo — NO dato de mercado verificado)

| Partida | Fuente / razonamiento | Rango mensual |
|---|---|---|
| Hosting (VPS + Postgres self-hosted) | `docs/hitos/14a_deployment_topology_cto.md`, Opción A recomendada por el CTO: "10-50 USD/mes" | 10 – 50 USD |
| Dominio | Rango dado en el encargo, ~10-15 USD/año | 0,83 – 1,25 USD |
| Herramientas básicas (email transaccional, monitorización mínima, backups) | Estimación propia; el tier gratuito de un proveedor de email transaccional probablemente cubre el volumen de un piloto, así que el extremo bajo puede ser 0 | 0 – 15 USD |

- **Caso base** (punto medio razonable, no el promedio matemático de los rangos): VPS 25
  USD + dominio 1 USD + herramientas 10 USD = **36 USD/mes**.
- **Caso alto** (todos los extremos altos): 50 + 1,25 + 15 = **66,25 USD/mes**.
- **Caso bajo** (todos los extremos bajos): 10 + 0,83 + 0 = **10,83 USD/mes**.

Fórmula de punto de equilibrio usada en ambos modelos:

```
N_tenants_necesarios = CEIL( CostesFijosMensuales / IngresoMedioPorTenantMensual )
```

### 4.2 Modelo A — suscripción fija

Usando el escalón más barato (Starter, 25 USD/mes) como caso conservador (el que exige más
tenants para cubrir costes):

| Escenario de costes | Cálculo | Tenants Starter necesarios |
|---|---|---|
| Caso base (36 USD) | 36 / 25 = 1,44 | **2** |
| Caso alto (66,25 USD) | 66,25 / 25 = 2,65 | **3** |
| Caso bajo (10,83 USD) | 10,83 / 25 = 0,43 | **1** |

Con una mezcla hipotética de planes (estimación propia: 50% Starter, 30% Growth, 20% Pro →
precio medio ponderado = 0,5×25 + 0,3×49 + 0,2×89 = **45 USD/mes** por tenant):

| Escenario de costes | Cálculo | Tenants necesarios (mezcla) |
|---|---|---|
| Caso base (36 USD) | 36 / 45 = 0,80 | **1** |
| Caso alto (66,25 USD) | 66,25 / 45 = 1,47 | **2** |

### 4.3 Modelo B — comisión por reserva completada

Con comisión fija de 0,50 USD/`Booking COMPLETED` (sección 2) y tres escenarios de
actividad mensual por tenant (estimación propia, sin dato real de ningún tenant vivo hoy):

| Actividad estimada | `Booking`s `COMPLETED`/mes | Ingreso/tenant/mes |
|---|---|---|
| Baja | 40 | 20 USD |
| Media | 100 | 50 USD |
| Alta | 200 | 100 USD |

| Escenario de costes | Actividad baja (20 USD) | Actividad media (50 USD) | Actividad alta (100 USD) |
|---|---|---|---|
| Caso base (36 USD) | 36/20=1,8 → **2** | 36/50=0,72 → **1** | 36/100=0,36 → **1** |
| Caso alto (66,25 USD) | 66,25/20=3,31 → **4** | 66,25/50=1,33 → **2** | 66,25/100=0,66 → **1** |
| Caso bajo (10,83 USD) | 10,83/20=0,54 → **1** | 10,83/50=0,22 → **1** | 10,83/100=0,11 → **1** |

**Lectura obligatoria de esta tabla:** estos números asumen que el 100% de las reservas
realmente completadas se marcan como `COMPLETED` en el sistema. Por la limitación descrita
en la sección 2, el ingreso real del Modelo B puede quedar por debajo de estas cifras sin
que haya forma de detectarlo con los datos actuales — el Modelo A no tiene esta misma
fragilidad porque el cobro no depende de ningún campo que el tenant controle después de la
venta.

---

## 5. Recomendación para el Piloto 0

**Probar primero el Modelo A (suscripción fija, escalón Starter) para el Piloto 0.**

Razones, en orden de peso:

1. El founder pidió validar el modelo de negocio con cero coste de infraestructura pagado
   hoy y cero clientes de pago. La pregunta que más rápido responde eso es binaria: *¿el
   negocio piloto acepta pagar una cuota fija mensual, sí o no?* El Modelo A la responde sin
   ruido añadido; el Modelo B mezcla esa pregunta con el riesgo de que el negocio, aun
   dispuesto a pagar en principio, subreporte reservas completadas — contaminando la señal
   justo cuando más limpia se necesita.
2. Es operativamente más simple de cobrar con la infraestructura de facturación que existe
   hoy (ninguna): una cuota fija se puede facturar a 1-2 tenants piloto por transferencia
   manual mensual sin construir nada. El Modelo B exige, como mínimo, contar `Booking`s
   `COMPLETED` por tenant y por periodo de forma fiable antes de poder cobrar nada — trabajo
   de Developers no iniciado.
3. El riesgo de manipulación del Modelo B (sección 2) no es hipotético para este producto:
   el propio runbook de onboarding concierge (`14e`) ya documenta que el precio de
   `Service` es un dato que el negocio introduce sin verificación y sin moneda. Introducir
   el primer modelo de cobro real sobre un campo con ese historial de fragilidad es más
   riesgo del necesario para una primera prueba.
4. El Modelo B sigue siendo atractivo a medio plazo por su fricción de entrada baja.
   Recomiendo revisarlo cuando exista: (a) volumen real de `Booking COMPLETED` de al menos
   un tenant de pago para calibrar el importe fijo con datos reales en vez de la
   estimación de esta sección, y (b) alguna infraestructura mínima de facturación variable,
   que hoy no existe.

**Matiz para el propio Piloto 0:** dado que hoy hay cero tenants de pago, el punto de
equilibrio de la sección 4.2 (1-3 tenants Starter según el escenario de costes) es
alcanzable con el primer o segundo tenant piloto si aceptan pagar el escalón Starter — lo
cual hace del Modelo A, además de la opción más simple de probar, la más rápida en cubrir
los costes fijos reales una vez el founder decida activarlos.

---

**Entregable:** `docs/hitos/15b_precios_monetizacion.md`. Sin gates disparados. Ninguna
cifra de este documento debe citarse como dato de mercado verificado en ningún otro
documento del proyecto sin decirlo explícitamente.
