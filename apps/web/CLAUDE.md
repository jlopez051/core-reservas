@AGENTS.md

# apps/web — notas locales

Ver también `/CLAUDE.md` (raíz, constitución del sistema) y `/docs/architecture.md`
(layout completo del monorepo y decisiones de arquitectura).

## Estado actual (Hito 6 — esqueleto del dashboard)

Primer hito que toca `apps/web` desde el scaffold de Hito 1. Implementa el
login y el shell del dashboard privado — **sin ninguna pantalla de
negocio** (eso es un hito posterior).

- `proxy.ts` (reemplazo de `middleware.ts` en Next 16) — comprueba
  únicamente la **presencia** de la cookie de sesión (`SESSION_COOKIE_NAME`
  de `@core-reservas/types`), nunca la firma del JWT. `JWT_SECRET` nunca
  sale de `apps/api`. `matcher` excluye `/login`, `/api`, estáticos.
- `next.config.ts` — `rewrites()`: `/api/:path*` → `apps/api`
  (`API_ORIGIN`, default `http://localhost:4000`). Hace que, desde el
  navegador, todo sea same-origin (`localhost:3000`), así la cookie
  `httpOnly` que emite `apps/api` fluye sin configuración CORS/cross-site
  adicional.
- `lib/api-server.ts` — helpers *solo servidor* (`next/headers#cookies()`,
  nunca importado desde un Client Component): `getCurrentOperator()`
  (`GET /api/auth/me`, reenvía la cookie a mano) y `getTenantBranding(id)`
  (`GET /api/tenants/:id`, mismo patrón).
- `lib/contrast.ts` — funciones puras WCAG (`getAccessibleBrandColors`):
  ajusta la luminosidad de `Tenant.primaryColor` si su contraste contra la
  superficie neutra cae bajo 3:1 (WCAG 1.4.11), y elige el color de texto
  (`brandOnPrimary`) entre negro/blanco. Ver `docs/hitos/06_dashboard_skeleton.md`
  para el razonamiento matemático de por qué el umbral se aplica contra la
  superficie y no contra blanco/negro.
- `lib/session-context.tsx` — `SessionProvider` + `useSession()`, puebla el
  contexto UNA vez desde `app/(dashboard)/layout.tsx` (ya tiene el
  `AuthenticatedOperator`), evita que cada Client Component vuelva a pedir
  `/api/auth/me`.
- `app/(auth)/login/page.tsx` (`/login`, pública) — formulario
  `tenantSlug`/`email`/`password` (mismo shape que
  `apps/api/src/schemas/auth.schema.ts#loginSchema`), `react-hook-form`
  para el estado del form + `zod` para pre-validación de UX. `POST
  /api/auth/login` con URL relativa (same-origin gracias al rewrite). Error
  siempre genérico, nunca distingue qué campo falló.
- `app/(dashboard)/layout.tsx` (Server Component, envuelve `/`) — el guardia
  REAL: llama `getCurrentOperator()`, `redirect('/login')` si `null` (cubre
  el caso que `proxy.ts` no puede: cookie presente pero JWT
  inválido/expirado). Resuelve el branding del tenant server-side por
  request y lo inyecta como variables CSS (`--brand-primary`,
  `--brand-on-primary`, y sobreescribe `--primary`/`--primary-foreground`
  para que el `Button` de shadcn generado por la CLI se re-skinee de
  verdad).
- `app/(dashboard)/page.tsx` (`/`) — placeholder `"Bienvenido, {role}"`,
  sin lógica de negocio.
- `components/ui/button.tsx` — único componente shadcn generado en este
  hito (valida el mecanismo de theming). `components/dashboard/sidebar.tsx`
  — shell colapsable, denso, foco de teclado siempre visible
  (`focus-visible:ring-2`), sin pantallas de negocio dentro.

## Dependencias (Hito 6)

Ver `docs/hitos/06_dashboard_skeleton.md` sección de dependencias para la
lista exacta instalada y las dos desviaciones del baseline por defecto de
`shadcn init` (paquete `cn` → sustituido por `clsx`+`tailwind-merge`
hechos a mano; `lucide-react`/`tw-animate-css` → desinstalados por no usarse
y no estar en la lista aprobada).

## Comandos

```bash
npm run dev:client         # next dev (Turbopack), puerto 3000
npm run build --workspace=apps/web
npm run lint --workspace=apps/web
npx shadcn@latest add <componente>   # añade más componentes shadcn/ui
```

## Hito 8, Fase 3 — Portal Público de Reservas (`app/(public)/[slug]/`)

Primera superficie de `apps/web` sin sesión de `Operator`: el portal de reservas del cliente
final, orientado a móvil, en `app/(public)/[slug]/`, coexistiendo con `(dashboard)` bajo el
mismo dominio/nivel de path (`core-reservas.com/{slug}` vs. `core-reservas.com/clients`, etc.).
Ver `docs/hitos/cto-memo-hito8-fase3-frontend-location.md` para la decisión de arquitectura
completa y `docs/hitos/08e_fase3_frontend_implementation.md` para el detalle de esta
implementación.

- **`proxy.ts` pasó de denylist a ALLOWLIST explícito.** Antes de este hito, el `matcher`
  protegía "todo excepto `/login`/`/api`/estáticos" — válido solo mientras `(dashboard)` era la
  única superficie. Con `(public)/[slug]/` añadido, esa asunción se volvió falsa: una visita
  anónima a `/{slug}` (el 100% del tráfico esperado del portal) caería en la rama
  `!hasSessionCookie` y sería redirigida a `/login`, rompiendo el portal por completo. El
  `matcher` ahora enumera EXPLÍCITAMENTE los segmentos raíz de `(dashboard)/`: `/`,
  `/clients/:path*`, `/resources/:path*`, `/services/:path*`, `/settings/:path*`,
  `/team/:path*`.

  **REGLA OBLIGATORIA:** toda ruta nueva del dashboard interno debe registrarse explícitamente
  en el allowlist de `apps/web/proxy.ts`; de lo contrario quedará expuesta sin protección de
  sesión (la protección real de `app/(dashboard)/layout.tsx#getCurrentOperator()` la seguiría
  cubriendo tras el render completo, pero `proxy.ts` dejaría de ser la primera línea de defensa
  para esa ruta). Añadir la ruta al `matcher` en el MISMO PR que la crea.

- **Blocklist de slugs reservados**, `apps/api/src/validation/tenant.rules.ts#RESERVED_TENANT_SLUGS`
  (`login`, `clients`, `resources`, `services`, `settings`, `team`, `api`, `public`) — cierra en
  origen la colisión de namespace entre las rutas estáticas de `(dashboard)/` y el slug dinámico
  del portal (Next.js resuelve una ruta estática con prioridad sobre una dinámica del mismo
  nivel; un `Tenant.slug` reservado dejaría su portal permanentemente inalcanzable). Mantener en
  sincronía con la lista de arriba.

- **Límites de import entre `(public)` y `(dashboard)`**, regla de ESLint en
  `apps/web/eslint.config.mjs` (`no-restricted-imports`, zona `app/(public)/**` +
  `components/public/**`): prohíbe importar código dashboard-only (`app/(dashboard)/**`,
  `components/dashboard/**`, `lib/session-context`, `getCurrentOperator`/`getTenantBranding` de
  `lib/api-server`) y las dependencias pesadas del dashboard (`react-big-calendar`,
  `@tanstack/react-table`, `react-day-picker`) — garantiza que esas dependencias nunca lleguen al
  bundle del cliente móvil anónimo del portal, sin depender de disciplina manual.

- **2 tokens CSS nuevos** en `app/globals.css` (mismo bloque `:root`/`.dark` que el resto del
  sistema, nunca un archivo de estilos local del portal): `--error-surface` / `--status-pending-ring`
  — ver `docs/hitos/08d_fase3_design_spec.md` sección 2.2 para el origen OKLCH y la verificación
  de contraste.

- El layout del portal (`app/(public)/[slug]/layout.tsx`) resuelve el tenant vía el DTO público
  (`GET /api/public/tenants/:slug`) e inyecta `--brand-primary`/`--brand-on-primary` con la
  MISMA `getAccessibleBrandColors()` de `lib/contrast.ts` — nunca llama a `getCurrentOperator()`
  ni monta `<SessionProvider>`, manteniendo el aislamiento de sesión que da por construcción la
  separación de route groups de Next.js App Router.

## Pendiente / fuera de alcance de Hito 6

- Cualquier pantalla de negocio (reservas, recursos, servicios, usuarios,
  operadores) — hito posterior.
- Selector de tenant en la UI — por ahora el tenant se resuelve siempre del
  `tenantId` del Operator autenticado (sin selector, un Operator pertenece
  a un único tenant).
- Refresh tokens (ya fuera de alcance desde Hito 5).
- Verificación de la firma del JWT en `proxy.ts` (decisión firme, ver
  `docs/hitos/06_dashboard_skeleton.md`).
