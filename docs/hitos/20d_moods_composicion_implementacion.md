# Hito 20d — Moods de composición: implementación

Implementa `20a_moods_composicion_propuesta.md` (aprobado por Juan, "Aprobado todo"): un Mood decide
también la composición del portal y del panel, no solo tokens. Un único Mood por tenant
(`Tenant.configJson.mood`) para panel y portal. Sin migraciones, dependencias, cambios de auth ni
endpoints nuevos (gates 4.1–4.4 no aplican; `mood` se añade como campo al DTO público existente,
mismo precedente que `coverImageUrl`).

## Qué cambia por Mood

| Pieza | Contemporáneo | Editorial | Artesanal |
|---|---|---|---|
| Cabecera del portal | Barra "Recibo" de Hito 12 (sin cambios) | Nombre del negocio como portada, barra de progreso de 2 px | Bloque de color de marca con progreso en pastillas |
| Servicios | Tarjetas en lista | Índice con puntos guía y precio al margen | Fichas en rejilla, borde de tinta y sombra desplazada |
| Día | Tira horizontal de días | Un día por pantalla con anterior/siguiente | Pestañas de carpeta |
| Horas | Rejilla de 4 columnas | Horas como texto grande | Resguardos con línea discontinua |
| Resumen | Recibo lateral (sin cambios) | Una frase bajo el paso | Ticket con perforación y precio en sello |
| Vista del día (panel) | Cifras + línea del día por Recurso + Agenda | Frase del día + Agenda, cifras al margen | Tablero por estado (por responder / confirmadas / hechas) |
| Navegación (panel) | Barra lateral agrupada (Día a día / Catálogo / Negocio) | Barra superior, una columna de lectura | Barra lateral en bloque de color de marca |
| Estado vacío (Día 1) | Tarjeta con el enlace del portal | Lista de 3 pasos con lo hecho tachado | Tarjeta de marca con el enlace sobre el tablero vacío |

## Dónde vive

- Contratos: `apps/web/types/mood-components.ts` (`PortalMoodComponents`, `DashboardMoodComponents`,
  `DayOverviewProps`). Un Mood al que le falte una pieza no compila.
- Portal: `components/public/moods/{contemporaneo,editorial,artesanal}.tsx` + `registry.ts`
  (`getPortalMood`; Editorial y Artesanal en `next/dynamic`, Contemporáneo estático). Estado del
  embudo en `hooks/use-booking-funnel.ts`; `app/(public)/[slug]/page.tsx` es composición pura.
  Días seleccionables en `lib/portal-days.ts` (sustituye al `<input type="date">` nativo).
- Panel: `components/dashboard/moods/*` + `registry.ts` (`getDashboardMood`), funciones puras en
  `lib/day-overview.ts`, contexto `lib/dashboard-mood-context.tsx` (Mood y slug desde el layout),
  navegación en `components/dashboard/sidebar.tsx` (`variant`, `useDashboardNav`) y
  `components/dashboard/top-nav.tsx`.
- API: `apps/api/src/validation/tenant.rules.ts#resolveMoodFromConfigJson`, usado por
  `public-tenant.controller.ts`; `configJson` sigue sin exponerse.
- Fuentes: `app/fonts/mood-fonts.ts`, compartido por los dos layouts.

## Desviaciones respecto a `20a`

1. **Contemporáneo conserva el recibo "Tu solicitud"** de Hito 12 en vez de la línea compacta del
   boceto: tiene copy firmado y accesibilidad verificada; cambiarlo era regresión sin ganancia.
2. **El selector de día nativo desaparece en los 3 Moods** (lista explícita de días de hoy a hoy+14).
   La regla "ni un día más ni uno menos" sigue en `step2-schedule.tsx#handleSelectDay`.
3. **Móvil del panel (<768 px): barra superior para todos los Moods.** La barra lateral de 256 px
   tapaba casi toda la pantalla (fallo previo, reportado desde el hilo de CRM).
4. **La vista del día sustituye al bento de KPI de Hito 17a solo en "Agenda".** En "Calendario" no hay
   cifras (la vista ya es multi-día). Se eliminó la regla CSS `[data-tone="hero"]`, que quedó sin uso.
5. **Tablero de Artesanal en una sola rejilla plana**, no tres listas: así una tarjeta que cambia de
   estado conserva su identidad en React y su mensaje "✓ Solicitud confirmada" o su error sobrevive al
   repintado optimista o a la reversión. Verificado: al confirmar, la tarjeta pasa de la columna 1 a la
   2 y mantiene el mensaje.
6. **Fuentes sin `preload`.** Con el módulo importado por los dos layouts, `next/font` precargaba
   Fraunces y Space Mono en todas las páginas (medido: los 4 archivos en cada carga, ~134 KB de más
   para Contemporáneo). Con `preload: false` cada Mood descarga solo su familia (medido de nuevo:
   Contemporáneo solo Geist, Editorial + Fraunces, Artesanal + Space Mono). Coste: cambio de fuente
   tardío en la primera pintura de Editorial/Artesanal.

## Verificación

- `npm run typecheck`, `npm run lint:client`, `npm test` (346 en verde).
- Navegador real (Chromium/Playwright, `next dev`), matriz completa: 3 Moods × 2 colores extremos
  (`#000000`, `#FFF3A8`) × 375/1280/1600 px, panel con datos, portal paso 1 y paso 2, más el vacío de
  Día 1 en 375/1280. 60 capturas. Sin scroll horizontal en ninguna combinación.
- **Datos de prueba, no Postgres:** este contenedor no tiene Docker y levantar una base exigía
  ejecutar migraciones (gate 4.1). La verificación usó una API simulada con datos fijos (fuera del
  repo) que devuelve las mismas formas de DTO. La interfaz es la real; las transiciones de estado
  solo se probaron contra esa simulación.
- Corregido durante la verificación: cabecera de Editorial desalineada desde 1440 px, nombres de
  Recursos cortados por los botones, etiquetas de cifras truncadas en móvil, acciones del panel sin
  salto de línea en móvil.

## No verificado / pendiente

- Safari, Firefox, móvil real, lector de pantalla, `next start` de producción.
- **Error de hidratación previo (no introducido aquí):** el selector de fecha del panel formatea el día
  en el servidor y en el navegador; si sus zonas horarias difieren cerca de medianoche, React avisa
  de un desajuste (se vio con el servidor en UTC y el navegador en Europe/Madrid a la 01:00).
- Copy nuevo del panel (frase del día, estados vacíos, títulos de grupos y columnas) y del portal
  (`day.*`, `summary.*`, en `UNSIGNED_COPY_KEYS`): sin firma de Marketing.
- Las cifras de ingresos siguen con `toFixed(2)` sin moneda en el panel (igual que antes).
