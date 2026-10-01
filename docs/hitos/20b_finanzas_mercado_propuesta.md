# Hito 20b — Propuesta: más finanzas y analítica de mercado

**Estado:** propuesta para que Juan elija. No hay código, migraciones ni dependencias en este
documento. Todo lo que dispara un gate de `CLAUDE.md` §4 se marca y se pedirá aparte con el formato
[Acción] + [Archivos] + [Riesgo].

**Punto de partida verificado (HEAD `7ed764f`):** `GET /api/analytics/finance` y `/finanzas` ya sirven
proyección de ingresos 7/30 días (`CONFIRMED`), ingreso realizado 30 días (`COMPLETED`), matriz
volumen × ingreso por `Service`, recurrencia a 90 días y alertas de churn de cliente y de negocio
(`docs/hitos/16d`, `17c`). Limitaciones del esquema que condicionan esta propuesta:

- `Booking` no guarda el precio del momento: todo el histórico se recalcula con el `Service.price`
  actual. Si el negocio sube precios, su ingreso de hace 6 meses "sube" también.
- No hay costes en ningún modelo, así que no hay margen ni punto de equilibrio.
- No existe estado de no-show; una ausencia se registra como `CANCELLED` o no se registra.
- `Tenant` no tiene sector ni ubicación estructurada, imprescindibles para cualquier comparación
  de mercado.
- No hay gráficos: el panel son tarjetas y listas.

---

## Parte A. Métricas financieras nuevas (datos propios del negocio)

| # | Métrica | Qué responde al dueño | Calculable hoy | Gate |
|---|---|---|---|---|
| F1 | **Ocupación e ingreso por hora disponible** | "¿Qué % de mis horas abiertas vendo y cuánto saco por hora?" Horas reservadas ÷ (horario × `Resource` activos). Por `Resource`, por día de la semana | Sí (`businessHours`, `durationMin`) | — |
| F2 | **Mapa de calor día × franja horaria** | "¿Qué huecos están siempre vacíos?" Base para promociones de horas valle | Sí | — |
| F3 | **Evolución de ingresos** (12 semanas / 12 meses, comparativa con el periodo anterior) | "¿Voy mejor o peor que el mes pasado y que hace un año?" | Sí, con el sesgo de precio actual | — (gráfico en SVG propio, sin librería) |
| F4 | **Ticket medio y valor por cliente** (gasto acumulado, media por visita) | "¿Cuánto vale un cliente para mí?" | Sí | — (coordinar con el hilo de CRM, que es dueño de la ficha de cliente) |
| F5 | **Ingresos perdidos** por cancelaciones y ausencias, en € | "¿Cuánto dinero se me escapa por cancelaciones?" | Parcial: cancelaciones sí; ausencias no se distinguen | Para ausencias: nuevo estado `NO_SHOW` → §4.1 |
| F6 | **Previsión de ingresos del mes** con reservas ya hechas + ritmo histórico de entrada de reservas | "¿Cuánto voy a facturar este mes si sigo así?" Mejora la proyección actual, que solo suma `CONFIRMED` | Sí, en cuanto haya ≥8 semanas de histórico | — |
| F7 | **Objetivo mensual y ritmo** ("llevas el 62 % del objetivo con el 48 % del mes") | Motivación y alerta temprana | Sí (objetivo en `configJson`, como `mood`) | — |
| F8 | **Precio congelado en cada reserva** (`Booking.priceAtBooking`) | Hace fiables F3, F4, F5 y todo el histórico | No | **§4.1 migración aditiva** |
| F9 | **Costes, margen y punto de equilibrio**: coste variable por `Service` + gastos fijos mensuales del negocio | "¿Cuántas reservas necesito este mes para cubrir gastos?" | No | **§4.1 migración** |
| F10 | **Exportación CSV** (reservas, ingresos por mes y servicio) para la gestoría | Quita trabajo manual al cierre de trimestre | Sí | — (endpoint autenticado, no público) |

Fuera de alcance de forma deliberada: **emitir facturas.** En España eso convierte el producto en
"sistema informático de facturación" sujeto al reglamento Verifactu (obligaciones técnicas y de
certificación del software). F10 exporta datos para la gestoría y no factura.

## Parte B. Qué puede significar "analítica de mercado"

| # | Opción | Qué enseña | Fuente | Coste | Riesgo |
|---|---|---|---|---|---|
| M1 | **Contexto económico** (IPC de servicios) | "Tus precios llevan 14 meses sin cambiar; el IPC de servicios subió un X %". Sugerencia de revisión de tarifas | API pública del INE, sin clave | 0 € | Bajo. Necesita F8 para saber desde cuándo no cambian los precios |
| M2 | **Calendario local** (festivos nacionales, autonómicos y locales) | Explica caídas y picos de demanda, mejora la previsión F6 y avisa de festivos próximos | Datos públicos (BOE/boletines autonómicos) o API gratuita de festivos | 0 € | Bajo. Necesita la comunidad autónoma del negocio (campo nuevo, §4.1, o en `configJson`) |
| M3 | **Comparativa con negocios similares de la plataforma** ("tu ocupación es del 58 %; la mediana de negocios de tu sector en tu provincia es del 66 %") | Lo que más valor tiene a largo plazo y lo que no puede copiar un competidor sin clientes | Datos agregados y anónimos de todos los `Tenant` | 0 € | Necesita: sector y provincia del `Tenant` (§4.1); mínimo de 5 negocios por grupo para no revelar a nadie; cláusula en los términos de servicio que permita el uso agregado (hoy no hay términos). **Con 0 clientes, no muestra nada hasta tener masa crítica** |
| M4 | **Demanda de búsqueda local** (volumen y estacionalidad de búsquedas de tus servicios en tu ciudad) | "En tu ciudad la demanda de tu servicio sube un 30 % en mayo" | Proveedor de datos de búsqueda (p. ej. DataForSEO; Google Ads Keyword Planner exige cuenta y aprobación) | Del orden de decenas de € al mes según volumen; verificar tarifa vigente | Medio: dependencia de un tercero, clave API nueva que custodiar, datos poco fiables en ciudades pequeñas |
| M5 | **Competencia cercana** (negocios del mismo tipo a X km, valoración y nº de reseñas) | "Hay 12 negocios como el tuyo a 1 km; tu nota media en Google…" | Google Places API | Cupo gratuito mensual y luego del orden de 30 $ por 1.000 consultas; verificar tarifa vigente | Medio-alto: las condiciones de Google limitan guardar sus datos (caché máx. 30 días), no da precios de servicios y necesita dirección del negocio |
| M6 | **Precios de la competencia** extrayendo datos de plataformas de reservas | — | Scraping | — | **Descartado:** viola sus condiciones de uso, choca con el derecho sui generis sobre bases de datos de la UE y se rompe con cada cambio de su web |

---

## Recomendación

**Fase 1 (datos propios, sin gates salvo una migración):** F1, F2, F3, F6, F7, F10 y F8.
- F1 (ocupación) es la métrica que más usa un negocio de servicios para decidir precios y horarios,
  y hoy no existe.
- F8 es una migración pequeña (una columna nullable en `Booking`), pero cuanto antes se haga, antes
  empieza a acumularse histórico fiable. Hacerla después del lanzamiento deja meses de datos
  imposibles de corregir.
- Los gráficos se dibujan con SVG propio: sin dependencia nueva y adaptados a los Moods.

**Fase 2 (mercado barato y realizable):** M1 (INE) y M2 (festivos), coste 0 €. Junto con ellas se
deja preparado M3 (sector y provincia en el alta del `Tenant`), que se activa solo cuando haya
masa crítica de negocios.

**Más adelante, con clientes que paguen:** F9 (costes y margen, requiere decidir qué es "coste" en
un negocio de servicios), F5 completo con `NO_SHOW`, y M4/M5 si los pilotos lo piden.

**No hacer:** M6, ni facturación propia.

## Gates que se pedirán (no aprobados por este documento)

| Acción | Archivos | Riesgo |
|---|---|---|
| Añadir `Booking.priceAtBooking Decimal?` (F8) y rellenarlo al crear la reserva | `prisma/schema.prisma`, nueva migración, `booking.service.ts`, `public-booking` | Bajo: columna nullable; filas antiguas quedan `NULL` y caen al precio actual |
| Añadir sector, provincia y comunidad autónoma al `Tenant` (M2/M3) | `prisma/schema.prisma`, migración, `tenant.schema.ts`, ajustes | Bajo técnico. El sector se guarda como dato de una lista configurable, nunca como término de nicho en el código (§2 de la constitución) |
| Estado `NO_SHOW` (F5) | Enum `BookingStatus`, `booking.rules.ts`, UI de triaje | Medio: toca la máquina de estados y las notificaciones |
| Costes por `Service` y gastos fijos (F9) | `prisma/schema.prisma`, migración, ajustes, finanzas | Medio: decisión de producto antes que técnica |

## Coordinación

- **Hilo de CRM:** es dueño del modelo de datos de clientes. F4 (valor por cliente) solo lee
  `Booking`; si el CRM añade segmentos o etiquetas, Finanzas los consumirá, no los definirá.
- **Hilo de rediseño visual:** los gráficos nuevos de `/finanzas` usarán los tokens base de Mood
  (`--radius`, tipografía), nunca valores fijos.
