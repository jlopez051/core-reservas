# Hito 24b — Web del negocio, Fase 1b (diseño)

Segundo bloque del plan «Web del negocio: plan de diseño y funcionalidades» (2026-10-03). Objetivo: que dos negocios
con el mismo estilo (Mood) no tengan la misma web. Sin migraciones, dependencias, endpoints ni cambios de
autenticación: todo vive en `Tenant.configJson.landing.design` y en la web.

## Qué cambia

| Punto del plan | Qué hace | Dónde |
|---|---|---|
| D2 Parejas tipográficas | Seis opciones: la del estilo, Clásica (Cormorant), Cálida (Young Serif + Work Sans), Moderna (Bricolage Grotesque), Sólida (Archivo ancho) y Contraste (DM Serif Display + DM Sans). Se aplica a todas las páginas públicas del negocio. | `app/fonts/pair-fonts.ts`, `app/(public)/[slug]/layout.tsx` |
| D3 Primera pantalla | Además de «texto y foto» y «nombre centrado»: portada a pantalla completa con el texto encima (sin portada, banda del color de marca) y collage de tres fotos (portada y galería; con menos de dos, vuelve a «texto y foto»). | `landing-page.tsx#LandingHero`, `lib/landing.ts#collageImages` |
| D5 Fondo por sección | Normal, suave (7 % del color de marca) u oscuro (color de marca oscurecido con paleta de contraste comprobado). | `lib/landing-design.ts`, `landing-sections.tsx#SectionShell` |
| D6 Variantes de lista | Servicios en tarjetas con foto; equipo en fila compacta. | `landing-sections.tsx` |

## Decisiones

- **Opciones cerradas:** nada de tamaños ni colores libres. Cada combinación se ha probado en móvil y escritorio.
- **Compatibilidad:** `design` lleva `.default(...)` con todo en `"mood"`: las landings guardadas no cambian.
- **Fuentes:** `next/font/google` las descarga en el build y las sirve desde el propio dominio (sin dependencia nueva
  ni petición a Google desde el navegador del visitante). `preload: false` para no cargar las cinco en cada página.
- **Alineación:** `LandingMoodLayout.align` sustituye a las comprobaciones `hero === "masthead"`; ahora la cabecera se
  puede cambiar sin descentrar el resto del estilo Editorial.
- **Fondo oscuro:** `inverseBackground` multiplica cada canal del color de marca por 0,18 y la paleta sale de
  `buildThemedRootStyle`; los tests exigen contraste ≥ 7 del texto, ≥ 4,5 del texto secundario y ≥ 3 del color de marca.

## Verificación

`npm run verify` en verde. En navegador (1280 y 375 px, sin desbordamiento horizontal): Moderna + portada sin foto +
tarjetas + equipo en fila + fondo suave y oscuro (Editorial); Clásica + portada con foto (Editorial); Sólida +
collage + Servicios en oscuro + Horario en suave (Contemporáneo); editor con muestras de cada pareja y vista previa.
