# Hito 20a — CRM integrado: propuesta de alcance (pendiente de validación)

Estado: **aprobada por Juan el 2026-10-01** (decisiones §6: sí a las cuatro). Fase 1 completa en el PR #3: parte A (ficha, KPIs, segmentos, listado) y parte B (notas, etiquetas, CSV) con la migración de §3, aprobada por Juan el 2026-10-01. Ajuste: los `DELETE` responden `200 { id }` en vez de `204` para encajar con el cliente HTTP de `apps/web`.
Fecha: 2026-10-01.

## 0. Qué hay hoy (verificado en el código)

| Pieza | Estado actual | Archivo |
|---|---|---|
| Modelo `User` | `name`, `phoneNumber` (único por tenant), `email?`, `createdAt`. Sin notas, etiquetas, consentimiento ni `updatedAt` | `prisma/schema.prisma` |
| API de clientes | `POST/GET/GET :id/PATCH :id /api/users`, ambos roles, sin borrado, sin búsqueda ni paginación | `apps/api/src/routes/user.routes.ts` |
| Pantalla `/clients` | Tabla con avatar, nombre, teléfono y botón Editar. Sin ficha de detalle | `apps/web/app/(dashboard)/clients/page.tsx` |
| Nombre por reserva | `Booking.contactName` (el nombre que escribió el cliente en el portal) | `prisma/schema.prisma` |
| Métricas de cliente | Ya existen **agregadas** en Finanzas: recurrencia (≥2 `COMPLETED` en ventana de 90 días) y alertas de churn por cliente | `apps/api/src/validation/finance-analytics.rules.ts`, `16d` §3-4 |
| No-show | No existe como estado. `BookingStatus` = `PENDING/CONFIRMED/CANCELLED/COMPLETED` | `prisma/schema.prisma` |

Conclusión: hoy hay una agenda de contactos, no un CRM. Los datos para un CRM útil ya están en `Booking`; falta exponerlos por cliente y añadir la capa manual (notas, etiquetas).

## 1. Objetivo

Que el negocio, al abrir un cliente, sepa en 5 segundos: quién es, cuánto viene, cuánto gasta, qué suele pedir, si está en riesgo de no volver y qué ha apuntado el equipo sobre él. Y que pueda filtrar su base de clientes por esos criterios.

Fuera de objetivo: pipeline de ventas/leads, oportunidades, presupuestos. No encajan en un negocio de servicios con reserva.

## 2. Fase 1 (MVP CRM) — propuesta para implementar ya

### 2.1 Ficha de cliente `/clients/[id]`
- **Cabecera:** nombre, teléfono, email, cliente desde, etiquetas, segmento automático, botón "Nueva reserva" (abre el diálogo de reserva con el cliente preseleccionado).
- **KPIs derivados de `Booking`** (sin columnas nuevas):
  - Nº de reservas por estado; primera y última visita (`COMPLETED`); próxima reserva (`PENDING/CONFIRMED` futura).
  - Gasto total y ticket medio (suma de `Service.price` de `COMPLETED`, en `Tenant.currencyCode`).
  - Frecuencia media entre visitas (días).
  - Servicio y `Resource` más reservados.
  - Tasa de cancelación (`CANCELLED` / total).
- **Historial:** línea temporal de reservas con servicio, recurso, estado y el `contactName` usado si difiere del nombre del cliente.
- **Notas internas:** texto libre, autor (`Operator`) y fecha. Nunca visibles para el cliente final.

### 2.2 Listado `/clients` mejorado
- Búsqueda por nombre, teléfono o email (server-side, `ILIKE`).
- Filtros: etiqueta y segmento.
- Columnas nuevas: última visita, nº de visitas, gasto total, segmento.
- Orden por cualquiera de esas columnas y paginación server-side (preparado para miles de clientes por tenant).

### 2.3 Segmentos automáticos (calculados, sin esquema)
Reutilizan las definiciones ya aprobadas en `16d` para que Finanzas y CRM digan lo mismo. Ventana por defecto 90 días.

| Segmento | Regla |
|---|---|
| Nuevo | Primera `COMPLETED` dentro de la ventana |
| Recurrente | ≥2 `COMPLETED` en días distintos dentro de la ventana |
| VIP | Top 10 % por gasto `COMPLETED` en los últimos 12 meses (mínimo 2 visitas) |
| En riesgo | Alerta amarilla de churn de `16d` §4.1 |
| Perdido | Alerta roja de churn de `16d` §4.1 |
| Sin visita | Solo reservas `PENDING`/`CANCELLED`, ninguna `COMPLETED` |

Un cliente tiene un segmento principal (prioridad: Perdido > En riesgo > VIP > Recurrente > Nuevo > Ocasional > Sin visita).

Ajustes al implementar:
- **Ocasional** (nuevo): ha venido alguna vez pero no encaja en Nuevo, Recurrente ni En riesgo (p. ej. una visita hace 120 días). Sin él, ese cliente no tendría segmento.
- Un cliente con una reserva futura `PENDING`/`CONFIRMED` nunca sale como En riesgo o Perdido. Finanzas aplica la misma excepción desde su PR #1.
- VIP queda vacío si hay menos de 10 clientes con ≥2 visitas en 12 meses (un "top 10 %" de 3 personas no es un segmento).

### 2.4 Etiquetas manuales
- Catálogo por tenant (nombre + color tomado de una paleta de tokens del tema, nada hardcodeado).
- Asignar/quitar etiquetas desde la ficha y desde el listado.

### 2.5 Exportar CSV
- Exportación del listado filtrado (nombre, teléfono, email, KPIs, etiquetas). Sirve para portabilidad RGPD (art. 20) y para que el negocio no sienta su base de clientes "secuestrada".
- Sin dependencias nuevas (CSV generado a mano con escape correcto).

### 2.6 Arquitectura
- Nuevo módulo `crm` en `apps/api` con la separación habitual: `crm.routes.ts` → `crm.controller.ts` → `crm.service.ts` → `crm.repository.ts`, reglas puras en `validation/crm.rules.ts` con tests.
- **Una sola definición de recurrencia/churn:** `validation/crm.rules.ts` importa la ventana y los multiplicadores de `finance-analytics.rules.ts` en vez de extraer un módulo nuevo, para no tocar el código de Finanzas mientras otra línea trabaja en él. El CRM es dueño del modelo de cliente.
- `GET /api/users` **no cambia de contrato** (lo usan el dashboard y el diálogo de reservas). El listado enriquecido va en un endpoint nuevo.
- Tipos en `packages/types` y `apps/web/types`.

### 2.7 Endpoints nuevos (todos autenticados con `authenticate` + `authorize`; ninguno público)
| Método y ruta | Rol |
|---|---|
| `GET /api/crm/users?search&tagId&segment&sort&page&pageSize` | ADMIN, STAFF |
| `GET /api/crm/users/:id` (ficha + KPIs + historial) | ADMIN, STAFF |
| `GET/POST /api/crm/users/:id/notes`, `DELETE /api/crm/notes/:noteId` | ADMIN, STAFF (borrar: autor o ADMIN) |
| `GET/POST/PATCH/DELETE /api/crm/tags` | Leer: ambos. Gestionar catálogo: ADMIN |
| `PUT/DELETE /api/crm/users/:id/tags/:tagId` | ADMIN, STAFF |
| `GET /api/crm/users/export.csv` | ADMIN |

## 3. Cambios de esquema que requiere la Fase 1 (gate 4.1, todos aditivos)

```prisma
model UserNote {
  id         String   @id @default(uuid())
  tenantId   String
  userId     String
  operatorId String
  body       String   // máx. 2000 caracteres, validado en servicio
  createdAt  DateTime @default(now())
  @@index([tenantId, userId, createdAt])
}

model Tag {
  id       String @id @default(uuid())
  tenantId String
  name     String
  colorKey String // clave de la paleta de tokens, no un hex
  @@unique([tenantId, name])
}

model UserTag {
  userId String
  tagId  String
  @@id([userId, tagId])
}
```
Más un índice `Booking @@index([tenantId, userId])` para que la ficha y el listado no recorran todas las reservas del tenant. Ningún dato existente se modifica ni se borra.

## 4. Fase 2 (después de la Fase 1; cada punto con su propia validación)

1. **Estado `NO_SHOW`** en `BookingStatus`. Es la señal de fiabilidad más útil para un CRM de reservas, pero toca transiciones de reserva, emails y Finanzas: se coordina con la línea de finanzas.
2. **Consentimiento de marketing** (`marketingConsent` + fecha + origen) capturado en el portal. Requisito legal previo a cualquier campaña; depende del texto de privacidad pendiente (`19e`).
3. **Campañas por segmento** (email vía Resend: "te echamos de menos" a En riesgo, etc.). Requiere Resend fuera de sandbox y el punto 2.
4. **Recordatorios automáticos** previos a la cita (reduce no-shows; `15a` lo marca como carencia frente a TuCalendi/Fresha).
5. **Registro de comunicaciones** en la ficha (emails enviados y su resultado).
6. **Fusión de duplicados** (mismo cliente con teléfonos en formatos distintos).
7. **Supresión RGPD** (anonimizar un cliente conservando las métricas agregadas).
8. **Conversaciones de WhatsApp** en la ficha, cuando exista el bot.

## 5. Estimación de tamaño de la Fase 1
- Backend: 1 migración aditiva, 1 módulo nuevo (~6 archivos), extracción de reglas compartidas, tests de reglas y de aislamiento por tenant.
- Frontend: página nueva `/clients/[id]`, rediseño de `/clients` (búsqueda, filtros, columnas), diálogos de nota y etiqueta, hook `useCrmUsers`.
- Sin dependencias npm nuevas. Sin cambios de autenticación. Sin endpoints públicos.
- Se entrega en un PR contra `main`, con `npm run verify` en verde.

Coordinación: el rediseño visual (línea 3) cambiará el aspecto del dashboard. La Fase 1 usa los componentes y tokens actuales (`DataTable`, shadcn, Moods) para que el rediseño los herede sin reescribir el CRM.

## 6. Decisiones que necesito de Juan

1. **Alcance de la Fase 1** tal como está en §2. Recomendación: sí.
2. **Notas visibles para STAFF.** Recomendación: ambos roles leen y escriben; borrar solo el autor o un ADMIN.
3. **Exportar CSV solo para ADMIN.** Recomendación: sí, porque es una extracción masiva de datos personales.
4. **`NO_SHOW` en Fase 2** y no en Fase 1. Recomendación: Fase 2, para no mezclar el CRM con cambios en el flujo de reservas y emails.

## 7. Aprobaciones que pediré al empezar (formato CLAUDE.md §4)

- **[Acción]** Migración aditiva: tablas `UserNote`, `Tag`, `UserTag` e índice `Booking(tenantId, userId)`.
  **[Archivos]** `prisma/schema.prisma`, `prisma/migrations/<fecha>_crm_fase1/migration.sql`.
  **[Riesgo]** Bajo: solo crea tablas e índice, no modifica ni borra filas. En producción el índice sobre `Booking` bloquea escrituras durante su creación; hoy no hay producción, así que el impacto es nulo.
- Endpoints nuevos: todos detrás de `authenticate`, ninguno público, así que no activan la gate 4.4. Lo dejo explícito por si Juan considera que sí.
- Sin gate 4.2 (dependencias) ni 4.3 (auth).
