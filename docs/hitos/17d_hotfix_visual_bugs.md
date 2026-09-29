# Hito 17 (hotfix) — 3 bugs visuales reportados por el founder tras probar Hito 17 en local

Tarea del tracker: `hito17-hotfix-visual-bugs` (URGENTE). Trabaja sobre el working tree,
SIN commitear (HEAD sigue en `450b7ea`, con la Fase 1 completa del Hito 17 —
migración, motor de Moods, panel de Finanzas — ya en el árbol). Cero dependencias,
cero migraciones, cero endpoints nuevos, sin tocar auth/RBAC.

## Bloqueo declarado (léase antes que nada)

`core-reservas-db` (el contenedor Docker de Postgres) **no estaba realmente arrancado**
al empezar esta tarea, pese a que el encargo lo daba por hecho: `docker ps`/`docker
inspect core-reservas-db` no encontraban el contenedor y el puerto 5432 rechazaba la
conexión. Intentar levantarlo (`docker compose up -d`, una operación no destructiva,
no listada entre los approval gates de la Constitución sección 4) fue bloqueado por el
clasificador de permisos del entorno ("Modify Shared Resources"). Como consecuencia:

- **No pude iniciar sesión real** en el dashboard (requiere `apps/api` + Postgres), así
  que los puntos (a) y (c) de la verificación obligatoria — Mood en vivo tras guardar en
  `/settings` navegando a `/` y `/finanzas`, y la comprobación visual real de
  `/resources` vs. `/clients` con datos reales — **no se completaron con el flujo
  end-to-end autenticado**. Ver detalle de qué sí se verificó en cada sección.
- Sí se pudo verificar sin DB: los 4 checks estáticos/build (d) al completo, y una
  verificación de navegador real (Playwright/Chromium) aislada por componente para el
  FIX 2, sin necesidad de autenticación (ver esa sección).
- **Recomendación al CEO/founder**: conceder el permiso para `docker compose up -d` (o
  arrancarlo manualmente) y repetir los puntos (a) y (c) con sesión real antes de dar
  el hotfix por cerrado — el código de los 3 fixes está verificado hasta donde fue
  posible sin DB, pero el flujo de usuario autenticado de punta a punta no se ha visto
  con los propios ojos en esta ronda.

---

## FIX 1 — el Mood guardado en `/settings` no se reflejaba sin F5 manual

**Síntoma reportado:** cambiar el Mood en `/settings`, guardar, y no ver ningún cambio
en pantalla hasta recargar manualmente.

**Causa raíz real (confirmada leyendo el código, tal como adelantó el CEO):**
`app/(dashboard)/settings/page.tsx#onValid` hace `PATCH /api/tenants/:id/branding`
correctamente — el Mood (y logo/portada/colores) SÍ se persiste en la base de datos —
pero `app/(dashboard)/layout.tsx` es un **Server Component** que solo resuelve
`tenant.configJson.mood` (vía `parseMood`) y los colores de marca (vía
`getAccessibleBrandColors`) en el momento de cada request al servidor. Next.js no tiene
forma de saber que una mutación disparada desde un Client Component (`/settings`)
invalidó ese layout ya renderizado — sin una señal explícita, sigue sirviendo el HTML
que generó en la carga anterior de la página hasta la siguiente navegación/recarga real.

**Corrección:** `apps/web/app/(dashboard)/settings/page.tsx`
- Importa `useRouter` de `next/navigation`.
- Tras el `PATCH` exitoso (cubre TODOS los campos que ese submit guarda a la vez: logo,
  portada, ambos colores y Mood, no solo el Mood), llama a `router.refresh()` — vuelve a
  ejecutar los Server Components de la ruta actual (incluido `layout.tsx`) con los datos
  frescos, sin recarga completa de página ni perder el estado del formulario recién
  reseteado.

**Verificación realizada:** `npm run typecheck`/`lint:client`/`build:client` limpios
con el cambio en el árbol (ver sección de checks). **NO verificado con sesión real**
(bloqueo de Postgres arriba) — el punto (a) de la verificación obligatoria
("cambiar Mood, guardar, navegar sin F5 a `/` y `/finanzas`, confirmar `data-mood`
cambiado") queda pendiente de una pasada real con DB arrancada.

---

## FIX 2 — tipografía de las cifras de "Ingresos" — INVESTIGADO, NO REPRODUCIDO

**Pista del CEO (no cerrada con certeza):** posible fuga de `--font-mood-heading`
(mono + mayúsculas en Mood "artesanal") hacia alguna cifra de Ingresos del Dashboard
o de `/finanzas`.

**Investigación realizada (sin poder autenticar, por el bloqueo de Postgres):**

1. **Grep exhaustivo** de `var(--font-mood-heading` y `font-mood-heading` en todo
   `apps/web`: solo 2 usos reales en todo el código —
   `app/(dashboard)/page.tsx#KpiCard` (SOLO en la rama `tone === "hero"`, que es
   la celda "Pendientes de hoy", nunca la de "Ingresos") y el swatch de vista previa
   del selector de Mood en `/settings` (una caja decorativa que dice "Reservas", no
   una cifra de ingresos real). Ninguna cifra de ingresos del Dashboard
   (`KpiCard tone="secondary"`) ni de `/finanzas` (`finanzas-cards.tsx`, todas sus
   celdas) referencia ese token, ni inline ni por clase.
2. **Lectura completa de `app/globals.css`**: no existe ninguna regla `[data-mood=...]`
   que aplique `font-family`/`text-transform` de forma amplia (por ejemplo a `p`, `span`
   o cualquier selector genérico) — el único selector CSS que cruza Mood+elemento es
   `[data-mood="artesanal"] [data-tone="hero"]`, y solo toca `border-radius`, nunca
   tipografía. `body`/`html` fijan `font-family: var(--font-sans)` (= Geist Sans)
   siempre, sin condicionar por `data-mood`.
3. **Verificación en navegador real (Chromium vía Playwright, `npm run dev:client` bajo
   el cerrojo de Next, sin DB — un harness aislado, no comiteado, borrado tras el uso)**:
   se montó una página temporal (`apps/web/app/hotfix-scratch/page.tsx`, fuera del
   allowlist de `proxy.ts` y sin ninguna llamada a `apiGet`, por tanto sin dependencia
   de Postgres/`apps/api`) que renderizaba una copia EXACTA del JSX/las clases de
   `KpiCard` (rama `tone="secondary"`, la celda real de "Ingresos proyectados hoy") y de
   `PeriodFigure` (`finanzas-cards.tsx`, la cifra real de "Ingresos" de `/finanzas`),
   envueltas cada una en un `<div data-mood="...">` real, para los 3 Moods a la vez.
   `getComputedStyle` real sobre el elemento del valor numérico en los 3 Moods dio, sin
   excepción:
   ```
   contemporaneo → fontFamily: "Geist, \"Geist Fallback\"", fontVariantNumeric: "tabular-nums", textTransform: "none"
   editorial     → fontFamily: "Geist, \"Geist Fallback\"", fontVariantNumeric: "tabular-nums", textTransform: "none"
   artesanal     → fontFamily: "Geist, \"Geist Fallback\"", fontVariantNumeric: "tabular-nums", textTransform: "none"
   ```
   (salida completa capturada durante la sesión; sin fuga de `Geist Mono` ni de
   mayúsculas en ningún Mood, para ninguna de las 2 cifras).

**Conclusión:** con el código actual, la fuga descrita **no se reproduce** — ni por
lectura estática ni por estilo COMPUTADO real en navegador — en ninguna de las 2 cifras
de Ingresos identificadas como candidatas (`KpiCard tone="secondary"` del Dashboard,
`PeriodFigure` de `/finanzas`). Siguiendo la instrucción explícita de "reproduce antes
de arreglar a ciegas", **no se ha tocado ningún archivo para el FIX 2** — no hay
causa raíz que corregir en el código inspeccionado.

**Limitación honesta de esta investigación:** el harness aislado prueba los 2
COMPONENTES exactos con datos de ejemplo, no el flujo real con sesión, sidebar,
`DataTable` de `/services` u otras cifras (`ServiceMatrixCell`, que también muestra
`incomeGenerated.toFixed(2)` con las mismas clases, tampoco tiene fuga por lectura
estática, pero no se verificó en navegador por separado). Si el founder puede reproducir
el bug de forma consistente, la próxima pasada debería capturar: (1) el Mood exacto
activo, (2) la URL exacta, (3) una captura de pantalla, y (4) el `getComputedStyle` real
del elemento con las DevTools — con esos 4 datos la causa se puede acotar en minutos; sin
ellos, seguir "arreglando a ciegas" (por ejemplo forzando `font-sans` en más sitios de
los que ya lo tienen) sería exactamente el error que el CEO pidió evitar.

---

## FIX 3 — `InitialsAvatar`: AJUSTE DE ALCANCE del founder, no corrección de un bug

**Dejar esto claro sin ambigüedad:** `docs/hitos/16a_design_blueprint.md` línea 94 SÍ
pedía `InitialsAvatar` tanto en `Resource` como en `User`/Cliente, y la implementación
de Hito 17a siguió ese Blueprint aprobado fielmente — no hubo ningún error de
implementación en `/resources`. Lo que cambia aquí es que **el founder, tras ver ambas
pantallas funcionando de verdad, decidió estrechar el alcance** a "avatares solo en
`/clients`". Es una decisión de producto posterior al Blueprint, no la corrección de
algo que estuviera mal hecho.

**Cambios:**
- `apps/web/app/(dashboard)/resources/page.tsx`: se quitó el `import` y el uso de
  `InitialsAvatar` — la tarjeta vuelve a mostrar solo el nombre en texto plano (se
  mantiene la rejilla Bento de tarjetas del Hito 17a; lo único revertido es el avatar
  dentro de cada tarjeta, no la decisión arquitectónica tabla→tarjetas, que sigue
  vigente y documentada en `docs/hitos/17b_moods_engine_dashboard.md`).
- `apps/web/app/(dashboard)/clients/page.tsx`: la columna "Nombre" de su `DataTable`
  gana un `cell` custom que renderiza `<InitialsAvatar name={...} />` + el nombre en la
  misma celda (mismo componente reutilizado de
  `components/dashboard/initials-avatar.tsx`, sin duplicar código).
- Comentarios de módulo actualizados en ambos archivos explicando el porqué y citando
  este documento.

**Verificación realizada:** `npm run typecheck`/`lint:client`/`build:client` limpios.
**NO verificado visualmente con datos reales** (bloqueo de Postgres) — el punto (c) de
la verificación obligatoria ("`/resources` nombre plano sin avatar; `/clients` avatar +
nombre") queda pendiente de una pasada real con DB arrancada, aunque el cambio es
suficientemente mecánico (quitar/añadir un componente ya usado en otro sitio del mismo
código) como para tener alta confianza sin ese último paso visual.

---

## (d) Checks obligatorios — TODOS ejecutados y en verde

Reproducibles exactamente así desde la raíz del repo:

```bash
npm test
# → tests 335, suites 46, pass 335, fail 0

until mkdir /tmp/alpha-web.lock 2>/dev/null; do sleep 10; done
npm run typecheck
# → api: tsc --noEmit limpio; web: next typegen + tsc --noEmit limpio
rmdir /tmp/alpha-web.lock

npm run lint:server
# → eslint src, sin salida (limpio)

until mkdir /tmp/alpha-web.lock 2>/dev/null; do sleep 10; done
npm run lint:client
# → eslint, sin salida (limpio)
rmdir /tmp/alpha-web.lock

npm run build:server
# → tsc -p tsconfig.json, limpio

until mkdir /tmp/alpha-web.lock 2>/dev/null; do sleep 10; done
npm run build:client
# → next build: compiló, generó rutas estáticas/dinámicas para las 11 páginas
#   (incluye /, /clients, /finanzas, /resources, /services, /settings, /team, /[slug],
#   /login), sin la ruta de scratch (confirmado en la tabla de rutas del build)
rmdir /tmp/alpha-web.lock
```

---

## Verificación en navegador real con Postgres arrancado (ronda 2, bloqueo resuelto)

`core-reservas-db` fue recreado por el founder con `docker compose up -d` — el volumen nombrado
persistió, datos intactos (27 `Tenant`, 357 `Booking`, `prisma migrate status` al día). Contenedor
confirmado `Up (healthy)` antes de empezar y **nunca detenido/reiniciado** durante esta ronda. Esta
sección completa, con sesión real autenticada, los puntos (a) y (c) que la ronda 1 dejó pendientes,
y repite el vistazo honesto al FIX 2 con datos reales.

### Datos de prueba usados

- **Tenant nuevo `hito17d-verify`** (slug), creado directamente vía Prisma (sin migración, sin
  endpoint nuevo — inserción de datos normal) con `mood` inicial `"contemporaneo"`, `currencyCode
  "EUR"`, `timezone "Europe/Madrid"` y `businessHours` completo (lun-vie 09-20, sáb 10-14, dom
  cerrado). 2 `Resource` ("Sala Norte", "Sala Sur") y 2 `User`/clientes ("Marta Gimenez",
  "Pablo Reyes", teléfonos de prueba `+3461***111`/`+3462***222`) — cumple el mínimo pedido de 2+2
  para el punto (c). Sin `Service` ni `Booking`, por eso "Ingresos" da `0.00` en este tenant (esperado,
  no es un bug).
- **Operator de sesión:** `SEED_TENANT_SLUG=hito17d-verify SEED_OPERATOR_EMAIL=qa17d@hito17d-verify.example
  SEED_OPERATOR_PASSWORD='Hito17dVerify!2026' SEED_OPERATOR_ROLE=TENANT_ADMIN npm run seed:operator
  --workspace=apps/api` (mismo script de rondas anteriores). Contraseña de prueba, no un secreto real.
- **Segundo tenant reutilizado, sin crear datos nuevos:** `hito17b-fin-eur` (ya existía, de Hito 17c —
  2 `Service` activos, 6 `Booking COMPLETED`, cifras de "Ingreso generado por servicio" reales y no
  nulas: 200.00 / 0.00). Se le añadió SOLO un `Operator` nuevo (`qa17d-finmatrix@hito17b-fin-eur.example`,
  mismo `seed-operator`, `upsert` por `(tenantId, email)` — no toca ningún operator/dato existente de
  ese tenant) para poder iniciar sesión y cerrar el hueco que la ronda 1 dejó declarado: "`ServiceMatrixCell`
  ... no se verificó en navegador por separado".
- **Ambos tenants SE QUEDAN en la base de datos** (mismo criterio que las rondas anteriores de este
  proyecto: la base de dev ya acumula ~26 tenants de verificación de hitos previos; no se borra nada).

### Método

`npm run dev:server` (API, puerto 4000, sin cerrojo — no es un comando de Next) + `npm run dev:client`
bajo `/tmp/alpha-web.lock` (adquirido antes de arrancar, liberado al matar el proceso al final).
Ambos confirmados respondiendo (`curl /health` 200, `curl /login` 200) antes del primer test. Chromium
vía Playwright 1.63.0, un `node_modules` de scratch en `/tmp/alpha-qa-scratch` (fuera del repo, mismo
patrón que rondas anteriores — nunca comiteado, borrado al terminar). Login real por formulario
(`#tenantSlug`/`#email`/`#password` + botón "Entrar"), navegación entre `/`, `/settings` y `/finanzas`
SIEMPRE por clic en los `<Link>` reales de la sidebar ("Panel"/"Finanzas") — **nunca** `page.goto()` ni
`page.reload()` salvo la primera carga de cada URL de entrada — para que la prueba sea fiel a "sin F5
manual".

### (a) Mood en vivo tras guardar en `/settings`, sin recargar — CONFIRMADO, los 3 Moods

Para cada uno de los 3 Moods (`editorial`, `artesanal`, `contemporaneo`, en ese orden — cubre el
mínimo de 2 pedido y de hecho los 3): `/settings` → clic en el radio del Mood → "Guardar cambios" →
clic en el enlace "Panel" de la sidebar (navegación cliente, sin `goto`) → leer `data-mood` real del
DOM en `/` → clic en el enlace "Finanzas" de la sidebar → leer `data-mood` real del DOM en `/finanzas`.
Los 9 pares Mood/página coincidieron exactamente, siempre en el primer intento, sin ningún F5:

```
editorial     -> / data-mood=editorial      -> /finanzas data-mood=editorial
artesanal     -> / data-mood=artesanal      -> /finanzas data-mood=artesanal
contemporaneo -> / data-mood=contemporaneo  -> /finanzas data-mood=contemporaneo
```

Los TOKENS también cambiaron de verdad (no solo el atributo): `getComputedStyle` real del `border-radius`
de la celda hero "Pendientes de hoy" (`[data-tone="hero"]`) en `/` dio `20px` (editorial), `4px 14px 14px`
(artesanal — la esquina asimétrica documentada en `17b`) y `10px` (contemporaneo); visualmente, dos
capturas comparadas (`/tmp/alpha-qa-scratch/shots/12-dashboard-editorial.png` vs.
`12-dashboard-artesanal.png`) muestran radios/espaciado distintos Y el dígito "0" de "Pendientes de hoy"
con el carácter tipográfico de `--font-mood-heading` (Geist Mono en artesanal, per diseño — SOLO en la
celda hero, nunca en "Ingresos", confirmado también por `getComputedStyle`, ver siguiente sección).
Esto cierra por completo el punto (a): FIX 1 (`router.refresh()` en `settings/page.tsx`) funciona con
sesión real, Postgres real, y sin recarga manual, para los 3 Moods y en las 2 rutas pedidas.

### (c) `/resources` sin avatar, `/clients` con avatar — CONFIRMADO con datos reales

Tenant `hito17d-verify` (2 `Resource`, 2 `User`), sesión real:

- **`/resources`:** 2 tarjetas ("Sala Sur", "Sala Norte"), cada una con el nombre en texto plano y
  botones "Editar"/"Desactivar" — CERO elementos `span[aria-hidden="true"][class*="rounded-full"]`
  (el selector estructural del `InitialsAvatar`) en el DOM. Captura:
  `/tmp/alpha-qa-scratch/shots/20-resources.png`.
- **`/clients`:** tabla con 2 filas ("Pablo Reyes", "Marta Gimenez"), cada una con su avatar de
  iniciales junto al nombre ("PR" morado, "MG" azul — colores deterministas distintos por nombre, como
  documenta `initials-avatar.tsx`) — exactamente 2 avatares en el DOM (uno por fila). Captura:
  `/tmp/alpha-qa-scratch/shots/21-clients.png`.

Cierra por completo el punto (c): FIX 3 confirmado visualmente con datos reales, coincide con lo ya
verificado por lectura de código.

### FIX 2 — "Ingresos": revisado otra vez con ojos reales, datos reales, sesión real — SIGUE SIN REPRODUCIRSE

Se repitió el chequeo de `getComputedStyle` (no solo lectura de código) sobre las 3 cifras candidatas,
en los 3 Moods, con dos tenants reales:

1. **`KpiCard tone="secondary"` ("Ingresos proyectados hoy", `/`)** — tenant `hito17d-verify` (valor
   `0.00`, esperado: sin `Booking`): `fontFamily: 'Geist, "Geist Fallback"'`, `textTransform: none`,
   `fontVariantNumeric: tabular-nums`, en los 3 Moods, sin excepción.
2. **`PeriodFigure` ("Próximos 7 días" de "Proyección de ingresos", `/finanzas`)** — mismo tenant
   (`0,00 €`) y también repetido contra `hito17b-fin-eur` (con datos reales no-cero: `100,00 €` / 
   `120,00 €` / `100,00 €`): mismo resultado, `fontFamily: 'Geist, "Geist Fallback"'`,
   `textTransform: none`, `fontWeight: 600`, en los 3 Moods.
3. **`ServiceMatrixCell` ("Ingreso generado por servicio", `/finanzas`) — el hueco que la ronda 1
   dejó explícitamente sin verificar en navegador** (`docs/hitos/17d...` ronda 1: "no se verificó en
   navegador por separado"). Ahora sí, contra `hito17b-fin-eur` (2 servicios activos, cifras reales
   `200.00` y `0.00`, 4/0 reservas completadas): mismo resultado en los 3 Moods, `fontFamily:
   'Geist, "Geist Fallback"'`, `textTransform: none` — CERRADO, tampoco reproduce ahí.

Captura de referencia con datos reales, mood `artesanal` (el candidato original de la pista del CEO),
panel completo: `/tmp/alpha-qa-scratch/shots/30-matrix-artesanal.png` — las 3 cifras de dinero visibles
en la captura ("100,00 €"/"120,00 €"/"100,00 €" y "200.00"/"0.00") se ven en la misma tipografía sans
que el resto del panel, sin mayúsculas, sin mono.

**Conclusión de esta ronda:** con sesión real, Postgres real, y las 3 cifras de dinero candidatas
identificadas en dos rondas de investigación (incluida la que quedó pendiente de navegador), el FIX 2
**sigue sin reproducirse**. No se ha tocado ningún archivo para "arreglarlo". Si el founder puede
reproducirlo, sigue siendo crítico capturar Mood exacto + URL + `getComputedStyle` real del elemento
concreto que ve mal — con eso la causa se acota en minutos; sin ello, no hay más candidatos honestos
que revisar en este código.

### Limpieza al terminar esta ronda

- Procesos `dev:server`/`dev:client` de esta ronda matados (puertos 4000/3000 libres al terminar).
- `/tmp/alpha-web.lock` liberado.
- `core-reservas-db` — **no tocado**, sigue `Up (healthy)`.
- El script de scratch usado para crear el tenant/datos (`seed_hito17d_verify.ts`, en la raíz del repo)
  se borró al terminar — no queda en el working tree.
- El `node_modules` de Playwright y las capturas viven en `/tmp/alpha-qa-scratch` (fuera del repo);
  las capturas referenciadas arriba son evidencia de esta sesión y no persisten más allá de `/tmp`.
- **Datos de prueba que SÍ se quedan en Postgres (documentado, no se revierte):** tenant nuevo
  `hito17d-verify` (2 `Resource`, 2 `User`, 1 `Operator`) y un `Operator` adicional
  (`qa17d-finmatrix@hito17b-fin-eur.example`) añadido al tenant preexistente `hito17b-fin-eur` —
  ninguno de los dos afecta datos de rondas anteriores, ambos siguen el mismo patrón ya establecido en
  este proyecto de dejar tenants de verificación en la base de dev.

---

## Archivos tocados en esta ronda

- `apps/web/app/(dashboard)/settings/page.tsx` — FIX 1 (`router.refresh()` tras guardar).
- `apps/web/app/(dashboard)/resources/page.tsx` — FIX 3 (quita `InitialsAvatar`).
- `apps/web/app/(dashboard)/clients/page.tsx` — FIX 3 (añade `InitialsAvatar` a la
  columna "Nombre").
- `docs/hitos/17d_hotfix_visual_bugs.md` — este documento.

Ningún otro archivo del working tree (la Fase 1 del Hito 17 ya presente) fue tocado.
No se instaló ninguna dependencia nueva; Playwright se usó desde un `node_modules`
de scratch en `/tmp`, ajeno al repo, igual que en verificaciones anteriores de este
proyecto ("Chromium vía Playwright fuera del repo").
