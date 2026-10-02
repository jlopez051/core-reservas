# Hito 21b — Ficha de recursos, Fase 1

Propuesta aprobada por Juan el 2026-10-02 ("Aprobado"): `docs/hitos/21b_ficha_recursos_propuesta.md`. Esta fase no
toca el esquema, no añade dependencias ni endpoints públicos y no cambia auth.

## Qué hay

- **`/resources/[id]`**: ficha de un recurso. Cabecera (`EntityHeader`), 8 cifras de las últimas 4 semanas con la
  variación frente a las 4 anteriores (ocupación, ingresos, ticket medio, completadas, no presentados, clientes
  distintos, % que ya habían venido, reservas de los próximos 7 días), próximas reservas (8 visibles + "Ver las N"),
  huecos libres de hoy y los 6 días siguientes, ocupación por día de la semana, servicios que presta (90 días),
  clientes principales con enlace a la ficha del CRM, e historial (200 últimas, filtro por estado, 20 por página).
- **`/resources`**: cada tarjeta enlaza a la ficha y muestra ocupación e ingresos de 4 semanas y la próxima reserva.
- **API** (autenticada, ambos roles, como Finanzas):
  - `GET /api/resources/insights` → `{ currencyCode, timeZone, windowDays, occupancyStatus, resources[] }`.
  - `GET /api/resources/:id/insights` → `ResourceInsightsDto` (`services/resource-insights.service.ts`). `404` si el
    recurso es de otro tenant.
- **Reglas puras** en `apps/api/src/validation/resource-insights.rules.ts` (11 tests). La ocupación y los ingresos
  reutilizan `computeOccupancy` de Finanzas (F1) para que ambas pantallas den la misma cifra; `previousLocalDays` se
  exportó de `finance-insights.rules.ts` para usar la misma ventana.
- **Piezas compartidas** (contrato de Hito 21a §6) en `apps/web/components/dashboard/primitives/` y
  `apps/web/types/ui-primitives.ts`: copia idéntica de las del hilo de CRM (rama `claude/crm-integrado-lc1an7`, PR #7),
  para que al fusionar ambos PR no haya duplicados ni conflicto. La ficha usa `EntityHeader`, `StatRow`/`StatTile` y
  `Section`.

## Definiciones

- Ventana: 28 días locales completos (hoy excluido), igual que la ocupación de Finanzas. Periodo anterior: los 28 previos.
- Ocupación: horas `CONFIRMED`/`COMPLETED`/`NO_SHOW` ÷ horas de apertura del negocio. **Limitación:** supone que el
  recurso trabaja todo el horario del negocio; una media jornada sale con ocupación baja. Se corrige en Fase 2
  (`Resource.workingHours`).
- Ingresos: `COMPLETED`, `priceAtBooking ?? service.price`.
- No presentados: `NO_SHOW ÷ (COMPLETED + NO_SHOW)`.
- "Repiten": clientes del periodo con una visita `COMPLETED` con este recurso anterior al periodo.
- Huecos: horario del negocio menos reservas `PENDING`/`CONFIRMED` del recurso; hoy empieza en el siguiente múltiplo
  de 5 minutos; se descartan huecos de menos de 15 minutos. Horas pintadas en la zona del negocio.
- Sin horario de apertura: tasas `null` ("—") y aviso con enlace a Ajustes; nunca un 0 % falso.

## Verificación

- `npm run typecheck`, `lint:server`, `lint:client`, `npm test` (472 casos), `build:server`, `build:client`.
- Postgres 16 local de usar y tirar con todas las migraciones, 1 tenant, 2 recursos, 3 servicios, 6 clientes y ~330
  reservas en 68 días: respuestas de ambos endpoints revisadas a mano, `404` con un id ajeno, `401` sin sesión.
- Chromium (Playwright fuera del repo) a 1440 y 375 px: sin scroll horizontal a 375. Bug encontrado y corregido: los
  huecos de hoy arrastraban los segundos de `now` ("12:43–16:00:43").
- **No verificado:** Safari/Firefox, lector de pantalla, móvil real, Supabase.

## Fase 2 (pendiente, requiere migración, puerta 4.1)

`Resource.kind`, `Operator.displayName`, `Operator.resourceId`, `ResourceService`, `Resource.workingHours`,
`ResourceTimeOff`, ficha `/team/[id]` y plantilla unificada. Detalle en la propuesta.
