# Hito 21d — Rediseño de la landing por negocio

Petición de Juan (2026-10-02): la vista previa de Ajustes > Página web no funcionaba y la landing pública
`/{slug}` era «muy simple y fea». Propuesta con maquetas de los tres Moods aprobada el mismo día («Aprobar todo»).
Maquetas en `/mnt/project-files/landing/rediseno/`.

## Vista previa (fallo)

`inert` estaba en el mismo contenedor con `overflow-auto`, así que bloqueaba también la rueda y el gesto táctil
y solo se veía la cabecera. Ahora `inert` va en un envoltorio interior y el contenedor admite foco
(`tabIndex=0`) para desplazarse con el teclado. Verificado a 1440/1024/390 px: `scrollTop` 0 → 600 con la rueda;
pulsar un enlace de la vista previa no navega.

## Datos nuevos (sin migración)

En `Tenant.configJson.landing` (`LandingConfig`, `@core-reservas/types`):

- `highlights` (máx. 4): título + detalle opcional. Sección `highlights` («Por qué elegirnos»).
- `serviceDescriptions`: una frase por `Service.id` (máx. 160 caracteres).
- `teamProfiles`: cargo y foto (`https://`) por `Resource.id`; sin foto se ven las iniciales.
- `testimonials` (máx. 6): opinión + nombre de pila. Sección `testimonials`. El editor avisa de que solo se publican
  opiniones reales, con permiso y sin apellidos ni teléfonos.

`apps/api/src/validation/landing.rules.ts#upgradeStoredLanding` corre antes del esquema (también en lectura):
una landing guardada antes de este hito recibe las secciones nuevas en su sitio (detrás de la que las precede en
`LANDING_SECTION_IDS`) y listas vacías, y sigue publicada. Sin esto, `readLandingConfig` la habría tratado como no
publicada. El DTO público sigue siendo el mismo campo `landing` (gate 4.4 ya aprobada en Hito 20d para ampliarlo).

## Página

- Fijos: navegación superior (fija salvo en la vista previa, enlaces a las secciones presentes y «Reservar»),
  cabecera con el estado en vivo (`lib/landing.ts#getOpenStatus`, en la zona del negocio), franja con horario de hoy,
  dirección (enlaza al mapa) y teléfono (`tel:`), bloque final de reserva y pie.
- Sin foto de portada se usa `.mood-pattern` (nunca un recuadro vacío).
- Por Mood (`components/public/landing/mood-layout.ts`): Contemporáneo cabecera partida y servicios en tabla;
  Editorial portada de revista, servicios en dos columnas y cita destacada; Artesanal bloque de marca con foto en
  arco, servicios en fichas, equipo en círculos y bloque final en la tinta del Mood. Solo tokens y fuentes de Hito 21a
  (acordado con el hilo de Moods, que rehace `/{slug}/reservar`).
- El horario ya no repite la dirección (está en la franja y en Contacto).

## Verificación

- `npm run verify` en verde (546 tests). Tests nuevos: esquema (contenido nuevo, duplicados, URL no https, landing
  antigua sigue publicada), `getOpenStatus` (abierto, antes de abrir, tras cerrar, día cerrado, sin horario, zona
  inválida), `telHref`, borrador del editor (conserva entradas de servicios/recursos no listados, errores nuevos).
- Navegador (Chromium/Playwright, `next dev` contra API simulada con el esquema real e imágenes SVG servidas por
  intercepción): los tres Moods a 1280 y 390 px sin scroll horizontal ni errores de consola; las 18 comprobaciones
  de Hito 20d (deep link, `noindex`, editor, guardar, reordenar, despublicar) siguen en verde.
- **No verificado:** API real contra Postgres, Safari/Firefox, lector de pantalla, fotos reales de un negocio.
