# Hito 23b — Fichas públicas de servicio, equipo y producto en la landing

Pedido por Juan el 2026-10-03: mostrar en la landing productos, servicios y personal, cada uno con su ficha
detallada. Gate 4.4 (endpoint público de productos) aprobado por Juan el 2026-10-03.

## Qué hay
- `/{slug}/servicios/{id}`: foto (`Service.imageUrl`), descripción (`Service.description`; si falta, la escrita
  en el editor de la landing), duración, precio, quién lo hace, otros servicios y "Reservar este servicio"
  (`/reservar?servicio=`).
- `/{slug}/equipo/{id}`: foto, cargo y presentación (`teamProfiles[].bio`, nuevo, opcional), servicios que hace,
  su horario (`workingHours` o el del negocio) y el resto del equipo.
- `/{slug}/productos/{id}` y la sección "Productos" de la landing (id `products`, tras `services`): foto,
  descripción y precio. Escaparate: no hay compra online.
- Las tres solo existen con la landing publicada; un id desconocido o inactivo da `404`. Un fallo al cargar la
  lista da la página de error, no un `404`.

## API
- Nuevo `GET /api/public/tenants/:slug/products` (`public-product.controller.ts`): solo productos activos, solo
  id, nombre, descripción, precio y foto. Nunca ventas ni cifras. Mismo `resolvePublicTenant` que el resto.
- `GET /api/public/tenants/:slug/services` añade `description` e `imageUrl`.
- Sin migración propia: usa la de Hito 23a (`20261003140000_products`). Las landings guardadas ganan la sección
  `products` al leerse (`upgradeStoredLanding`).

## Web
- Marco común en `components/public/landing/landing-chrome.tsx` (navegación, pie, barra móvil); fichas en
  `landing-detail.tsx`, que reutilizan las secciones de la landing con otro título.

## Verificación
- `npm run verify`: 624 tests.
- Navegador (Chromium, API simulada, sin Postgres): Contemporáneo y Editorial a 1280 y 390 px, sin scroll
  horizontal ni errores; enlaces de la landing a las 3 fichas; `404` con id desconocido.
- No verificado: API real contra Postgres, Safari/Firefox, lector de pantalla.
