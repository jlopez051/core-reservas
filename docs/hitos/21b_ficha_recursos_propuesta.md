# Ficha de recurso y de staff — propuesta (2026-10-02)

## Punto de partida (verificado en el código)

- `Resource` solo tiene `name` e `isActive` (`prisma/schema.prisma`). No sabe qué servicios presta, no tiene horario propio ni ausencias, ni distingue persona de sala.
- `Operator` es una cuenta de acceso al panel (email, contraseña, rol `TENANT_ADMIN`/`TENANT_STAFF`). No tiene nombre ni relación con `Resource`.
- Consecuencia: hoy "staff" está partido en dos. La peluquera Ana que atiende citas es un `Resource`; si además entra al panel, es un `Operator` aparte sin vínculo.
- Finanzas ya calcula ocupación e ingresos por recurso en `apps/api/src/validation/finance-insights.rules.ts` (`computeOccupancy().byResource`). La ficha reutiliza esas reglas, no inventa otras.
- Limitación actual de esas reglas: la ocupación supone que cada recurso está disponible todo el horario del negocio. Una persona a media jornada aparece con ocupación baja aunque esté llena.

## Modelo recomendado (no crear una entidad "Staff" nueva)

- **`Resource` sigue siendo lo que se reserva** (persona o espacio). Se le añade `kind` (`PERSON` | `SPACE`).
- **`Operator` sigue siendo la cuenta de acceso.** Se le añade `displayName` y un `resourceId` opcional y único: "esta cuenta es esta persona reservable".
- **Plantilla de staff** = recursos `PERSON` + cuentas de acceso, vistos juntos. Una recepcionista sin agenda es solo cuenta; un profesional sin acceso al panel es solo recurso; quien tiene ambas cosas aparece una vez.
- Descartado: un modelo `Staff` independiente. Duplicaría nombre, estado y agenda con `Resource`, y las reservas tendrían que apuntar a dos sitios.

## Qué ve el negocio en la ficha de un recurso (`/resources/[id]`)

1. **Cabecera:** nombre, tipo (persona/espacio), estado, cuenta vinculada si la hay, acciones (editar, desactivar).
2. **KPIs de los últimos 30 días, con comparación con los 30 anteriores:** ocupación, ingresos realizados (`COMPLETED`), ticket medio, reservas completadas, tasa de no presentados, clientes únicos y % recurrentes.
3. **Agenda:** próximas reservas de 7 días y huecos libres de la semana por día.
4. **Servicios que presta:** reservas e ingresos por servicio (mix). En Fase 1 se deduce del historial; en Fase 2 es una lista configurada.
5. **Ocupación por día de la semana** (barras) para ver qué días sobran o faltan manos.
6. **Clientes principales:** top 5 por visitas, enlazando a la ficha de cliente del CRM (no la toco, solo enlazo).
7. **Historial** de reservas paginado y filtrable por estado.

## Qué ve en la ficha de un miembro del staff (`/team/[id]`)

- Datos de la cuenta: nombre, rol, estado, fecha de alta.
- Si está vinculado a un recurso: el mismo bloque de métricas y agenda que la ficha del recurso (un componente, dos sitios).
- Actividad en el panel: notas de CRM escritas. No hay más que medir hoy, porque las reservas no guardan quién las creó o confirmó.

## Listados

- `/resources` pasa de tarjetas sin datos a una tabla con ocupación 30 días, ingresos 30 días y próxima reserva por fila, con filtro Personas/Espacios (Fase 2).
- `/team` muestra la plantilla unificada: nombre, rol, recurso vinculado, estado.

## Fases

**Fase 1, sin tocar el esquema.** Endpoint autenticado `GET /api/resources/:id/insights` (no público, no activa la puerta 4.4), reglas puras con tests reutilizando `finance-insights.rules.ts`, ficha `/resources/[id]` y tabla de `/resources` con métricas. Sin dependencias nuevas.

**Fase 2, requiere migración (puerta 4.1).**
- `Resource.kind`, `Operator.displayName`, `Operator.resourceId` (opcional, único).
- `ResourceService`: qué servicios presta cada recurso. Cambia el flujo de reserva público: al elegir servicio solo se ofrecen los recursos que lo prestan.
- `Resource.workingHours Json?`: horario propio; si es nulo, se usa el del negocio. Corrige la ocupación de las medias jornadas.
- `ResourceTimeOff` (desde, hasta, motivo): vacaciones y bajas. Bloquea huecos en la reserva y se descuenta de la ocupación.
- Ficha `/team/[id]` y plantilla unificada.

## Coordinación

- El hilo "Rediseño visual con Moods" es dueño del shell, la barra lateral y los componentes compartidos (contrato en `docs/hitos/21a_rediseno_shell_propuesta.md` §6, rama `claude/rediseno-moods-xnxm3o`). Las fichas se maquetan con `EntityHeader` (cabecera), `StatRow`/`StatTile` (KPIs con `delta`), `Section` (agenda, servicios, clientes, historial) y `TabNav` (Resumen, Reservas, Agenda), importados de `apps/web/components/dashboard/primitives/`. Solo tokens (`bg-card`, `text-ink`, `text-ink-muted`, `border-border`, `.mood-heading`, `.mood-figure`), sin colores ni fuentes propios.
- La ficha de cliente es del hilo de CRM. Aquí solo hay enlaces hacia ella.
