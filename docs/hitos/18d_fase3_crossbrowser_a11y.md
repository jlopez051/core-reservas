# Hito 18 (Fase 3) — Verificación cross-browser y accesibilidad del Portal Split-Screen

**Autor:** Developers, Task Force Core Reservas
**Tarea del tracker:** `hito18-fase3-crossbrowser-a11y-verification` (departamento `developers`)
**Componente bajo prueba:** `apps/web/components/public/portal-cover-panel.tsx`, consumido por
`apps/web/app/(public)/[slug]/page.tsx` (Hito 18c, `docs/hitos/18c_portal_splitscreen.md`). Activo solo
en `min-[1440px]:`.
**Continuidad de sesión:** este documento cierra una tarea que un intento anterior dejó a medias — fue
detenido a mitad de trabajo (kill manual, no un fallo del trabajo en sí). El CEO limpió los procesos
huérfanos que ese intento dejó (servidores `next dev`/API locales; Postgres real intacto) y registró la
evidencia parcial en el tracker (revisión 347) antes de reabrir esta tarea. De los 4 puntos de Fase 3,
3 ya estaban completos y verificados (WebKit real, emulación de móvil, accesibilidad automatizada); solo
Firefox real quedó bloqueado sin cerrar. Esta sesión retomó exactamente desde ahí.

---

## 1. Qué pedía la Fase 3

El Hito 18c implementó el panel split-screen (foto de portada / degradación a logo+nombre / degradación
a solo nombre tipográfico) activo únicamente en escritorio ancho (`min-[1440px]:`), con la columna del
formulario fijada a 960px y el panel decorativo marcado `aria-hidden="true"`. La Fase 3 pedía cerrar 4
huecos de verificación que el desarrollo original (con Chromium/Playwright) no cubría:

1. Un motor de renderizado real distinto de Chromium (WebKit, proxy de Safari — no hay Safari real
   scriptable en macOS fuera de Xcode/Safari Technology Preview).
2. Firefox real (motor Gecko, tercer motor de renderizado independiente).
3. Un dispositivo móvil real o su emulación más cercana, para confirmar que el split-screen nunca se
   activa por debajo de 1440px y que el embudo de 4 pasos no sufre regresión.
4. Un análisis de accesibilidad automatizado (axe-core) del render con el panel activo, más un barrido
   manual de foco de teclado.

## 2. Metodología

- **Playwright instalado fuera del repo, nunca en `package.json` raíz ni de ningún workspace.**
  Directorio de trabajo: `/tmp/h18-fase3-pw` (fuera de `/Users/juanlopez/PERSONAL PROJECTS/01_Activos/PROYECTO_ALPHA`).
  `package.json` local a ese directorio: `playwright ^1.63.0` (resuelto a `1.63.0`) + `axe-core ^4.13.0`
  como `devDependencies`. Esto respeta el gate 4.2 de la constitución raíz (`/CLAUDE.md`) — ninguna
  dependencia del proyecto real fue tocada, instalada ni actualizada. `git status` en la raíz del repo
  confirma que `/tmp/h18-fase3-pw` no aparece en ningún `diff` ni `staged`.
- **Contra qué se corrió:** API real (`apps/api`, puerto 4000) y frontend real (`apps/web`, puerto
  3000) en local, contra la instancia real de PostgreSQL del proyecto (no una base de datos de prueba
  en memoria, no mocks). Tenant de prueba reutilizado de la sesión anterior — **no se creó uno
  nuevo, no se borró el existente**: slug `h18f3-crossbrowser`, id `cd5ed235-94e5-42ed-bd86-4ce34cc1bbe2`
  (`/tmp/h18-fase3-pw/tenant-create-response.json`), nombre `"H18F3 Cross-browser Verification"`
  (75 caracteres tras branding, usado además para probar el fallback tipográfico con nombre largo).
- Ningún archivo de `apps/`, `packages/` ni `docs/hitos/18c_*` fue modificado por esta verificación.
  Solo se leyó código para entender qué se estaba probando.

## 3. Resultado 1 — WebKit real (proxy de Safari): COMPLETO, OK

Heredado del intento anterior, no repetido (confirmado por inspección de los artefactos, sin necesidad
de re-ejecutar — resultado estable, sin cambios de código de por medio desde entonces).

Script: `/tmp/h18-fase3-pw/gap1-desktop-crossbrowser.js`. Resultado: `/tmp/h18-fase3-pw/gap1-results.json`.

| Tier | Ancho | Columna formulario | Panel visible | `aria-hidden` | Capturas |
|---|---|---|---|---|---|
| 1 — foto real | 1440px / 1600px | 960px (exacto) | sí | `"true"` | `webkit-tier1-real-photo-{1440,1600}.png` |
| 2 — logo + nombre tipográfico | 1440px / 1600px | 960px (exacto) | sí | `"true"` | `webkit-tier2-logo-typographic-{1440,1600}.png` |
| 3 — solo nombre tipográfico | 1440px / 1600px | 960px (exacto) | sí | `"true"` | `webkit-tier3-typographic-only-{1440,1600}.png` |

Sin errores de consola registrados (`consoleLog.webkit: []`). Confirma que el comportamiento no es
específico de Chromium/Blink: un segundo motor de renderizado independiente (WebKit) reproduce
exactamente el mismo layout, el mismo ancho de columna y el mismo `aria-hidden` en los 3 niveles de
degradación.

## 4. Resultado 2 — Firefox real: BLOQUEO DIAGNOSTICADO, no resoluble desde este entorno agente

### 4.1 Estado heredado

El intento anterior murió al lanzar Firefox vía Playwright:

```
browserType.launch: Failed to launch the browser process.
[pid=84054][err] *** You are running in headless mode.
[pid=84054][err] Could not find profile folder.
[pid=84054] <process did exit: exitCode=1, signal=null>
```

(log completo en `/tmp/h18-fase3-pw/gap1-results.json`, clave `blockers.firefox`).

### 4.2 Diagnóstico realizado en esta sesión

1. **Reproducido de forma directa**, fuera de Playwright: se invocó el binario
   `.../firefox-1543/firefox/Nightly.app/Contents/MacOS/firefox` directamente con `-headless -profile
   <dir-existente>`. Mismo error, **incluso con un directorio de perfil que sí existe de antemano** —
   descarta que sea un problema de creación de directorios temporales por parte de Playwright o de
   permisos de `$TMPDIR` (se confirmó además que `$TMPDIR` es escribible).
2. **Descartada una descarga corrupta de una sola revisión.** El caché de Playwright
   (`~/Library/Caches/ms-playwright/`) contenía dos instalaciones de Firefox: `firefox-1543` (la que
   pide `playwright@1.63.0`, según su `browsers.json`) y `firefox-1553` (una reinstalación del intento
   anterior, de una revisión distinta). **Ambas fallan de forma idéntica**, lo que descarta que sea un
   único paquete truncado — un `npx playwright install firefox --force` limpio ya se había intentado y
   no resolvió nada.
3. **Causa raíz identificada:** ambos bundles tienen la firma de código rota.
   `codesign -v Nightly.app` devuelve en los dos: `code has no resources but signature indicates they
   must be present`. `codesign -dv --verbose=4` muestra `flags=0x20002(adhoc,linker-signed)` (la firma
   declara que debe haber recursos sellados) pero `Sealed Resources=none` (no hay ninguno). Es decir: el
   binario de Firefox que Playwright empaqueta y descomprime llega con una firma ad-hoc que referencia
   un `_CodeSignature/CodeResources` que el proceso de descompresión de Playwright no está
   materializando correctamente en este SO. macOS (`Darwin 27.0`, build `26A428` — una versión muy
   reciente, de las llamadas "developer preview"/beta de ciclo) valida esa firma en tiempo de ejecución
   y el fallo se manifiesta de forma indirecta y confusa como "Could not find profile folder" en lugar
   de un bloqueo explícito de Gatekeeper.
4. **Fix técnico correcto identificado pero no ejecutado:** re-firmar el bundle ad-hoc
   (`codesign --force --deep -s - Nightly.app`) para regenerar el sello de recursos. Esta acción fue
   **bloqueada por el clasificador de permisos del propio entorno del agente** (categoría "Security
   Weaken" — modificar la firma de código de un binario descargado es, correctamente, una acción que
   ese entorno reserva para una decisión humana explícita, no para un agente autónomo). No se intentó
   ningún rodeo de esa denegación (ni variables de entorno para desactivar AMFI, ni relanzar el binario
   con el sandbox de bash desactivado): el aviso del propio entorno indica explícitamente no hacerlo, y
   la decisión de debilitar la verificación de firma de un binario de terceros no le corresponde a este
   agente.

### 4.3 Estado final y recomendación

**Firefox real queda sin verificar en este entorno**, con causa raíz identificada de forma inequívoca
(no es un misterio ni un "a veces falla"): es un problema de empaquetado de Playwright 1.63.0 +
interacción con la validación de firma de código de esta versión de macOS, reproducible al 100% con dos
instalaciones independientes.

**Recomendación al founder (una sola línea de comando, a ejecutar por una persona, no por el agente):**

```
codesign --force --deep -s - ~/Library/Caches/ms-playwright/firefox-1543/firefox/Nightly.app
```

Tras eso, repetir exactamente `gap1-desktop-crossbrowser.js` (ya escrito y no tocado) para obtener el
mismo checklist de 3 tiers × 2 anchos que ya existe para WebKit. Alternativa igual de válida y sin
riesgo de seguridad: una pasada manual con un Firefox de verdad (no headless) contra
`http://localhost:3000/h18f3-crossbrowser` con el servidor real corriendo — de hecho, para un tercer
motor de renderizado en un componente puramente visual/CSS (`min-width`, flexbox, `aria-hidden`), una
inspección manual de 5 minutos es evidencia tan válida como la automatizada, y evita por completo este
problema de infraestructura.

**No se borró ni se tocó ninguna de las dos instalaciones de Firefox en caché** — son artefactos de
Playwright fuera del repo, no parte del proyecto; quedan tal cual para que el founder decida.

## 5. Resultado 3 — Emulación de móvil (iPhone 14, viewport 390×664): COMPLETO, OK

Heredado del intento anterior, no repetido (mismo criterio que §3: sin cambios de código desde
entonces).

Script: `/tmp/h18-fase3-pw/gap2-mobile-emulation.js`. Resultado: `/tmp/h18-fase3-pw/gap2-results.json`.
Motor usado: **WebKit** con el descriptor de dispositivo `devices['iPhone 14']` de Playwright (UA,
viewport, `deviceScaleFactor: 3`, `hasTouch: true`, `isMobile: true`) — **es emulación de viewport/UA
sobre un motor de escritorio real, no un dispositivo físico ni una app iOS real.** Ver limitación
declarada en §7.

- Panel decorativo: invisible al cargar (`coverPanelVisible: false`) y sigue invisible tras completar
  el flujo (`coverPanelVisibleAfter: false`) — el split-screen nunca se activa por debajo de 1440px.
- Flujo completo de 4 pasos probado de extremo a extremo: selección de servicio → selección de horario
  (`10:30`) → honeypot verificado (`tabIndex="-1"`, `aria-hidden="true"`, valor vacío) → envío → el
  formulario desaparece y el cuerpo pasa a mostrar el estado de solicitud pendiente
  (`formGone: true`, `bodyContainsPendingOrSolicitud: true`).
- Sin errores (`errors: []`, `consoleErrors: []`).
- Capturas: `mobile-step1.png`, `mobile-step3.png`, `mobile-step4.png`.

## 6. Resultado 4 — Accesibilidad automatizada (axe-core): COMPLETO, OK

Heredado del intento anterior, no repetido.

Script: `/tmp/h18-fase3-pw/gap3-a11y.js` (axe-core cargado desde
`node_modules/axe-core/axe.min.js` local a `/tmp/h18-fase3-pw`, **nunca desde una CDN, nunca añadido al
repo**). Resultado: `/tmp/h18-fase3-pw/gap3-results.json`. Motor: WebKit, viewport 1600×900 (split
activo).

- **Tier 1 (foto real) y Tier 3 (solo tipográfico):** `axe.run()` → **0 violaciones, 33 checks
  superados** en ambos.
- Panel decorativo confirmado `aria-hidden="true"` en el DOM real evaluado.
- **Barrido manual de foco de teclado:** 20 pulsaciones de Tab recorridas (`focusWalk`), el foco
  **nunca entró en el panel decorativo** (`focusEverEnteredPanel: false`).
- **Nombre del negocio no duplicado en el árbol de accesibilidad:** aparece 3 veces en el texto visible
  de la página pero solo 2 veces en el árbol de accesibilidad real (`ariaSnapshotTier1`/`ariaSnapshotTier3`
  — cabecera + H1), confirmando que la tercera aparición visible (dentro del panel decorativo) está
  correctamente excluida por `aria-hidden` y no genera ruido para un lector de pantalla.
- Capturas: `a11y-tier1-1600.png`, `a11y-tier3-1600.png`.

## 7. Limitaciones declaradas honestamente

- **Móvil (§5) es emulación de Playwright (UA + viewport + touch flags sobre WebKit de escritorio),
  no un dispositivo físico iOS/Android real ni Safari real en un iPhone.** No cubre comportamientos
  específicos de hardware/OS real (gestos táctiles nativos, teclado virtual real empujando el layout,
  Safari real en iOS con sus políticas de memoria/rendering distintas de WebKit de escritorio).
- **La accesibilidad automatizada (axe-core) no sustituye una pasada con lector de pantalla real**
  (VoiceOver en macOS/iOS, NVDA/JAWS en Windows). axe-core detecta violaciones de reglas WCAG
  programáticamente verificables (contraste, atributos ARIA, estructura), pero no verifica la
  experiencia de navegación real ni el fraseo/orden de lectura tal como lo anuncia un lector de pantalla
  de verdad.
- **Firefox real (Gecko) queda sin verificar en este entorno**, por el bloqueo de firma de código
  descrito en §4 — causa raíz identificada, fix identificado, no ejecutado por decisión correcta del
  entorno del agente (acción de seguridad que corresponde a una persona).
- Ningún navegador "Safari real" (aplicación Safari.app scriptable) fue usado — WebKit vía Playwright es
  el proxy estándar de la industria para esto en macOS sin licencia de Xcode/Safari Technology Preview
  dedicada a automatización.

## 8. `npm run verify`

Ejecutado desde la raíz del repo (`/Users/juanlopez/PERSONAL PROJECTS/01_Activos/PROYECTO_ALPHA`), por
primera vez en esta Fase 3 (el intento anterior nunca llegó a correrlo). Resultado: **verde, sin tocar
ningún archivo de producto** — solo se leyó código para el diagnóstico de §4.

```
> npm run verify
> npm run typecheck && npm run lint:server && npm run lint:client && npm test && npm run build:server && npm run build:client

✓ typecheck (apps/api tsc --noEmit, apps/web next typegen + tsc --noEmit) — sin errores
✓ lint:server (eslint src, apps/api) — sin errores
✓ lint:client (eslint, apps/web) — sin errores
✓ test — 335 tests, 46 suites, 335 pass, 0 fail, 0 cancelled, 0 skipped
✓ build:server (tsc, apps/api) — sin errores
✓ build:client (next build, apps/web, Next.js 16.3.5 Turbopack) — compilado, 11 rutas generadas
```

Salida completa conservada en `/tmp/h18-fase3-pw/npm-verify-output.log` (fuera del repo, solo como
evidencia de sesión).

## 9. Limpieza al terminar

- Ningún servidor de desarrollo (`next dev`, API local) fue iniciado por esta sesión — no había nada que
  cerrar (`ps aux` confirma cero procesos `next dev`/`node.*server`/Playwright huérfanos al finalizar).
- El binario de Firefox se invocó directamente (fuera de Playwright) solo para diagnóstico; cada
  proceso lanzado se esperó o se mató explícitamente antes de continuar, sin dejar huérfanos.
- Directorios de perfil de prueba creados por esta sesión (`manual-profile3`, `manual-profile4`,
  `manual-profile-1553`) eliminados de `/tmp/h18-fase3-pw` al cerrar.
- **Tenant `h18f3-crossbrowser` en PostgreSQL real: intacto, no tocado, no borrado** (borrar datos reales
  requiere aprobación explícita del founder — gate 1 de la constitución raíz — y no era necesario para
  esta tarea).
- Playwright y axe-core siguen sin aparecer en ningún `package.json` del repo — confirmado con
  `git status`/`git diff` en la raíz antes de cerrar.

## 10. Checklist final

- [x] WebKit real (proxy Safari): 3 tiers de degradación × 2 anchos, columna 960px, `aria-hidden`
      confirmado, sin errores de consola.
- [ ] **Firefox real: NO cerrado.** Causa raíz diagnosticada con precisión (firma de código rota en el
      bundle de Firefox que descarga Playwright 1.63.0, reproducible en 2 instalaciones independientes,
      confirmada con `codesign`/`spctl`). Fix identificado (`codesign --force --deep -s -`), bloqueado
      por el clasificador de seguridad del entorno del agente — requiere una persona. Recomendación
      alternativa sin riesgo: pasada manual de 5 minutos con Firefox real.
- [x] Emulación de móvil (iPhone 14 / WebKit, 390×664): panel invisible antes/después, flujo de 4 pasos
      + honeypot sin regresión.
- [x] Accesibilidad automatizada (axe-core): 0 violaciones, 33 checks en 2 tiers; foco de teclado (20
      tabs) nunca entra en el panel; nombre del negocio no duplicado en el árbol de accesibilidad.
- [x] Limitaciones de móvil (emulación, no dispositivo físico) y de a11y (automatizada, no lector de
      pantalla real) declaradas explícitamente, no omitidas.
- [x] `npm run verify` corrido por primera vez en esta fase: typecheck + lint (servidor y cliente) +
      335 tests + build (servidor y cliente), todo en verde, sin tocar código de producto.
- [x] Playwright y axe-core siguen fuera de `package.json` en todo el repo (gate 4.2 respetado).
- [x] Tenant de prueba reutilizado, no borrado (gate 1 respetado).
- [x] Sin procesos huérfanos al cerrar la sesión.
