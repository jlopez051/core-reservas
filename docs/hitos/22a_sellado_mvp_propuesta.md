# Hito 22a — Sellado del MVP: privacidad, gestión de reserva y disponibilidad real (propuesta)

**Origen:** estudio de estado del 2026-10-02 (bloqueantes B4, B6 y B7). Juan pidió hacer las tres piezas sin coste antes de buscar clientes piloto.
**Estado:** propuesta. No hay código escrito. Sin migraciones y sin dependencias nuevas.

## 1. Aviso de privacidad en el portal (B4)

**Problema:** el formulario de reserva recoge nombre, teléfono y email sin informar del tratamiento (RGPD art. 13).

**Propuesta:**
- Texto corto bajo el botón de enviar del formulario: quién es el responsable (el negocio), para qué se usan los datos (gestionar la reserva y avisarte de ella), cuánto tiempo se guardan, cómo ejercer los derechos y un enlace a la política completa.
- Página `/{slug}/privacidad` generada a partir de los datos del negocio, con Core Reservas como encargado del tratamiento y la lista de subencargados (Supabase, Resend, hosting).
- Datos legales del negocio (razón social, NIF, email de contacto, dirección) en `Tenant.configJson.legal`, editables en Ajustes. Mientras falten, el aviso usa el nombre comercial y el email del negocio.
- El texto lleva la marca interna "plantilla pendiente de revisión legal" en el código; la revisión por un abogado sigue pendiente (B5).

**Gates:** ninguno. Es copy y una página de solo lectura que reutiliza `GET /api/public/tenants/:slug`; `configJson` ya existe y se edita con la ruta de ajustes actual.

## 2. Enlace para ver y cancelar la reserva (B7)

**Problema:** el cliente no puede consultar el estado de su reserva ni cancelarla sin llamar al negocio.

**Propuesta:**
- Al crear una reserva pública se genera un enlace `/{slug}/reserva/{token}`. El token es `bookingId + caducidad + firma HMAC-SHA256` con un secreto nuevo (`BOOKING_LINK_SECRET`). No se guarda en base de datos, así que **no hay migración**. Caduca 7 días después de la hora de la cita.
- El enlace aparece en el paso 4 del portal (para quien no deja email) y en todos los emails al cliente (pendiente, confirmada, cancelada).
- La página muestra el negocio, el servicio, el recurso, la fecha y hora y el estado. No muestra teléfono ni email.
- Botón "Cancelar reserva" si el estado es PENDIENTE o CONFIRMADA y faltan más de 24 h para la cita (valor por defecto; configurable más adelante en `configJson`). Si falta menos, se muestra el teléfono del negocio.
- La cancelación usa la máquina de estados actual (`PENDING/CONFIRMED → CANCELLED`) y avisa por email al negocio y al cliente. Se registra en `UserCommunication`.
- Cambiar de hora queda fuera: el cliente cancela y reserva de nuevo.

**Nuevos endpoints públicos (gate 4.4):**
- `GET /api/public/bookings/:token`
- `POST /api/public/bookings/:token/cancel`

Ambos con el limitador por IP existente. Token inválido, caducado o de otra reserva: el mismo 404.

**Seguridad (gate 4.3):** mecanismo nuevo de enlace firmado. Comparación en tiempo constante (`crypto.timingSafeEqual`), secreto obligatorio y con entropía mínima en producción (igual que `JWT_SECRET`), el token nunca se escribe en logs.

## 3. Disponibilidad real en el portal (B6)

**Problema:** los huecos se calculan en el navegador solo con el horario de apertura. El portal ofrece horas ya ocupadas y el cliente se entera al enviar (409).

**Propuesta:**
- `GET /api/public/tenants/:slug/availability?serviceId=&date=YYYY-MM-DD[&resourceId=]` devuelve, por recurso, las horas de inicio libres de ese día.
- Cálculo en el servidor: horario del negocio, y desde la Fase 2 de recursos (hilo "Vistas de recursos y staff", en curso) también horario por recurso, ausencias y qué recursos hacen cada servicio, menos las reservas PENDIENTE y CONFIRMADA. Respeta el tope de antelación.
- No devuelve ningún dato de las reservas existentes, solo horas libres.
- El selector de hora del portal pasa a usar este endpoint. Si la llamada falla, muestra el error de carga en lugar de huecos falsos.
- La autoconfirmación de reservas queda fuera de este hito.

**Nuevo endpoint público (gate 4.4):** el de arriba, con el limitador por IP existente.

**Orden:** esta pieza se hace **después** de que se fusione la Fase 2 de recursos, porque reutiliza sus reglas de disponibilidad y toca el mismo selector del portal. Hacerla antes duplicaría reglas y daría conflictos.

## 4. Orden de entrega

1. PR A: aviso de privacidad + enlace de gestión (puede empezar ya).
2. PR B: disponibilidad real (cuando la Fase 2 de recursos esté en `main`).

Cada PR con typecheck, lint, tests, builds y prueba en navegador antes de pedir merge.
