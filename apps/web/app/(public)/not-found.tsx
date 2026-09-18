/**
 * Rendered when `getPublicTenant()` returns `null` (slug doesn't exist OR
 * tenant is deactivated — the API itself never distinguishes the two, see
 * `apps/api/src/middleware/resolve-public-tenant.ts`). No tenant to brand
 * here by definition, so this stays neutral — still zero "Core Reservas"
 * platform branding in the visible DOM (root CLAUDE.md section 1 / `08d`
 * section 0's white-label rule), just plain, calm copy.
 *
 * Deliberately placed at `app/(public)/not-found.tsx` — ONE LEVEL ABOVE
 * `[slug]/` — not alongside it. `notFound()` is called from
 * `app/(public)/[slug]/layout.tsx` itself (not from a page/component it
 * wraps); when a LAYOUT throws the 404 interrupt, that layout never
 * finishes rendering, so it cannot in turn render a `not-found.tsx` that
 * would normally be one of its own `children` — Next.js instead walks up
 * to the nearest PARENT segment's `not-found` boundary. Verified with the
 * real build (`docs/hitos/08e_fase3_frontend_implementation.md` has the
 * repro): a `not-found.tsx` placed at `[slug]/not-found.tsx` was silently
 * never used and the framework's generic 404 rendered instead.
 */
export default function PublicTenantNotFound() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-[640px] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-semibold text-ink">No encontramos esta página de reservas.</h1>
      <p className="mt-2 text-base text-ink-muted">
        Comprueba el enlace que te compartieron, o vuelve a intentarlo más tarde.
      </p>
    </div>
  );
}
