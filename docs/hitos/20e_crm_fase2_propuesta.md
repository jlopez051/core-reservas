# Hito 20e: CRM Fase 2, propuesta (pendiente de validación)

Estado: **validada por Juan el 2026-10-02** (sí a las cuatro decisiones de §4). Migración de la Fase 2A aprobada (gate 4.1, "Aprobado" el 2026-10-02) e implementada (§6). La Fase 2B sigue bloqueada por Resend en sandbox. Fecha: 2026-10-02. La Fase 1 está fusionada en `main` (PR #3, `20a`).

## 0. Punto de partida

- El CRM ya tiene ficha, KPIs, segmentos, notas, etiquetas y CSV (`20a`).
- Los emails al cliente final salen por Resend, que **sigue en sandbox**: hoy no llegan de forma fiable a terceros (`19f`, `14b`).
- Faltan los textos legales de privacidad y retención de datos (`19e`).
- No hay ningún proceso programado (cron) en `apps/api`.

Estas tres limitaciones deciden el orden de la propuesta.

## 1. Fase 2A: sin dependencias externas (recomendada ya)

| # | Pieza | Qué hace | Cambios |
|---|---|---|---|
| A1 | **Estado "No presentado"** (`NO_SHOW`) | El negocio marca una reserva `CONFIRMED` ya pasada como "No presentado". La ficha muestra el nº de ausencias y la tasa, y aparece un aviso "Poco fiable" con 2 o más ausencias en 12 meses. No se envía email. Finanzas lo trata como ingreso no realizado. | Migración: valor nuevo en el enum `BookingStatus` (gate 4.1). Transición `CONFIRMED -> NO_SHOW` solo si `startTime` ya pasó. Toca booking, Finanzas y la agenda. |
| A2 | **Registro de comunicaciones** | La ficha muestra qué emails se enviaron al cliente (confirmación, rechazo, cancelación), cuándo y si Resend los aceptó. Sin el cuerpo del email ni la dirección completa. | Migración: tabla `UserCommunication` (gate 4.1). `notification.service.ts` escribe una fila por envío. |
| A3 | **Consentimiento de marketing** | Casilla opcional, desmarcada por defecto, en el paso 3 del portal: "Quiero recibir novedades de {negocio}". Se guarda si acepta, cuándo y desde dónde. La ficha y el CSV lo muestran. Es requisito previo a cualquier campaña (RGPD y LSSI). | Migración: 3 columnas en `User` (gate 4.1). Campo opcional nuevo en el body del POST público existente (no es un endpoint nuevo). El texto de la casilla necesita tu visto bueno legal. |
| A4 | **Supresión RGPD** | Botón "Eliminar datos personales" en la ficha, solo para admin y con confirmación escrita. Sustituye nombre, teléfono y email por valores anónimos, borra notas y etiquetas, y conserva las reservas para que las métricas no cambien. | Sin migración. Endpoint autenticado nuevo. Borrado de datos, así que cada ejecución en producción es irreversible (gate 4.1 por diseño: lo aprueba el admin desde la UI). |

## 2. Fase 2B: cuando Resend salga de sandbox

| # | Pieza | Qué hace | Bloqueo |
|---|---|---|---|
| B1 | **Recordatorio previo a la cita** | Email automático 24 h antes a reservas `CONFIRMED` con email. Es la palanca conocida contra las ausencias que `15a` marca como carencia frente a TuCalendi y Fresha. | Dominio verificado en Resend. Proceso programado dentro de `apps/api`, sin dependencia nueva (`setInterval` con bloqueo en Postgres para no duplicar envíos). |
| B2 | **Campañas por segmento** | Envío de un email a un segmento o etiqueta (p. ej. "te echamos de menos" a En riesgo), solo a clientes con consentimiento (A3), con enlace de baja y límite de envíos por día. | A3 y Resend fuera de sandbox. Enlace de baja = endpoint público nuevo (gate 4.4). |

## 3. Fuera de la Fase 2

- **Fusión de duplicados:** con el teléfono como identificador único por tenant, los duplicados reales son raros hasta que haya datos de un piloto. Se revisa después.
- **Conversaciones de WhatsApp en la ficha:** depende del bot, que no existe.

## 4. Decisiones que necesito de Juan

1. **Empezar por la Fase 2A completa (A1-A4).** Recomendación: sí. Va en un PR, con una sola migración aditiva que te presentaré con el formato de la gate 4.1.
2. **Umbral de "Poco fiable":** 2 ausencias en 12 meses. Recomendación: sí. Es configurable más adelante.
3. **Texto de la casilla de consentimiento:** propongo "Quiero recibir novedades y ofertas de {negocio} por email. Puedes darte de baja cuando quieras." Recomendación: aprobarlo como borrador y revisarlo con los textos legales de `19e`.
4. **Supresión RGPD solo para admin.** Recomendación: sí.

## 5. Migración de la Fase 2A (gate 4.1, aprobada el 2026-10-02)

`prisma/migrations/20261002010000_crm_fase2a/migration.sql`, toda aditiva:

- `BookingStatus` gana `NO_SHOW` (A1).
- `User` gana `marketingConsent` (`false` por defecto), `marketingConsentAt`, `marketingConsentSource` (A3) y
  `anonymizedAt` (A4). Ajuste frente a §1: A4 añade esta columna para marcar la ficha como "datos eliminados" e
  impedir una segunda supresión; sin ella habría que deducirlo del nombre anónimo.
- Tabla `UserCommunication` con los enums `CommunicationChannel`, `CommunicationKind` y `CommunicationStatus` (A2).
  Sin cuerpo del email ni dirección.
- `ENABLE ROW LEVEL SECURITY` en `UserCommunication` y, de paso, en `UserNote`, `Tag` y `UserTag`: la migración de
  la Fase 1 no lo activaba y el advisor de Supabase lo habría señalado.

SQL exacto que se añadirá (generado con `prisma migrate diff` desde el `schema.prisma` actualizado):

```sql
-- CreateEnum
CREATE TYPE "CommunicationChannel" AS ENUM ('EMAIL');

-- CreateEnum
CREATE TYPE "CommunicationKind" AS ENUM ('BOOKING_CONFIRMED', 'BOOKING_REJECTED', 'BOOKING_CANCELLED_AFTER_CONFIRMED');

-- CreateEnum
CREATE TYPE "CommunicationStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED_NO_EMAIL');

-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'NO_SHOW';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "marketingConsentAt" TIMESTAMP(3),
ADD COLUMN     "marketingConsentSource" TEXT;

-- CreateTable
CREATE TABLE "UserCommunication" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "channel" "CommunicationChannel" NOT NULL DEFAULT 'EMAIL',
    "kind" "CommunicationKind" NOT NULL,
    "status" "CommunicationStatus" NOT NULL,
    "providerMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCommunication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserCommunication_tenantId_userId_createdAt_idx" ON "UserCommunication"("tenantId", "userId", "createdAt");

-- AddForeignKey
ALTER TABLE "UserCommunication" ADD CONSTRAINT "UserCommunication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCommunication" ADD CONSTRAINT "UserCommunication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Supabase: RLS sin políticas (la app entra con el rol postgres, que tiene BYPASSRLS).
-- Incluye las tablas de la Fase 1 del CRM, cuya migración no lo activaba.
ALTER TABLE "UserCommunication" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserTag" ENABLE ROW LEVEL SECURITY;
```

Comprobado en una base local vacía y desechable: las 10 migraciones se aplican en orden y el resultado coincide
con `schema.prisma` (`migrate diff --exit-code` = 0). No se ha aplicado a Supabase; entra con
`prisma migrate deploy` en el próximo despliegue.

## 6. Implementación de la Fase 2A

Detalle técnico en `docs/architecture.md` ("CRM integrado, Fase 2A"), `apps/api/CLAUDE.md` y `apps/web/CLAUDE.md`.

Ajustes frente a §1:
- **A1:** el botón "No presentado" solo aparece en reservas confirmadas cuya hora ya pasó; la API lo vuelve a
  comprobar (`400`). En la ocupación de Finanzas una ausencia cuenta como hueco ocupado (el recurso estuvo bloqueado).
- **A3:** la casilla solo aparece si el cliente escribe un email (sin email no hay a quién enviar). El panel puede
  retirar el consentimiento pero nunca darlo. Riesgo conocido para la Fase 2B: el portal no verifica el teléfono, así
  que alguien que conozca el número de otra persona podría marcar la casilla en su nombre; los emails irán siempre a
  la dirección ya guardada y con enlace de baja, y conviene valorar doble confirmación por email antes de la primera
  campaña.
- **A4:** además de lo previsto, borra `Booking.contactName` (es un nombre real) y bloquea con `409` cualquier
  escritura posterior de datos personales sobre ese cliente.

Verificación (Postgres local desechable, API y panel reales, Chromium):
- `NO_SHOW`: `400` antes de la hora de inicio, `200` después, `409` al intentar salir de `NO_SHOW`; ficha con 2
  ausencias = "Poco fiable"; ningún email enviado.
- Comunicaciones: confirmación y cancelación de un cliente con email registradas como `FAILED` (la clave de Resend
  de prueba no es válida) y rechazo de un cliente sin email como `SKIPPED_NO_EMAIL`. El caso `SENT` queda pendiente
  de una clave real.
- Consentimiento: reserva pública con la casilla marcada guarda `PUBLIC_PORTAL`; sin marcar no cambia nada; un valor
  no booleano da `400`; "Retirar" desde el panel lo deja en `false` con origen `DASHBOARD`.
- Supresión: `403` para personal, `400` con confirmación incorrecta, `200` para admin, `409` la segunda vez; notas,
  etiquetas y `contactName` borrados, 7 reservas conservadas, KPIs iguales; búsqueda por el teléfono de relleno = 0.
- Sin PII en el log de la API durante las pruebas.
