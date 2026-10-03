# Hito 21f — Dos Moods y colores de fondo configurables

Estado: IMPLEMENTADO (rama `claude/rediseno-moods-xnxm3o`). Pedido por Juan el 2026-10-03:
"Vamos a eliminar también completamente el mood artesanal [...] quiero que se pueda cambiar el color del fondo del
dashboard y de la página web". Fondos oscuros permitidos (decisión de Juan: "Permitir todos").
Los productos y las fichas de servicios y personal en la landing van en otros hilos.

## 1. Artesanal retirado

- `MOOD_VALUES` = `contemporaneo`, `editorial` en `apps/web/lib/mood.ts` y `apps/api/src/validation/tenant.rules.ts`.
- Borrados: `components/{public,dashboard}/moods/artesanal.tsx`, el bloque `[data-mood="artesanal"]` y sus patrones de
  `globals.css`, la fuente Bricolage Grotesque, la composición `rail` del embudo (`PortalLayout`, `PortalRailProps`),
  la variante `block` de la barra lateral y las variantes `block`/`tiles`/`bubbles` de la landing.
- Datos: sin migración ni cambio de datos. Un `configJson.mood = "artesanal"` guardado cae a Contemporáneo por el
  fallback de `parseMood` / `resolveMoodFromConfigJson` (con test). `PATCH /branding` ya no acepta `artesanal` (`400`);
  el valor viejo se sobrescribe al siguiente guardado de Ajustes.

## 2. Fondos

- Almacenamiento: `Tenant.configJson.theme = { dashboardBackground, siteBackground }` (hex o `null` = fondo del Mood).
  Se escribe con `PATCH /api/tenants/:id/branding` (dos campos nuevos, hex o `null`, mismo endpoint y misma autorización
  de administrador). `tenant.service.ts` fusiona `mood` y `theme` en la misma copia de `configJson`; el resto de claves
  sobrevive. Sin endpoint nuevo ni migración.
- Público: `PublicTenantDto.siteBackground` (solo el de la web; el del panel no sale del panel).
- Paleta: `apps/web/lib/surface-palette.ts#buildSurfacePalette(hex)` deriva tarjetas, zonas apagadas, bordes, barra
  lateral, texto y texto secundario. Texto casi negro o casi blanco según contraste (negro o blanco puros en tonos
  medios); superficies que retroceden hasta que el texto conserva 4,5:1; texto secundario 4,5:1 y borde fuerte 3:1
  sobre cada superficie. Con fondo oscuro también usa los colores de estado del bloque `.dark` y `color-scheme: dark`.
  `lib/surface-palette.test.ts` lo comprueba con 30 fondos (claros, oscuros, tonos medios, saturados).
- Aplicación: `lib/tenant-theme.ts#buildThemedRootStyle` da el `style` del contenedor `[data-mood]`
  (`app/(dashboard)/layout.tsx`, `app/(public)/[slug]/layout.tsx` y la vista previa del editor de la landing). El estilo
  en línea gana a las reglas `[data-mood]`. El color de marca se vuelve a pasar por `getAccessibleBrandColors` contra el
  fondo del panel o contra `--muted` en la web (la página del embudo).
- Ajustes: tarjeta "Colores de fondo" (`settings/background-section.tsx`), selector de color, campo hex,
  "Usar el del estilo" y una muestra en vivo con el motor real.

## 3. Verificación

- `npm run typecheck`, `npm run lint:client`, `npm test` en verde.
- Navegador (Chromium/Playwright, `next dev` contra API simulada): panel, Ajustes, landing y reservas en los dos Moods con
  fondo vacío, claro (`#f5efe6`/`#fdf6e3`), oscuro (`#14171f`/`#0b1d2a`) y medio (`#808080`/`#7a6f9b`), a 1280 y 390 px:
  sin errores de página ni scroll horizontal. Guardado desde Ajustes: cuerpo del `PATCH` correcto, el panel cambia tras
  guardar, "Usar el del estilo" envía `null` y un hex inválido muestra el error sin enviar.
- No verificado: API real con Postgres, Safari/Firefox, lector de pantalla. Limitación conocida: los diálogos y menús que
  Radix monta en `<body>` quedan fuera del contenedor `[data-mood]` y usan la paleta clara por defecto.
