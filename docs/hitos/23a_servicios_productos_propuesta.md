# Ficha de servicio y productos (Hito 23a) — propuesta

## 1. Ficha de servicio `/services/[id]` (sin migración, empiezo ya)
Mismo patrón que la ficha de recurso (PR #9):
- Cabecera: nombre, duración, precio, alta, estado.
- Cifras últimas 4 semanas frente a las 4 anteriores: ingresos, reservas completadas, ticket medio, no presentados, clientes distintos, % que repiten.
- Tendencia de ingresos por mes (12 meses).
- Quién lo presta (recursos y su peso), mejores clientes (enlace a la ficha CRM), próximas reservas e historial.
- El nombre en la tabla de `/services` pasa a ser enlace a la ficha.
- Endpoint nuevo autenticado `GET /api/services/:id/insights` (no público).

## 2. Productos (necesita migración, espera "Aprobado")
Modelo:
- `Product`: nombre, descripción, precio, foto por URL (como las imágenes del portal), activo/desactivado (borrado suave, igual que servicios).
- `ProductSale`: producto, cantidad, precio unitario congelado al vender, fecha, cliente opcional (CRM), reserva opcional, anulada (`voidedAt`, nunca se borra la fila).

Cómo entran las ventas: se registran desde el panel ("Registrar venta"), sueltas o ligadas a una reserva/cliente. Recomendado frente a "solo como extra de una reserva" porque cubre las dos situaciones.

Pantallas:
- `/products`: tarjetas con foto, precio, unidades e ingresos del mes; "Nuevo producto" y "Registrar venta" (solo admin; staff puede registrar venta).
- `/products/[id]`: ficha con foto grande, descripción, cifras 4 semanas vs 4 anteriores (ingresos, unidades, ticket, clientes), tendencia mensual, mejores clientes e historial de ventas con anular.

Finanzas:
- Nueva sección "Productos": ingresos y unidades del mes, peso de productos sobre el total, ranking de productos.
- Tendencia mensual/semanal con ingresos de servicios y productos por separado.
- Previsión del mes y objetivo: siguen solo con servicios (se basan en reservas futuras) y se rotula así.
- CSV para la gestoría: añade las ventas de producto con columna "Tipo".

Fuera de este hito (lo propongo después si interesa): stock/inventario, productos en la landing y el portal (sería endpoint público, gate 4.4), cobro online.

## Gate 4.1 — solicitud de aprobación
- [Acción propuesta] Migración aditiva `2026100313xxxx_products`: crea tablas `Product` y `ProductSale` con RLS activado; añade a `Service` dos columnas opcionales `description` y `imageUrl` para que la ficha de servicio tenga lo mismo que la de producto. No toca ni borra datos existentes. Solo en local; en Supabase entra con el próximo `prisma migrate deploy`.
- [Archivos afectados] `prisma/schema.prisma`, `prisma/migrations/<nueva>/migration.sql`.
- [Riesgo potencial] Bajo: solo añade tablas y columnas nulas. Revertir = borrar las tablas nuevas y las 2 columnas.

## Cierre (2026-10-03)

Juan respondió "Aprobado" a la gate 4.1. Implementado tal como se propuso, con estas concreciones:
- Las tarjetas de `/products` muestran unidades e ingresos del mes en curso; la ficha y Finanzas usan 4 semanas frente a 4.
- Anular una venta es solo de administradores; registrarla, de ambos roles. Sin descuentos: se cobra el precio actual.
- Verificación: Postgres 16 local de usar y tirar con todas las migraciones, 1 tenant, 4 servicios, ~400 reservas, 5
  productos y 220 ventas; capturas en la carpeta `productos/capturas` del proyecto. Las fotos externas no se pueden
  descargar desde el entorno de pruebas: las capturas usan una imagen sustituta para ese dominio.
