# Hito 21a — Rediseño del shell, tokens y Moods (segunda ronda): implementación

Propuesta y decisiones: `21a_rediseno_shell_propuesta.md` (aprobada por Juan el 2026-10-02: dirección general,
contador opción A, imágenes por enlace). Rama `claude/rediseno-moods-xnxm3o`.

Sin migraciones, dependencias, endpoints ni cambios de autenticación (ninguna puerta de `CLAUDE.md` §4).

## Qué cambió

| Pieza | Archivos | Resultado |
| --- | --- | --- |
| Paleta neutra | `app/globals.css` | `:root` pasa del gris azulado (matiz 260) a grafito (matiz 90, croma ≤ 0,006). Editorial ("papel") y Artesanal ("salvia") redefinen los tokens base en su bloque `[data-mood]`. La regla base `[data-mood]` pinta fondo, texto y fuente del cuerpo. |
| Tipografías | `app/layout.tsx`, `app/fonts/mood-fonts.ts` | Instrument Sans global (`--font-app-sans`), Newsreader (Editorial, titulares) y Bricolage Grotesque (Artesanal, titulares y cuerpo) con `next/font/google`, autoalojadas en el build y `preload: false`. Fuera Geist Sans, Fraunces y Space Mono (archivos borrados). |
| Barra lateral | `components/dashboard/sidebar.tsx`, `nav-icons.tsx` | Sin logo, iconos SVG de trazo, grupos sin títulos, una fila "Cuenta" con menú (enlace del portal, rol, cerrar sesión). Artesanal: bloque de tinta del Mood, no del color de marca. |
| Contador de pendientes | `SidebarPendingBadge` | Opción A: punto ámbar de 6 px y cifra tabular en tinta secundaria. Plegada: solo el punto. Mismo enlace y nombre accesible. |
| Portada del Panel | `components/dashboard/panel-cover.tsx`, `lib/panel-cover.ts` | Saludo por hora como título, nombre y fecha, logo en recuadro blanco (o iniciales), "Ver tu página" y "N por confirmar". Fondo: `coverImageUrl` con velo, o el patrón del Mood (`.mood-pattern`). |
| Portal de reservas | `components/public/portal-cover-panel.tsx`, `booking-funnel.tsx`, `lib/portal-images.ts` | Panel de imagen a altura completa (contenido `sticky`, columna `min-h-svh`). Fotos: portada + galería publicada de la landing, hasta 3 (1 completa, 2 apiladas, 3 en mosaico). Sin fotos: patrón del Mood con el nombre. Por debajo de 1440 px, franja de 160 px con hasta 2 fotos en el paso 1. Artesanal: cabecera en tinta del Mood con un filo de marca. |
| Ajustes | `settings/page.tsx`, `settings/landing/page.tsx`, `lib/mood.ts` | Las vistas previas del Mood cargan las tres fuentes; textos de los Moods y de la galería actualizados. |

## Desviaciones respecto a la propuesta

- El título de la portada es un saludo ("Buenos días") y el nombre va en la línea de encima: el nombre ya
  aparece en la barra lateral o en la barra superior y repetirlo en grande era ruido. El sistema no conoce el
  nombre del operador, así que el saludo no lo incluye.
- La portada del Panel usa solo `coverImageUrl` (la galería es de la página pública).
- Fuentes con `next/font/google` en lugar de `next/font/local`: el archivo se descarga en el build y se sirve
  desde el propio dominio, igual que ya se hacía con Geist; evita versionar binarios.

## Verificación

- `npm run typecheck`, `npm run lint:client`, `npm test` (463 pruebas, 6 nuevas en `lib/portal-images.test.ts` y
  `lib/panel-cover.test.ts`).
- Capturas con Chromium (Playwright) contra una API simulada, 3 Moods × con y sin fotos × 1600 y 390 px: sin
  scroll horizontal ni errores de consola; el panel del portal llega al final de la pantalla.
- No verificado: API real con Postgres, Safari/Firefox, lector de pantalla, móvil real.

## Pendiente

- Subir fotos desde el panel (Supabase Storage): necesita las puertas 4.2 y 4.4 (ver propuesta §4).
