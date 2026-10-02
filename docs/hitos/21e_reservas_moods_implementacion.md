# Hito 21e — Página de reservas en Contemporáneo y Artesanal: implementación

Propuesta aprobada: `21e_reservas_moods_propuesta.md` (Juan, 2026-10-02, "Aprobado a").
Sin migraciones, dependencias, endpoints ni cambios de autenticación. Paletas y fuentes: las de Hito 21a, sin tokens nuevos.

## Qué cambia

- **Contrato** (`apps/web/types/mood-components.ts`): `PortalMoodComponents.layout` (`classic` | `column` | `rail`) y
  `PortalRailProps`. `components/public/booking-funnel.tsx` compone la página según `layout`; el estado sigue en
  `hooks/use-booking-funnel.ts`.
- **Contemporáneo «Mostrador»** (`components/public/moods/contemporaneo.tsx`, `layout: column`): desde 1440 px las fotos
  ocupan toda la altura y la cabecera vive en la columna del formulario; indicador de pasos con nombre; lista única de
  servicios; semana de 7 días con flechas; recursos en control segmentado con iniciales; horas en rejilla sans con cifras
  tabulares; resumen en tarjeta (≥1024 px) o en una línea encima del paso.
- **Artesanal «Taller»** (`components/public/moods/artesanal.tsx`, `layout: rail`): desde 1440 px `ArtesanalRail`
  (tinta `--sidebar`, nombre, hasta 2 fotos, pasos que muestran lo elegido y su "Cambiar"); por debajo, banda de tinta con
  pasos y ficha de lo elegido encima del paso. Fichas de servicio sin sombra dura, semana de casillas grandes (días
  cerrados rayados), avatares redondos, horas en cápsulas.
- **Editorial**: `layout: classic`, misma salida (ver Verificación).
- **Titular del paso 1** (ambos Moods): `step1.h1.short` + `step1.twoData` delante de `step1.subtitle`.
- **Piezas compartidas**: `components/public/tenant-logo.tsx` (antes dentro de `portal-header.tsx`),
  `components/public/funnel-steps.ts` (pasos con nombre y `stepState`), `lib/portal-day-pages.ts` (páginas de 7 días, con
  tests), `Photo` exportado de `portal-cover-panel.tsx`, `CheckIcon` acepta `className`.
- **Retirado** (sin usos): `ticket-summary.tsx`, `resource-chip.tsx`, `PortalHeader`/`PortalIntro`/barra de progreso de
  `portal-header.tsx`, `ServiceCard` y `TimeSlotGrid` (quedan sus esqueletos).
- **Copy** (`lib/public-copy.ts`, todo SIN FIRMA DE MARKETING en `UNSIGNED_COPY_KEYS`): `step1.h1.short`, `step1.twoData`,
  `steps.*`, `day.prevWeek`, `day.nextWeek`, `summary.total`. Las filas del resumen reutilizan las claves firmadas
  `ticket.*`; la lista de pasos se etiqueta con la firmada `header.progressLabel`.

## Desviación de la propuesta

- Sin botón "Continuar" en el resumen de Contemporáneo: elegir una hora ya lleva al paso 3 (comportamiento de
  `use-booking-funnel.ts`, sin cambios). La maqueta lo mostraba; añadirlo sería un clic más.

## Accesibilidad

- Pasos: `<ol>` con `aria-current="step"` en el actual y "hecho" solo para lectores de pantalla en los completados.
- Días, recursos y horas: botones con `aria-pressed`; la selección lleva relleno y marca (check o anillo), nunca solo color.
- Flechas de semana con nombre accesible y deshabilitadas en los extremos. Foco: `FOCUS_OUTLINE` (contorno de 2 px).
- La marca solo como relleno con `--brand-on-primary` o como trazo, nunca texto pequeño en color de marca.

## Verificación

Chromium/Playwright contra `next dev` y una API simulada (sin Postgres), negocio de prueba con 3 recursos:
- Capturas de los pasos 1-4 en Contemporáneo y Artesanal a 1440, 1024 y 390 px; sin scroll horizontal; sin errores de página.
- Sin fotos ni logo y con marca clara (`#e8b931`): ambos Moods se componen sin huecos (Artesanal omite el bloque de fotos).
- Paginación de la semana y foco de teclado visible en los días.
- Editorial: capturas idénticas byte a byte contra `main` (antes y después de integrar Hito 22a) en 1440, 1024 y 390 px.
- `npm run typecheck`, `npm run lint:client` y `npm test` (583 pruebas) en verde.

**No verificado:** API real con Postgres, Safari/Firefox, lector de pantalla, móvil real.
