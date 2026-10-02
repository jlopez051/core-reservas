# Hito 21c — Recursos y plantilla, Fase 2

Aprobado por Juan el 2026-10-02 (migración §4.1: «aprobado»). Rama `claude/vistas-recursos-staff-sxgpja`.

## Qué cambia para el negocio

- Cada recurso tiene **tipo** (Persona / Espacio o equipo), **horario propio** opcional, **servicios que presta**
  (vacío = todos) y **ausencias** (vacaciones, bajas, mantenimiento).
- Una reserva fuera del horario del recurso, en una ausencia o con un servicio que no presta se **rechaza** en el
  panel y en la web pública. El horario del negocio sigue siendo solo una regla del portal (el panel avisa).
- Las reservas que ya existían dentro de una ausencia **no se cancelan**: al crear la ausencia el panel dice cuántas hay.
- La web pública solo ofrece los recursos que prestan el servicio elegido, con su horario. Las ausencias no se publican:
  si alguien elige una hora dentro de una, recibe «Esa hora no está disponible» al enviar.
- Ocupación y huecos de la ficha se calculan sobre el horario del recurso (negocio ∩ propio) menos sus ausencias.
  El panel de Finanzas sigue usando el horario del negocio para todos los recursos.
- `/team` es la plantilla unificada: nombre visible, rol, agenda vinculada y «Personas sin cuenta». `/team/[id]` es la
  ficha de la persona: nombre visible, agenda vinculada, notas de CRM escritas y, si tiene agenda, el mismo bloque de
  métricas que la ficha del recurso.

## Modelo (migración `20261002120000_resource_fase2`, solo aditiva)

- `Resource.kind ResourceKind @default(PERSON)`, `Resource.workingHours Json?` (misma forma que `Tenant.businessHours`;
  `NULL` = horario del negocio).
- `ResourceService (resourceId, serviceId)`, PK compuesta, borrado en cascada con el recurso o el servicio.
- `ResourceTimeOff (id, tenantId, resourceId, startTime, endTime, reason?, createdAt)`, índice `(resourceId, startTime)`.
- `Operator.displayName String?`, `Operator.resourceId String? @unique` (`ON DELETE SET NULL`).
- RLS activado en las dos tablas nuevas (sin políticas, como el resto). En Supabase entra con `prisma migrate deploy`.

## API (todo autenticado; ningún endpoint público nuevo)

- `PATCH /api/resources/:id` acepta `kind`, `workingHours` (o `null`) y `serviceIds` (reemplaza la lista; `[]` = todos;
  cada id debe ser un servicio del negocio). `POST` acepta `kind`. Las respuestas de recursos incluyen `serviceIds`.
- `GET|POST /api/resources/:id/time-off`, `DELETE /api/resources/:id/time-off/:timeOffId` (lectura ambos roles,
  escritura `TENANT_ADMIN`). Máximo un año por ausencia, motivo de 120 caracteres como máximo.
- `PATCH /api/operators/:id` acepta `displayName` y `resourceId` (`409` si el recurso ya está vinculado a otra cuenta).
  `GET /api/operators/:id/activity`: notas de CRM escritas (total, 28 días, última).
- `GET /api/public/tenants/:slug/resources` gana `serviceIds` (`null` = todos) y `workingHours` (ya intersectado con el
  del negocio; `null` = el del negocio).
- `createBooking` (panel y portal): `409 SERVICE_NOT_OFFERED`, `409 RESOURCE_UNAVAILABLE` (fuera de horario propio, o
  ausencia; esta última se lee dentro de la transacción, tras el bloqueo por recurso).
- Reglas puras: `validation/resource-availability.rules.ts` (+ tests). Ocupación y huecos:
  `validation/resource-insights.rules.ts` recibe un `ResourceSchedule`.

## Web

- Ficha `/resources/[id]`: bloque «Disponibilidad» con diálogos «Horario y servicios» y «Añadir ausencia» (fechas en la
  zona del negocio, `lib/time-off.ts`). Métricas en `resources/[id]/resource-metrics.tsx`, compartido con `/team/[id]`.
- `/resources`: filtro Todos / Personas / Espacios cuando hay de los dos tipos.
- Portal: `lib/public-resources.ts`; `use-booking-funnel.ts` filtra recursos por servicio; `step2-schedule.tsx` usa el
  horario del recurso para la rejilla y los días. Copys nuevos `RESOURCE_UNAVAILABLE` y `SERVICE_NOT_OFFERED` y el
  cambio en `step2.honestyNote`, sin firma de Marketing.

## Fuera de alcance

- Las reservas no guardan qué cuenta las creó o confirmó: la actividad por persona se limita a notas de CRM.
- El panel de Finanzas no usa horarios por recurso.
- La web pública no marca de antemano los días u horas en ausencia (decisión: no publicar ausencias).
