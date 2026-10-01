# Hito 20c — Finanzas, fase 1 (cierre)

Implementa la "Fase 1 recomendada" de `20b_finanzas_mercado_propuesta.md`, elegida por Juan el
2026-10-01: F1, F2, F3, F6, F7, F10 y F8.

Una migración aditiva (F8, gate §4.1 **aprobado por escrito por Juan el 2026-10-01**), sin dependencias
nuevas, sin endpoints públicos. Dos endpoints nuevos autenticados.

## F8: precio congelado por reserva

- `prisma/migrations/20261001225800_add_booking_price_at_booking/migration.sql`: un único
  `ALTER TABLE "Booking" ADD COLUMN "priceAtBooking" DECIMAL(65,30);`. Nullable, sin default, sin
  backfill: las reservas existentes quedan en `NULL`. Generada sin base de datos con
  `prisma migrate diff --from-schema-datamodel <esquema anterior> --to-schema-datamodel prisma/schema.prisma --script`.
- **No aplicada a ninguna base** desde este contenedor (no hay Postgres). Para aplicarla en local:
  `npx prisma migrate dev` (o `migrate deploy`). Para revertirla: `ALTER TABLE "Booking" DROP COLUMN "priceAtBooking";`.
- `booking.service.ts#createBooking` (la única vía de creación, también la del portal público) guarda
  `service.price` en la reserva. Nunca se actualiza después.
- Finanzas y el CSV usan `resolveBookingPrice(priceAtBooking, precio actual)`: el precio congelado si
  existe, el actual si la reserva es anterior a la migración.
- Las respuestas que devuelven la fila `Booking` cruda ganan el campo `priceAtBooking` (aditivo).

## Qué hay

| # | Qué | Dónde |
|---|---|---|
| F1 | Ocupación de los últimos 28 días locales completos: horas de reservas `CONFIRMED`/`COMPLETED` ÷ (horario × recursos activos); por día de la semana y por recurso; ingreso por hora abierta | `computeOccupancy` |
| F2 | Mapa día × hora local de reservas no canceladas, 90 días; el rango de horas cubre el horario y se amplía si hay reservas fuera | `computeDemandHeatmap` |
| F3 | Ingresos `COMPLETED` por mes local (12, con el mismo mes del año anterior, `null` si no hay historial tan antiguo) y por semana (12, lunes a domingo) | `computeRevenueTrend` |
| F6 | Previsión del mes: facturado + `CONFIRMED` por venir + media de "reservas aún por entrar" (pickup) de los 3 meses previos con actividad; sin pickup si hay menos de 2 | `computeMonthForecast` |
| F7 | Objetivo mensual en `Tenant.configJson.monthlyRevenueGoal`; progreso y ritmo (±5 % sobre la fracción de mes transcurrida) | `PUT /api/analytics/finance/goal` (`TENANT_ADMIN`) |
| F10 | CSV `;` con coma decimal y BOM (Excel en España); sin columna de cliente; celdas que empiezan por `= + - @` neutralizadas | `GET /api/analytics/finance/export?from&to` (máx. 366 días) |

Todo el cálculo vive en `apps/api/src/validation/finance-insights.rules.ts` (puro, con tests) y se
agrupa por el **calendario local del tenant** (`Tenant.timezone`), a diferencia de las métricas del
Hito 17b, que usan ventanas UTC. Zona inválida → UTC. Los días se recorren desde el mediodía local
para que un cambio de hora nunca salte ni repita una fecha.

`GET /api/analytics/finance` gana `insights: { occupancy, demandHeatmap, revenueTrend, monthForecast }`.
`/finanzas` gana 5 celdas (`finanzas-insights.tsx`): previsión + objetivo editable, ocupación,
evolución (meses/semanas), mapa de demanda y exportación. Gráficos en HTML/CSS, un solo tono
(`--brand-primary`) para magnitud, tooltip nativo por marca y tabla `sr-only` detrás de cada gráfico.

## Verificación

- Tests: 24 casos nuevos en `finance-insights.rules.test.ts` (ocupación con exclusiones, día local vs.
  UTC, cambio de hora de octubre, estados sin horario/sin recursos, mapa, series, año anterior `null`
  vs. 0, pickup con y sin historial, ritmo, CSV y su inyección de fórmulas, fechas imposibles) y 4 en
  `finanzas-format.test.ts`. Pasan con `TZ=UTC`, `Europe/Madrid` y `America/Los_Angeles`.
- `npm run verify` en verde (typecheck, lint, 362 tests, build de api y web).
- Navegador (Chromium headless vía CDP, fuera del repo): `/finanzas` real de `next dev` contra un API
  de prueba que sirve las reglas reales con ~450 días de reservas sintéticas. Vistas a 1440 px y
  390 px, conmutador meses/semanas, guardado del objetivo desde la UI y descarga del CSV a través del
  rewrite. **Bug encontrado y corregido** en esa prueba: "12.000" (miles sin decimales) se rechazaba
  como importe; ahora se acepta.
- **No verificado contra Postgres real:** en este contenedor no hay Docker y crear una base con las
  migraciones existentes cae bajo el gate §4.1, así que no se hizo. El repositorio solo añade campos a
  `select` existentes y dos consultas de lectura.

## Límites declarados

- Reservas anteriores a F8: siguen valoradas al precio actual del servicio (no hay forma de recuperar
  el precio que tenían).
- Ocupación: cada recurso activo se supone disponible todo el horario (no hay horario por recurso).
- Previsión y ritmo solo cuentan `COMPLETED`: un negocio que no marca reservas completadas sale
  "por detrás del ritmo" (mismo riesgo heredado de `16d` §6).
- A 390 px el sidebar del dashboard no se colapsa solo y deja poco ancho al contenido; es anterior a
  este hito (pendiente de diseño en Hito 19) y afecta a todas las pantallas.
- Alertas de churn por cliente: se omite a quien tiene una reserva futura `PENDING`/`CONFIRMED`, la misma regla que los segmentos del CRM (PR #3).
