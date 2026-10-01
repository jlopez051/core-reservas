# Hito 20a — Moods de composición: propuesta para validar

> Aprobado por Juan ("Aprobado todo"). Implementación y desviaciones: `20d_moods_composicion_implementacion.md`.

**Estado:** propuesta, pendiente de validación del founder. Sin código de producción.
**Maquetas interactivas:** https://claude.ai/artifact/2QPY8JToggP1BCELr69zTt (privadas del founder).
**Origen:** decisión del founder del 2026-10-01 (producción aplazada; línea 3: rediseño visual con
Moods que cambien también composición y layout, visibles en el portal del cliente final).
**Fuentes:** `docs/hitos/16a_design_blueprint.md`, `17b_moods_engine_dashboard.md`,
`18b_fonts_selfhost.md`, `18c_portal_splitscreen.md`, `19b_design_ux_assessment.md`,
`apps/web/lib/mood.ts`, `apps/web/app/globals.css`, `apps/web/types/public.ts`.

## 1. Problema

Hoy un Mood redefine `--radius`, `--space-*`, `--motion-*` y `--font-mood-heading*` bajo
`[data-mood]` en el shell del Dashboard. Consecuencias verificadas en `19b`:

- El cliente final nunca ve el Mood: `data-mood` no existe en `(public)` y
  `PublicTenantDto` no expone `mood`.
- En el panel, los 3 Moods producen la misma composición; en el estado vacío (Día 1) son
  indistinguibles.
- Pendientes heredados: panel vacío sin jerarquía, `/resources` sin avatar, franja
  1024–1439 px sin diseñar, texto obsoleto en `settings/page.tsx:329`.

## 2. Propuesta: un Mood es un arquetipo de composición

El eje de tokens se mantiene. Se añade un segundo eje: cada Mood aporta su propia
implementación de un conjunto **cerrado** de 6 piezas. Todo lo demás (CRUD, tablas, diálogos,
finanzas) sigue compartido y solo recibe tokens.

| Pieza | Contemporáneo ("herramienta") | Editorial ("revista") | Artesanal ("fichas") |
|---|---|---|---|
| `PortalHeader` | Barra fina + progreso de 3 segmentos | Portada tipográfica tintada con el nombre en Fraunces | Bloque sólido de color de marca, nombre en Space Mono |
| `ServicePicker` | Lista densa, duración y precio en columnas tabulares | Índice con precio al margen (puntos guía) | Rejilla de fichas 2 col., borde 2 px, sombra sólida, esquina asimétrica |
| `SchedulePicker` | Franja horizontal de días + segmentado de recurso + rejilla de horas | Un día por pantalla, horas como texto grande agrupadas mañana/tarde | Días como pestañas de carpeta, horas como matrices con recurso |
| `BookingSummary` | Línea compacta arriba + CTA fijo abajo | Una frase completa antes de continuar | Ticket con troquel y sello de precio |
| `DayOverview` (panel `/`) | Línea del día con una calle por `Resource` | Frase del día + agenda con hora al margen | Tablero por estado (pendientes / confirmadas / hechas) |
| `AppNav` (chrome del panel) | Barra lateral agrupada por tarea | Navegación superior, sin barra lateral | Barra lateral en bloque de color de marca |

Escritorio 1024–1439 px del portal (cierra el pendiente de `19b` §1.2.3): Contemporáneo y
Artesanal pasan a 2 columnas (pasos + resumen fijo); Editorial queda en columna centrada de
640 px con portada arriba. ≥1440 px conserva el split-screen de `18c` en los tres.

Estado vacío del panel (cierra `19b` §1.2.1): cada `DayOverview` tiene un vacío diseñado cuyo
trabajo es llevar a la primera reserva (enlace del portal con copiar; en Editorial, lista de
configuración con lo ya hecho marcado).

### Reglas que no cambian

- Color: 100 % del `Tenant` vía `getAccessibleBrandColors()`. Un Mood decide **dónde** se usa
  (barra fina / superficie tintada con `color-mix` / bloque sólido), nunca **qué** color.
- Copy: todo sale de `lib/public-copy.ts`. Editorial necesita claves nuevas para la frase de
  resumen y la frase del día → quedan marcadas `UNSIGNED_COPY_KEYS` hasta firma.
- Datos: las maquetas usan solo campos que ya existen (nombre/duración/precio de `Service`,
  nombre de `Resource`, horario). Una descripción de servicio mejoraría Editorial, pero exige
  migración (gate 4.1): fuera de alcance.
- Terminología agnóstica (`Tenant`, `User`, `Resource`, `Service`, `Booking`).

## 3. Arquitectura propuesta

1. **`useBookingFunnel`** (`apps/web/hooks/`): extraer de `app/(public)/[slug]/page.tsx` el estado
   del embudo, el envío y el manejo de errores (`handleErrorAction`). La página queda como
   composición pura.
2. **Registro tipado** `apps/web/components/moods/registry.ts`:
   `Record<Mood, MoodComponents>` donde `MoodComponents` declara las 6 piezas con props
   compartidas en `apps/web/types/mood.ts`. TypeScript obliga a que los 3 Moods implementen
   todas.
3. **Carga por Mood:** cada set con `next/dynamic` para que el portal móvil descargue solo el
   Mood activo (mismo criterio que fuentes en `18b`). Las fuentes Fraunces/Space Mono se
   declaran también en el layout de `(public)`, condicionadas al Mood.
4. **`data-mood` en el portal:** `app/(public)/[slug]/layout.tsx` lo pone en su contenedor
   raíz (no en `<html>`), igual que el Dashboard.
5. **Landing (hilo paralelo):** consume el registro y los tokens; no duplica piezas.

## 4. Gates de `CLAUDE.md` §4

- 4.1 Migraciones: **no** (el Mood ya vive en `Tenant.configJson.mood`).
- 4.2 Dependencias: **no**.
- 4.3 Auth/seguridad: **no**. `AppNav` reescribe la barra lateral pero no toca `proxy.ts` ni
  `getCurrentOperator()`.
- 4.4 Endpoints públicos nuevos: **no**. Añadir `mood` a `GET /api/public/tenants/:slug` es
  extensión de campo de un endpoint existente, mismo precedente que `coverImageUrl`
  (`hito18-expose-cover-image`). Se avisará igualmente al hacerlo.

## 5. Decisiones pedidas al founder

1. ¿Se aprueban las tres direcciones? Recomendado: sí, empezando por `ServicePicker`,
   `SchedulePicker` y `BookingSummary` del portal.
2. ¿Un Mood único para panel y portal? Recomendado: sí.
3. ¿Volver al `InitialsAvatar` en `/resources`? Recomendado: sí, en los tres Moods.

## 6. Orden de implementación tras la validación

1. `useBookingFunnel` + registro + `mood` en el DTO público (sin cambio visual).
2. Portal: 4 piezas × 3 Moods + franja 1024–1439 px.
3. Panel: `DayOverview` (con vacío) + `AppNav` × 3 Moods, avatar en `/resources`, texto de
   `settings/page.tsx:329`.
4. Verificación con Playwright en 375 / 1280 / 1600 px × 3 Moods × 2 colores extremos.
