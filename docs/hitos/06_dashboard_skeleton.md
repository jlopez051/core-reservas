Documento de Cierre: Hito 6 - Esqueleto del Dashboard (`apps/web`)
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 6 (Login + shell privado del dashboard — sin pantallas de negocio)
Estado: Completado y Aprobado (revisado y verificado independientemente por
  el CEO — ver commit de este hito). El hallazgo de infraestructura de la
  sección 7.0 fue corregido y el flujo completo re-verificado contra el
  contenedor Docker real antes de aceptar este hito — ver sección 7.0.1.

## 1. Resumen del Hito

Primera vez que se toca `apps/web` desde el scaffold de `create-next-app`
de Hito 1. Implementa exactamente el plan ya aprobado por el founder (dos
consultas previas, Diseño/UX y Developers): página de login (`/login`),
guardia real del dashboard privado (`/`, sin prefijo), un mecanismo de
theming por tenant server-side con corrección automática de contraste
WCAG, y el shell estructural del dashboard (sidebar colapsable,
accesible) — **sin ninguna pantalla de negocio** (reservas, recursos,
servicios, usuarios, operadores quedan para un hito posterior).

`apps/api` solo cambió en lo explícitamente permitido: mover
`SESSION_COOKIE_NAME` a `packages/types` (ver sección 9).

## 2. Verificación de APIs antes de codificar (Next.js 16 / Tailwind v4)

`apps/web/AGENTS.md` (generado por `next dev`) advierte explícitamente que
Next.js 16 tiene cambios incompatibles respecto a versiones anteriores.
Antes de escribir código se verificó contra la documentación oficial
vigente (no memoria entrenada):

- **`proxy.ts`** (reemplazo de `middleware.ts`, confirmado en
  `node_modules/next/dist/build/index.js` y en
  https://nextjs.org/docs/app/api-reference/file-conventions/proxy,
  versión de docs `16.3.5`, fetched 2026-09-16): exporta una función
  `proxy` (o default export), recibe `NextRequest`, `request.cookies.has(name)`
  para comprobar presencia de cookie, `NextResponse.redirect(...)`, y un
  `export const config = { matcher: [...] }`. Runtime Node.js por defecto
  (no Edge).
- **`cookies()`** de `next/headers` (docs `16.3.5`): función `async`,
  `await cookies()`, método `.toString()` para reconstruir el header
  `Cookie` en un `fetch` servidor-a-servidor manual (usado en
  `lib/api-server.ts`).
- **`next.config.ts#rewrites()`**: firma `async rewrites() { return [{ source, destination }] }`
  sin cambios respecto a versiones anteriores, confirmado en
  https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites.
- **shadcn/ui CLI (`shadcn@4.21.0`)**: confirmado soporte nativo de
  Tailwind v4 (`@theme`, CSS-first, sin `tailwind.config.js`) y React 19
  vía búsqueda web; el propio comando `shadcn init` detectó
  automáticamente "Tailwind CSS v4" en este proyecto.

## 3. Dependencias instaladas (aprobadas)

Lista exacta en `apps/web/package.json` tras esta sesión:

**`dependencies`:**
- `@core-reservas/types` (workspace interno, `*`)
- `class-variance-authority@^0.7.1`
- `clsx@^2.1.1`
- `radix-ui@^1.6.7` (paquete unificado — la CLI de shadcn actual instala
  todas las primitivas Radix bajo este único paquete, en vez de múltiples
  `@radix-ui/react-*` sueltos como en versiones anteriores de la
  herramienta; es la forma actual de "primitivas de Radix que sus
  componentes usen")
- `tailwind-merge@^3.7.0`
- `react-hook-form@^7.88.0`
- `zod@^4.6.5`
- `@tanstack/react-table@^9.2.4`
- `react-day-picker@^10.0.1`
- `next@16.3.5`, `react@19.2.8`, `react-dom@19.2.8` (ya existían del
  scaffold de Hito 1)

**`devDependencies`:** se añadió `shadcn@^4.21.0` (la CLI en sí — es una
herramienta de build-time, no runtime, igual que `tailwindcss`/`typescript`
que ya vivían aquí desde Hito 1).

Todas coinciden exactamente con la lista aprobada por el founder: "shadcn/ui
completo con su ecosistema: primitivas de Radix que sus componentes usen,
`react-hook-form`, `zod`, `@tanstack/react-table`, `react-day-picker`,
`class-variance-authority`, `clsx`, `tailwind-merge`".

### 3.1. Desviación detectada y corregida: baseline de `shadcn init`

`npx shadcn@latest init -b radix` (preset "Nova", el único ofrecido de
forma no interactiva razonable) instaló, por defecto, tres paquetes que
**no** estaban en la lista aprobada:

- `cn@0.3.0` — un paquete que envuelve `clsx`+`tailwind-merge`, en vez de
  las dos librerías aprobadas individualmente.
- `lucide-react` — librería de iconos, metadata por defecto del preset
  (`iconLibrary: "lucide"` en `components.json`), pero el componente
  `Button` generado no la importa en ningún punto.
- `tw-animate-css` — utilidades de animación, tampoco referenciadas por
  `Button`.

Ninguno de los tres está en la lista de dependencias aprobadas, y el
componente `Button` no necesita ninguno de ellos para funcionar. Se
corrigió antes de avanzar (governance gate de CLAUDE.md sección 4:
"Ninguna dependencia adicional sin pedir aprobación"):

1. `npm uninstall lucide-react tw-animate-css cn --workspace=apps/web`.
2. `npm install clsx tailwind-merge --workspace=apps/web` (ambos ya
   aprobados).
3. `apps/web/lib/utils.ts` reescrito a mano con el patrón estándar de
   shadcn (`twMerge(clsx(inputs))`) en vez de re-exportar el paquete `cn`.
4. `apps/web/components/ui/button.tsx`: `import { cn } from "cn"` →
   `import { cn } from "@/lib/utils"`.
5. `apps/web/app/globals.css`: se quitó `@import "tw-animate-css";`.
6. `apps/web/package.json`: `shadcn` movido a `devDependencies` (es la
   CLI, no runtime).

`git diff -- apps/web/package.json` (tras la corrección) solo muestra las
dependencias explícitamente aprobadas más `shadcn` (CLI, devDependency).

## 4. Estructura de archivos (nuevos/modificados en `apps/web`)

```
apps/web/
├── proxy.ts                              # NUEVO
├── next.config.ts                        # MODIFICADO (+ rewrites)
├── components.json                       # NUEVO (shadcn init)
├── app/
│   ├── layout.tsx                        # MODIFICADO (solo metadata title/description)
│   ├── globals.css                       # MODIFICADO (bug de font-family + design tokens)
│   ├── page.tsx                          # ELIMINADO (placeholder de create-next-app;
│   │                                     #   (dashboard)/page.tsx pasa a ser dueño de "/")
│   ├── (auth)/login/page.tsx             # NUEVO
│   └── (dashboard)/
│       ├── layout.tsx                    # NUEVO — guardia real + theming server-side
│       └── page.tsx                      # NUEVO — placeholder "Bienvenido, {role}"
├── components/
│   ├── ui/button.tsx                     # NUEVO (shadcn add — único componente shadcn de este hito)
│   └── dashboard/
│       ├── sidebar.tsx                   # NUEVO
│       └── logout-button.tsx             # NUEVO
└── lib/
    ├── api-server.ts                     # NUEVO — server-only
    ├── contrast.ts                       # NUEVO — funciones puras WCAG
    ├── session-context.tsx               # NUEVO — SessionProvider + useSession()
    └── utils.ts                          # NUEVO (shadcn init, reescrito — ver 3.1)
```

Root layout: **uno solo** (`app/layout.tsx`), sin cambios de estructura,
solo el `<title>`/`description` (antes el boilerplate de `create-next-app`).

## 5. Backend (`apps/api`) — único cambio permitido

- `packages/types/src/index.ts`: se añadió `export const SESSION_COOKIE_NAME = "core_reservas_session";`.
- `apps/api/src/utils/cookies.ts`: `import { SESSION_COOKIE_NAME } from "@core-reservas/types";`
  y `export { SESSION_COOKIE_NAME };` en vez de declarar el string
  localmente. **Ningún otro cambio** — `git diff -- apps/api` (ver sección
  9) confirma que es la única línea de lógica tocada.

## 6. Mecanismo de theming por tenant + corrección de contraste WCAG

### 6.1. Flujo servidor-side por request

`app/(dashboard)/layout.tsx` (Server Component, se ejecuta en cada
request):

1. `getCurrentOperator()` → `{ operatorId, tenantId, role }` o `null`.
2. Si `null` → `redirect('/login')` (ver sección 7.3 para el caso que
   `proxy.ts` no cubre).
3. `getTenantBranding(operator.tenantId)` → `GET /api/tenants/:id`
   (autenticado, RBAC ya garantiza que solo se puede leer el tenant
   propio — ver `docs/hitos/05_auth_rbac.md` sección 5).
4. `getAccessibleBrandColors(tenant.primaryColor, NEUTRAL_SURFACE_HEX)` →
   `{ brandPrimary, brandOnPrimary, adjusted, ... }`.
5. Se inyectan `--brand-primary`, `--brand-on-primary`, y —
   deliberadamente — también se sobreescriben `--primary` /
   `--primary-foreground` (los tokens que `components/ui/button.tsx`
   consume: `bg-primary text-primary-foreground`) mediante un `style`
   inline en el contenedor raíz del dashboard. Esto hace que el `Button`
   generado por la CLI de shadcn se re-skinee de verdad por tenant, sin
   tocar `button.tsx` — la prueba end-to-end de que "el mecanismo de
   theming por CSS variables funciona con un componente real generado por
   la herramienta" (requisito explícito del hito).

No hay build-time hardcoding de ningún tenant: el `tenantId` siempre sale
de la sesión del Operator autenticado. Como todavía no existe selector de
tenant en la UI, el tenant "de prueba fijo" para validar el mecanismo es,
en la práctica, cualquiera al que pertenezca el Operator con el que se
inicia sesión — documentado en la sección 7 con el tenant concreto
usado.

### 6.2. `lib/contrast.ts` — algoritmo y por qué compara contra la superficie, no contra blanco/negro

El texto de la propuesta de Diseño decía "calcula su ratio de contraste
[del `primaryColor`] contra la superficie neutra y contra blanco/negro" y
"si el ratio cae bajo el umbral AA (~3:1 para UI), ajusta la luminosidad".
Antes de implementarlo se hizo la prueba matemática de qué umbral aplica a
qué comparación, porque las dos comparaciones no son intercambiables:

- **Contraste `primaryColor` vs. blanco/negro (texto sobre el botón):**
  para cualquier color, sea cual sea, el mejor de {blanco, negro} da
  **como mínimo ~4.58:1** de contraste. Prueba: contraste-vs-blanco =
  `(1.05)/(L+0.05)`, contraste-vs-negro = `(L+0.05)/0.05`; igualando ambas
  expresiones, el punto de cruce está en `L ≈ 0.179`, donde ambas valen
  `≈4.58`. Por debajo o por encima de esa luminancia, una de las dos sube
  y la otra baja, pero el **máximo** de las dos nunca cae por debajo de
  `4.58`. Es decir: **un umbral de 3:1 aplicado a "el mejor de
  blanco/negro" es matemáticamente inalcanzable de incumplir** — la rama
  de "ajustar" nunca se activaría con ningún `primaryColor` posible, y el
  mecanismo sería imposible de demostrar/testear.
- **Contraste `primaryColor` vs. superficie neutra (el fondo sobre el que
  se dibuja el botón):** esto SÍ puede fallar con normalidad — cualquier
  color pastel/claro parecido a nuestra superficie casi blanca
  (`oklch(0.99 0.003 260)` ≈ `#fcfcfe`) da un contraste ~1.0–1.3:1, muy
  por debajo de 3:1. Esto es exactamente WCAG 2.1 SC 1.4.11 ("Non-text
  Contrast": un componente de UI debe distinguirse >=3:1 de su fondo).

Se implementó por tanto el chequeo que sí es significativo y testeable:

```ts
export function getAccessibleBrandColors(
  primaryColorHex: string,
  surfaceHex: string = NEUTRAL_SURFACE_HEX,
): AccessibleBrandColors
```

1. Si `contrastRatio(primaryColor, surface) < 3`, ajusta la luminosidad
   HSL del color (oscureciendo si la superficie es clara, aclarando si es
   oscura) en pasos de `0.02`, hasta 50 iteraciones, hasta superar `3:1`.
2. Con el color ya (posiblemente) ajustado, elige `brandOnPrimary` entre
   `#ffffff`/`#000000`, el que dé mejor contraste (por la prueba anterior,
   esto siempre será >=~4.58:1, superando también el umbral AA de texto
   normal de 4.5:1).

Documentado también como comentario JSDoc en el propio archivo. Funciones
puras (`hexToRgb`, `relativeLuminance`, `contrastRatio`, `rgbToHsl`/
`hslToRgb`, `getAccessibleBrandColors`), sin DOM ni I/O — directamente
testeables (no se añadió un framework de test como Vitest/Jest por no
estar en la lista de dependencias aprobadas; se verificó manualmente, ver
sección 7.4).

### 6.3. Sistema de diseño (`app/globals.css`)

- **Bug corregido:** `body { font-family: Arial, Helvetica, sans-serif; }`
  pisaba la variable Geist. `shadcn init` reescribió por completo
  `globals.css` (baseline "Nova") e introdujo, sin darse cuenta, un nuevo
  bug equivalente: `--font-sans: var(--font-sans);` (referencia
  circular/no-op) dentro de `@theme inline`. Se corrigió a
  `--font-sans: var(--font-geist-sans);` (la variable que
  `app/layout.tsx` sigue poblando vía `next/font/google`), y se añadió
  `font-family: var(--font-sans);` explícito en la regla `body` para que
  Geist se aplique también fuera de las utilidades Tailwind.
- **Paleta neutra fría:** los tokens base de shadcn Nova son acromáticos
  (`oklch(x 0 0)`); se les añadió un matiz frío sutil (`hue ≈ 260`,
  croma `0.003–0.016`) en `--background`, `--foreground`, `--card`,
  `--border`, `--muted-foreground`, `--sidebar*`, tanto en `:root` como en
  `.dark`.
- **Roles con nombre del spec de Diseño:** `--surface` (alias de
  `--background`), `--ink`/`--ink-muted`/`--ink-disabled` (texto
  primario/secundario/disabled — `ink-disabled` es un token nuevo, no
  existía en el baseline de shadcn), expuestos como utilidades Tailwind
  `bg-surface`, `text-ink`, `text-ink-muted`, `text-ink-disabled`.
- **4 colores de estado de `Booking`, fijos y no derivados de marca:**
  `--status-pending` (ámbar), `--status-confirmed` (verde),
  `--status-cancelled` (rojo), `--status-completed` (azul-neutro,
  deliberadamente distinto del verde de éxito), cada uno con su
  `-foreground` para el texto. Utilidades: `bg-status-pending`,
  `text-status-pending-foreground`, etc. No se usan todavía en ninguna
  pantalla (no hay pantallas de `Booking` en este hito) — son tokens de
  sistema listos para cuando las haya.
- **`tabular-nums`:** ya es una utilidad nativa de Tailwind v4
  (`font-variant-numeric`), no requiere configuración; usada ya en
  `components/dashboard/sidebar.tsx` sobre el nombre del tenant.
- **shadcn/ui:** `npx shadcn@latest init -b radix` generó
  `components.json` (`"style": "radix-nova"`, base Radix) y
  `components/ui/button.tsx` vía `npx shadcn add button` (incluido en el
  propio `init`). Verifica el mecanismo de theming (sección 6.1).

## 7. Evidencia de pruebas (contra Postgres real, `apps/api` en
`localhost:4000`, `apps/web` en `localhost:3000`, ambos `npm run dev:*`
corriendo simultáneamente)

### 7.0. Estado del entorno

- `docker ps` → `core-reservas-db` (`postgres:16`) **healthy**.
- **Hallazgo de entorno (no introducido por este hito, no corregido —
  fuera de alcance):** en esta máquina hay un Postgres nativo escuchando
  en `127.0.0.1:5432`/`[::1]:5432` (proceso `postgres`, pid distinto de
  Docker) que sombrea al Postgres del contenedor Docker (que también
  publica `5432` pero queda inalcanzable desde el host por este
  conflicto). `DATABASE_URL` (`localhost:5432`) resuelve contra el
  Postgres nativo, que es el que efectivamente tiene el esquema y los
  datos de Hitos 2-5 — verificado consultando `Tenant`/`Operator` con
  Prisma directamente. El contenedor Docker en sí está sano
  (`healthy`, cumple el requisito de verificación #1), simplemente no es
  el que la app usa en esta máquina. Anotado aquí para que el founder lo
  sepa; no es un cambio de código y no se tocó nada de Docker/red para
  "arreglarlo".

### 7.0.1. Corrección del hallazgo (post-implementación, CEO)

El founder aprobó explícitamente corregir esto antes de aceptar el hito.
Pasos ejecutados y verificados independientemente:
1. Proceso `embedded-postgres` sobrante (pid del Postgres nativo en
   `127.0.0.1:5432`) eliminado (`kill`). Confirmado con `lsof` que solo
   queda el proxy de Docker escuchando en `5432`.
2. `npx prisma migrate status` contra `localhost:5432` (ahora sí el
   contenedor real) mostró las 3 migraciones como no aplicadas — confirma
   sin ambigüedad que el contenedor estaba realmente vacío.
3. `npx prisma migrate deploy` aplicó las 3 migraciones desde cero contra
   el contenedor limpio; `docker exec core-reservas-db psql ... "\dt"`
   confirma las 7 tablas esperadas.
4. Se creó un tenant y un `Operator` `TENANT_ADMIN` de prueba nuevos
   (`hito6-real-docker` / `admin@hito6-real.test`) contra el contenedor
   real, y se re-ejecutó el flujo completo de la sección 7.2 (login →
   `/` con branding corregido por contraste → logout → JWT manipulado)
   con resultado idéntico al documentado abajo — esta vez genuinamente
   contra `docker-compose.yml`, no contra un sustituto.
5. Se añadió una nota de corrección en `docs/hitos/02_tenant_crud.md`
   (sección 0.1) y en los Hitos 3, 4 y 5, dejando constancia de que su
   evidencia original corrió contra el proceso zombi, con su lógica
   re-confirmada como correcta.

Los fixtures de la sección 7.1 (`hito5-tenant-a`, `admin@hito5-a.example`)
ya no existen tras esta corrección — fueron datos del proceso zombi
eliminado. La re-verificación de esta sección usó fixtures nuevos
equivalentes, con resultado idéntico.

### 7.1. Fixtures usadas (sesión original de developers, datos ya no existentes — ver 7.0.1)

Se reusó el tenant de Hito 5 `hito5-tenant-a`
(`369f3323-d655-45e6-9d19-97d80d71c2a4`) como el tenant fijo de prueba
para validar el mecanismo de theming end-to-end:

- `PATCH /api/tenants/369f3323-d655-45e6-9d19-97d80d71c2a4` (con
  `X-Platform-Key`) → `primaryColor` cambiado a `#F0EAD6` (un beige/crema
  pálido, deliberadamente de bajo contraste contra la superficie
  `#fcfcfe`) para validar que la corrección de contraste se activa de
  verdad con este mismo tenant.
- `SEED_OPERATOR_PASSWORD` reseteada vía `seed-operator.ts` (idempotente,
  mismo mecanismo que Hito 5) para `admin@hito5-a.example`
  (`TENANT_ADMIN`), para poder hacer login real desde `/login`.

### 7.2. Flujo completo real (curl simulando el navegador contra `localhost:3000`)

1. `GET http://localhost:3000/` sin cookie → **`307` → `Location: /login`**
   (`proxy.ts`).
2. `POST http://localhost:3000/api/auth/login` con contraseña incorrecta
   → **`401`** (proxied a `apps/api` vía el rewrite).
3. `POST http://localhost:3000/api/auth/login` con credenciales válidas
   (`tenantSlug=hito5-tenant-a`) → **`200`**, header
   `Set-Cookie: core_reservas_session=<jwt>; ...; HttpOnly; SameSite=Lax`
   — **la cookie queda seteada contra `localhost:3000`** (confirmado
   inspeccionando `cookies.txt` de `curl`: dominio `localhost`,
   `HttpOnly`), demostrando que el rewrite hace el flujo same-origin de
   verdad, sin ninguna configuración CORS/cross-site adicional en el
   navegador.
4. `GET http://localhost:3000/` con esa cookie → **`200`**. El HTML
   contiene:
   - `Bienvenido, TENANT_ADMIN` (el rol real del operator autenticado).
   - `Hito5 Tenant A` (el nombre del tenant, resuelto server-side).
   - `--brand-primary:#a88f3d` y `--brand-on-primary:#000000` — **el
     mecanismo de corrección de contraste se activó**: el `primaryColor`
     crudo (`#F0EAD6`, contraste ~1.07:1 contra la superficie) se
     transformó en `#a88f3d` (contraste final `~3.08:1` contra la
     superficie, texto negro elegido con contraste `~6.66:1`).
   - `--primary:#a88f3d` — confirma que el `Button` generado por shadcn
     (`bg-primary text-primary-foreground`) se re-skinea con el color de
     marca corregido, sin ningún cambio en `button.tsx`.
5. `POST http://localhost:3000/api/auth/logout` → **`200`**, `Set-Cookie`
   con fecha de expiración pasada (cookie limpiada).
6. `GET http://localhost:3000/` con la cookie ya limpiada → **`307` →
   `Location: /login`** de nuevo.

### 7.3. Caso que `proxy.ts` NO cubre: JWT inválido con cookie presente

`GET http://localhost:3000/` con `Cookie: core_reservas_session=tampered.invalid.jwt`
(cookie presente, pero no es un JWT válido/firmado) → **`307` →
`Location: /login`**. Esta redirección la emite `app/(dashboard)/layout.tsx`
(Server Component, tras `getCurrentOperator()` → `GET /api/auth/me` →
`401` de `apps/api` porque `verifyOperatorToken` falla → `null` →
`redirect('/login')`) — **no** `proxy.ts`, que habría dejado pasar la
request porque la cookie SÍ está presente. Verifica explícitamente el
requisito #3 del hito.

### 7.4. Verificación manual de `lib/contrast.ts`

Sin framework de test (no aprobado para este hito), se verificó
ejecutando la misma lógica en un script Node aparte (replicando el
algoritmo puro) contra varios colores antes de fijar el tenant de prueba:

| `primaryColor` | ¿Se ajusta? | Resultado | Razón |
|---|---|---|---|
| `#F0EAD6` (usado en Hito 5 Tenant A) | Sí | `#a88f3d`, texto negro | `1.07:1` vs. superficie → sube a `3.08:1` |
| `#FDE68A` | Sí | `#ae8c03`, texto negro | `1.25:1` vs. superficie → sube a `3.13:1` |
| `#111111` (Hito5 Tenant B, sin tocar) | No | sin cambios | ya `18.4:1` vs. superficie |
| `#4A90D9` | No | sin cambios | ya `3.26:1` vs. superficie, pasa de largo |

Y, de extremo a extremo, contra la app real corriendo (sección 7.2, paso
4): `#F0EAD6` → `#a88f3d` confirmado en el HTML servido.

### 7.5. Calidad de código

- `npm run build --workspace=apps/api` (`tsc`) → sin errores.
- `npm run lint --workspace=apps/api` (`eslint src`) → sin errores.
- `npm run typecheck --workspace=packages/types` (`tsc --noEmit`) → sin
  errores.
- `npm run build --workspace=apps/web` (`next build`, Turbopack, incluye
  el type-check de TypeScript) → **compilación y type-check limpios**.
  Rutas generadas: `/` (dinámica, `ƒ`, como corresponde a una ruta
  autenticada por request), `/login` (estática, `○`), `/_not-found`.
  `Proxy (Middleware)` detectado correctamente.
- `npm run lint --workspace=apps/web` (`eslint`) → sin errores (se corrigió
  un `no-html-link-for-pages` inicial cambiando un `<a href="/">` por
  `<Link>` de `next/link` en `sidebar.tsx`).

## 8. Decisiones de implementación no explícitas en el plan original

- **`--brand-primary`/`--brand-on-primary` también sobreescriben
  `--primary`/`--primary-foreground`** dentro del subárbol del dashboard
  (en vez de solo definir las variables de marca sin conectarlas a nada):
  es la forma más directa de demostrar "el mecanismo de theming por CSS
  variables funciona con un componente real generado por la herramienta"
  sin tener que crear un componente de negocio nuevo solo para probarlo.
- **Umbral de contraste aplicado contra la superficie, no contra
  blanco/negro** — ver razonamiento matemático completo en la sección
  6.2. Es una interpretación más estricta y más útil del mismo requisito
  del plan ("verifica que el mecanismo de corrección de contraste se
  activa"), porque la versión literal (umbral 3:1 contra blanco/negro) es
  matemáticamente imposible de incumplir y por tanto imposible de
  demostrar.
- **`lib/api-server.ts` no usa el paquete npm `server-only`** — no estaba
  en la lista de dependencias aprobadas. Se confía en la convención (solo
  Server Components lo importan) más el hecho de que `next/headers#cookies()`
  ya falla si se evalúa en el cliente.
- **`react-hook-form` + `zod` en el login sin `@hookform/resolvers`** (ese
  paquete tampoco estaba aprobado): `zod` se usa con `.safeParse()` a mano
  dentro del `onSubmit`, no como resolver de `react-hook-form`. Cumple el
  mismo propósito (pre-validación de UX) sin una dependencia adicional.
- **Sidebar sin librería de iconos**: el chevron de colapsar/expandir es
  un SVG inline hecho a mano (`ChevronIcon` en `sidebar.tsx`), ya que
  `lucide-react` se desinstaló (sección 3.1) y no había ningún icono
  aprobado en la lista de dependencias.

## 9. Gobernanza y alcance (cumplimiento de CLAUDE.md)

- **`git diff -- apps/api`** muestra únicamente el cambio descrito en la
  sección 5 (`utils/cookies.ts`: import + re-export de
  `SESSION_COOKIE_NAME` desde `@core-reservas/types`) — ninguna otra
  línea de lógica de autenticación tocada.
- **Approval gates (sección 4 de CLAUDE.md):** no se ejecutó ninguna
  migración, no se modificó `authenticate.ts`/`authorize.ts`/`jwt.ts`, no
  se expuso ningún endpoint nuevo en `apps/api`. La única escritura de
  dependencias fue exactamente la lista pre-aprobada por el founder (más
  la corrección de la sección 3.1, que ELIMINÓ dependencias no
  aprobadas en vez de añadir nuevas).
- **`JWT_SECRET` confinado a `apps/api`:** `proxy.ts` solo llama a
  `request.cookies.has(SESSION_COOKIE_NAME)`; nunca importa `jsonwebtoken`
  ni ningún secreto. `apps/web` no tiene `JWT_SECRET` en ningún archivo
  `.env`/código.
- **Sin pantallas de negocio:** `app/(dashboard)/page.tsx` es un
  placeholder de 3 líneas de texto + un botón de ejemplo; no hay ninguna
  lista/formulario de `Booking`/`Resource`/`Service`/`User`/`Operator`.
- **PII/secretos:** ningún log de esta sesión de pruebas imprimió el JWT
  completo, `JWT_SECRET`, `PLATFORM_API_KEY`, ni la contraseña de prueba
  en texto plano fuera de los propios comandos `curl` ejecutados
  manualmente por este agente (no committeados, no logueados por la
  aplicación).

## 10. Pendiente / fuera de alcance de Hito 6

- Cualquier pantalla de negocio — hito posterior.
- Selector de tenant en la UI.
- Verificación de la firma del JWT en `proxy.ts` (decisión firme del
  founder).
- Refresh tokens (ya fuera de alcance desde Hito 5).
- Framework de tests automatizado en `apps/web` (no aprobado; verificación
  manual documentada en la sección 7).
- El conflicto de puerto `5432` entre el Postgres nativo del host y el
  contenedor Docker (sección 7.0) — es un hallazgo de entorno, no de
  código, y no se tocó nada de infraestructura para resolverlo en este
  hito.
