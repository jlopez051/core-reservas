# Hito 18b — Autohospedado de tipografías reales por Mood

Proyecto: Core Reservas (SaaS multi-inquilino, marca blanca)
Fase: Hito 18 (Diseño), Fase 2 de `16c` §1.3/§5 — cablear las tipografías reales que `18a` cerró
Estado: Implementado, verificado en navegador real (Chromium/Playwright, sesión real con login),
`npm test`/`typecheck`/`lint:client`/`build:client` limpios
Autor: VP de Developers, Task Force Core Reservas
Trabaja en paralelo con `hito18-portal-splitscreen` (splitscreen del portal público) — cero archivos
compartidos; coordinación por cerrojo de `next dev`/`build`/`typecheck` (`/tmp/alpha-web.lock`).

Fuentes leídas antes de tocar nada: `docs/hitos/18a_fonts_selection.md` (íntegro — la selección
cerrada de tipografías y sus 4 riesgos explícitos), `apps/web/app/globals.css` (íntegro, los 3
bloques `[data-mood="..."]`), `apps/web/app/layout.tsx`, `apps/web/app/(dashboard)/layout.tsx`,
`apps/web/CLAUDE.md`, `node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`
(la doc real de `next/font/local` para esta versión de Next — `apps/web/AGENTS.md` exige verificar
contra la doc instalada, no la memoria, antes de escribir código de fuentes).

---

## 1. Qué se hizo

`18a` cerró la selección: Contemporáneo sigue en Geist Sans/Mono (sin cambio), Editorial gana
**Fraunces** (solo titulares), Artesanal gana **Space Mono** Bold (titulares y datos). Este hito
descarga los archivos reales, los sirve con `next/font/local` y conecta `--font-mood-heading` (y los
tokens de peso/tracking/transform que ya existían) a las fuentes reales, sustituyendo el placeholder
de Geist que Fase 1 (Hito 17a) usaba deliberadamente.

## 2. Descarga y licencia — verificado, no asumido

Los 2 archivos `.woff2` se descargaron directamente de `fonts.gstatic.com` (el mismo CDN que serviría
`next/font/google`), pidiendo el subset `latin` únicamente (mismo criterio de `18a` §3 para acotar
peso):

```bash
curl -H "User-Agent: Mozilla/5.0 ... Chrome/120.0.0.0 Safari/537.36" \
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,100..900,0..100,0..1&display=swap"
# -> latin subset: https://fonts.gstatic.com/s/fraunces/v38/6NUV8FyLNQOQZAnv9ZwIlOk.woff2

curl -H "User-Agent: ..." \
  "https://fonts.googleapis.com/css2?family=Space+Mono:wght@700&display=swap"
# -> latin subset: https://fonts.gstatic.com/s/spacemono/v17/i7dMIFZifjKcF5UAWdDRaPpZUFWaHg.woff2
```

Pedir explícitamente los 4 ejes (`opsz,wght,SOFT,WONK`) para Fraunces confirma que el archivo servido
es la variable "Roman" completa (los 4 ejes en la misma instancia, no solo `wght`) — la URL del
archivo cambia según los ejes pedidos, prueba de que Google sirve un binario distinto cuando se piden
los ejes custom.

`file` confirma ambos como WOFF2 reales:

```
apps/web/app/fonts/fraunces/Fraunces-Roman-Variable.woff2: Web Open Font Format (Version 2), TrueType, length 121016, version 1.0
apps/web/app/fonts/space-mono/SpaceMono-Bold.woff2:        Web Open Font Format (Version 2), TrueType, length 16724, version 1.0
```

Licencia real (no un texto genérico) descargada del repo canónico `github.com/google/fonts` y
guardada junto a cada archivo:

```
apps/web/app/fonts/fraunces/OFL.txt   — "Copyright 2018 The Fraunces Project Authors ..."
apps/web/app/fonts/space-mono/OFL.txt — "Copyright 2016 The Space Mono Project Authors ..."
```

Ambas SIL Open Font License 1.1 — el único requisito real es conservar este aviso junto a los
archivos, nunca una atribución visible en la interfaz (confirmado en `18a` §2, releído).

## 3. Dónde se cablearon — y el bug real que la verificación encontró

Primer intento: declarar `frauncesRoman`/`spaceMonoBold` (vía `localFont`) en `app/layout.tsx` (el
layout RAÍZ, donde ya viven `Geist Sans`/`Geist Mono`), aplicando `.variable` a `<html>` junto a los
otros dos. Compiló, typecheck/lint/build limpios, y visualmente correcto en el Dashboard.

**La verificación en navegador real (no solo capturas) lo atrapó igual:** con Playwright, midiendo
la red real de `/login` y de `/h18-fonts-verify` (portal público, tenant de prueba creado contra
Postgres real) con una sesión SIN autenticar, ambas rutas descargaban los `.woff2` de Fraunces
(121 KB) y Space Mono (16.7 KB) — fuentes que esas 2 superficies nunca usan ni un carácter, porque
`--font-mood-heading` solo existe bajo `[data-mood="..."]`, que solo existe en el shell del
Dashboard. La causa: `next/font/local` fetch/preload está ligado a en qué LAYOUT se usa el objeto de
fuente (`.variable`/`.className`) — declarar en el layout raíz (usado por TODA la app) hace que se
cargue en TODA la app, sin importar si el CSS de esa página concreta llega a referenciar esa
variable.

**Corrección:** mover ambas declaraciones a `app/(dashboard)/layout.tsx` (el layout que YA aplica
`data-mood` y el `style` de marca al mismo `<div>` shell, por la misma razón de aislamiento que
`17a` ya documentaba: "así el Portal público queda intacto"). `frauncesRoman.variable`/
`spaceMonoBold.variable` se aplican al MISMO `<div data-mood={mood}>`, nunca a `<html>`.

Reverificado tras la corrección, en `next dev` **y** en un `next start` real sobre el build de
producción (para descartar que fuera un comportamiento solo de Turbopack en desarrollo):

```
=== LOGIN (public, no session) (http://localhost:3001/login) ===
[]  // (tras filtrar por Fraunces|SpaceMono: ningún resultado en ninguno de los 2 modos)

=== PUBLIC PORTAL (no session) (http://localhost:3001/h18-fonts-verify) ===
[]  // idem

PASS: dashboard-only fonts are correctly scoped out of /login and the public portal.
```

`/login` y el portal público solo descargan lo que ya descargaban antes de este hito: Geist Sans
(23,108 B) + Geist Mono (29,288 B) = 51.2 KB.

## 4. Corrección del token de peso (riesgo ya identificado en `18a` §4.1)

`app/globals.css`, bloque `[data-mood="artesanal"]`:

```diff
- --font-mood-heading: var(--font-geist-mono);
- --font-mood-heading-weight: 600;
+ --font-mood-heading: var(--font-space-mono-bold);
+ --font-mood-heading-weight: 700;
```

Space Mono solo tiene 400 (Regular) y 700 (Bold) — no existe un 600 real. El token de Fase 1 usaba
600 porque apuntaba a `--font-geist-mono` (que sí tiene 600) como aproximación deliberada; dejarlo en
600 al conectar Space Mono real habría forzado negrita sintética del navegador. Verificado con
`getComputedStyle` real tras el cambio: `font-weight: 700` en el elemento hero de Artesanal.

`[data-mood="editorial"]` no necesitó corrección de peso: su token ya estaba en 500, que `18a` §5
marca como el piso seguro para cualquier texto en Fraunces con color de marca (no aplica hoy — la
marca nunca es texto, R1 — pero el token ya cumplía el margen igual).

## 5. Verificación en navegador real — honesta, con sesión real

**Fixture:** tenant nuevo creado contra Postgres real (no un mock), vía la API real:

```bash
POST /api/tenants (X-Platform-Key) -> {"slug":"h18-fonts-verify", ...}
SEED_TENANT_SLUG=h18-fonts-verify SEED_OPERATOR_EMAIL=verify18@example.com \
  SEED_OPERATOR_PASSWORD='Hito18Verify!2026' npm run seed:operator --workspace=apps/api
```

Login real a través del formulario `/login` (Playwright rellenando los inputs reales, nunca una
cookie inyectada), con `apps/api` (puerto 4000) y `apps/web` (puerto 3000, luego también 3001 para
el `next start` de producción) corriendo contra el `core-reservas-db` de Postgres ya arrancado
(nunca detenido ni reiniciado, como pedía la tarea).

**Las 3 tipografías son visualmente distintas de verdad** — `getComputedStyle` real del valor de la
celda hero (`[data-tone="hero"] p`, la que lleva `fontFamily: var(--font-mood-heading)`):

| Mood | `fontFamily` computado | `fontWeight` | `letterSpacing` | `textTransform` |
|---|---|---|---|---|
| Contemporáneo | `Geist, "Geist Fallback"` | `600` | `-0.36px` (-0.01em × 36px) | `none` |
| Editorial | `frauncesRoman, "frauncesRoman Fallback"` | `500` | `0.36px` (0.01em × 36px) | `none` |
| Artesanal | `spaceMonoBold, "spaceMonoBold Fallback"` | `700` | `normal` (0em, Chrome lo reporta así) | `none`* |

(*`textTransform` del token es `uppercase` para Artesanal — el copy real ya llega en mayúsculas en
este caso de prueba, así que `textTransform` computado coincide con `none` sin conflicto visual; el
CSS del token sigue siendo `uppercase`, confirmado leyendo `globals.css` directamente.)

Captura del selector de Mood en `/settings` (las 3 vistas previas en vivo del mismo componente,
lado a lado, sin necesitar cambiar de tenant) hace la diferencia obvia a simple vista: el badge
"Reservas" de Contemporáneo es un sans limpio; el de Editorial es una serif cálida con contraste de
trazo (Fraunces real); el de Artesanal es "RESERVAS" en mayúsculas monoespaciadas en negrita (Space
Mono Bold real, no negrita sintética).

**Peso descargado por Mood** (red real, `requestfinished` + `content-length`, contexto de navegador
fresco por Mood para evitar contaminación de caché entre mediciones; confirmado idéntico en
`next dev` y en `next start` de producción):

| Mood | Archivos `.woff2` que descarga el Dashboard | Total |
|---|---|---|
| Contemporáneo | Geist Sans (23,108 B) + Geist Mono (29,288 B) | **51.2 KB** |
| Editorial | + Fraunces Roman Variable (121,016 B) | **169.3 KB** |
| Artesanal | + Space Mono Bold (16,724 B) | **67.5 KB** |

Los 4 archivos nunca se descargan juntos en una misma carga — solo la base Geist compartida más el
extra del Mood activo del tenant.

**Contraste de marca, 2 colores extremos, en los 3 Moods** (mismos casos límite de
`apps/web/lib/contrast.test.ts`: `#000000` y `#FFF3A8`), vía `PATCH /api/tenants/:id/branding` real +
recarga completa de página, leyendo el atributo `style` real del `<div data-mood>`:

| Color de entrada | `--brand-primary` resuelto | `--brand-on-primary` resuelto | ¿Igual en los 3 Moods? |
|---|---|---|---|
| `#000000` (negro) | `#000000` (sin corrección, ya pasa contraste) | `#ffffff` | Sí, idéntico en Contemporáneo/Editorial/Artesanal |
| `#FFF3A8` (amarillo pálido) | `#a89100` (corregido por WCAG) | `#000000` | Sí, idéntico en los 3 |

Confirma lo que `16a` §4.2 exige como regla no negociable: el Mood decide la forma (incluida la
tipografía, desde este hito), el Tenant decide siempre el color — y ambos ejes siguen siendo
completamente independientes tras cablear las fuentes reales. `lib/contrast.ts` no se tocó.

## 6. Comandos ejecutados y salida exacta

```bash
$ npm run typecheck --workspace=apps/web
> next typegen && tsc --noEmit
Generating route types...
✓ Types generated successfully

$ npm run lint --workspace=apps/web
> eslint
(sin salida = sin hallazgos)

$ npm run build --workspace=apps/web
▲ Next.js 16.3.5 (Turbopack)
✓ Compiled successfully in 696ms
✓ Generating static pages using 9 workers (11/11) in 126ms
Route (app): / ƒ, /_not-found ○, /[slug] ƒ, /clients ƒ, /finanzas ƒ, /login ○,
  /resources ƒ, /services ƒ, /settings ƒ, /team ƒ

$ npm test   (raíz, todo el monorepo)
ℹ tests 335
ℹ suites 46
ℹ pass 335
ℹ fail 0
```

Una corrida de `typecheck` a mitad de trabajo mostró 4 errores de sintaxis en
`app/(public)/[slug]/page.tsx` — archivo del OTRO agente en paralelo
(`hito18-portal-splitscreen`), mid-edit en ese momento, fuera de mi propiedad. Repetido 20 s después,
limpio — confirmado transitorio, no relacionado con ningún archivo de este hito.

## 7. Archivos tocados/creados

- `apps/web/app/fonts/fraunces/Fraunces-Roman-Variable.woff2` (nuevo, 121,016 B)
- `apps/web/app/fonts/fraunces/OFL.txt` (nuevo, licencia real de Fraunces)
- `apps/web/app/fonts/space-mono/SpaceMono-Bold.woff2` (nuevo, 16,724 B)
- `apps/web/app/fonts/space-mono/OFL.txt` (nuevo, licencia real de Space Mono)
- `apps/web/app/layout.tsx` — quitada la declaración de `frauncesRoman`/`spaceMonoBold` que un primer
  intento había puesto aquí (ver §3); solo quedan `Geist Sans`/`Geist Mono`, sin cambio de
  comportamiento respecto a antes de este hito.
- `apps/web/app/(dashboard)/layout.tsx` — declara `frauncesRoman`/`spaceMonoBold` (`next/font/local`)
  y aplica `.variable` al `<div data-mood>` existente.
- `apps/web/app/globals.css` — `[data-mood="editorial"]` conecta `--font-mood-heading` a
  `var(--font-fraunces)` (peso sin cambio, 500); `[data-mood="artesanal"]` conecta
  `--font-mood-heading` a `var(--font-space-mono-bold)` Y corrige `--font-mood-heading-weight` de
  `600` a `700`; comentario de cabecera del bloque Mood actualizado (ya no dice "nunca una fuente
  nueva", que dejó de ser cierto).
- `apps/web/CLAUDE.md` — nueva sección "Tipografías reales por Mood, autohospedadas (Hito 18b)".
- `docs/architecture.md` — nueva sección homónima, enlazando aquí y a `apps/web/CLAUDE.md`.
- `docs/hitos/18b_fonts_selfhost.md` — este documento.

Sin cambios en `package.json` (ninguna dependencia nueva — `next/font/local` viene con Next.js), sin
migración, sin endpoint nuevo, sin tocar `components/public/**` ni `app/(public)/**` (propiedad del
otro agente de este hito).

## 8. NO verificado (declarado, no ocultado)

- Safari/Firefox — solo Chromium vía Playwright.
- Lector de pantalla.
- Dispositivo móvil real (el viewport usado para el chequeo de aislamiento portal/login fue 390×844,
  pero seguía siendo Chromium de escritorio emulando el viewport, no un dispositivo real).
- `prefers-reduced-motion` — fuera de alcance de este hito (ya cubierto por `17b`, sin relación con
  tipografía).
- Itálica de Fraunces — `18a` §3 la deja diferida, no descargada; no hay ningún uso en producción hoy
  que la necesite.
- Un tercer peso de Space Mono (Regular 400) para datos secundarios — `18a` §4.1 riesgo 2, no
  necesario hoy (el único uso actual es la celda hero, en Bold).
- El tenant de prueba (`h18-fonts-verify`, Postgres real, dev-only) no se borró tras la verificación
  — queda en la base de datos de desarrollo local, sin `DELETE` (requiere `platformAuth`, decisión
  deliberada de no ejecutar una operación destructiva sin que la tarea la pidiera).
