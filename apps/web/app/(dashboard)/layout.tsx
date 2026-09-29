import type { CSSProperties, ReactNode } from "react";
import { redirect } from "next/navigation";
import localFont from "next/font/local";
import { getCurrentOperator, getTenantBranding } from "@/lib/api-server";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import { parseMood } from "@/lib/mood";
import { PendingBookingsProvider } from "@/lib/pending-bookings-context";
import { SessionProvider } from "@/lib/session-context";
import { TenantScheduleProvider } from "@/lib/tenant-schedule-context";
import { DashboardSidebar } from "@/components/dashboard/sidebar";

/**
 * Mood "Editorial"/"Artesanal" real self-hosted fonts (Hito 18b,
 * `docs/hitos/18a_fonts_selection.md`), deliberately declared HERE and
 * not in the root `app/layout.tsx` — same reasoning as `data-mood` itself
 * (see the big comment below): `--font-mood-heading` only ever resolves
 * inside `[data-mood="..."]`, which only ever exists on THIS layout's
 * shell `<div>`, never on `<html>`. `next/font/local`'s preload/download
 * is scoped to whichever layout the font function's output (`.variable`)
 * is actually referenced in — declaring these in the root layout would
 * make `/login` and the public portal (`app/(public)/[slug]/`, a
 * mobile-oriented, anonymous surface) pay for ~138 KB of fonts they never
 * render a single character in. Scoping here means only THIS layout's
 * routes (`/`, `/clients`, `/resources`, `/services`, `/settings`,
 * `/team`, `/finanzas`) preload them — verified with real Playwright
 * network capture, see `docs/hitos/18b_fonts_selfhost.md`.
 *
 * `frauncesRoman`: Fraunces Roman Variable, `wght` 100-900 in one file
 * (the `opsz`/`SOFT`/`WONK` axes ride along in the same variable
 * instance). Editorial headings only (`18a` §1.2) — body/data stay on
 * `--font-sans` (Geist), untouched.
 *
 * `spaceMonoBold`: Space Mono, weight 700 ONLY — the single static
 * instance `globals.css`'s `[data-mood="artesanal"]` block actually uses
 * (`--font-mood-heading-weight: 700`, corrected from the Fase 1
 * placeholder's `600`, a weight Space Mono doesn't have — `18a` §4.1).
 * Artesanal headings AND data (`18a` §1.3) — body stays on Geist Sans.
 */
const frauncesRoman = localFont({
  src: "../fonts/fraunces/Fraunces-Roman-Variable.woff2",
  variable: "--font-fraunces",
  weight: "100 900",
  style: "normal",
});

const spaceMonoBold = localFont({
  src: "../fonts/space-mono/SpaceMono-Bold.woff2",
  variable: "--font-space-mono-bold",
  weight: "700",
  style: "normal",
});

/**
 * Real guard for every `/` (dashboard) route — a Server Component, so it
 * runs on every request server-side and cannot be bypassed by disabling
 * JS. This is the ONLY thing that actually verifies the JWT (via
 * `GET /api/auth/me`, which runs `apps/api`'s `authenticate` middleware):
 * `proxy.ts` only checks whether the session cookie is present at all, so
 * an expired or tampered JWT with a still-present cookie sails through
 * `proxy.ts` and is caught HERE instead.
 *
 * Also resolves the tenant's brand colors server-side, per request (per
 * the approved design spec — no build-time hardcoding), runs them through
 * `lib/contrast.ts`'s WCAG correction, and injects them as CSS custom
 * properties scoped to this subtree. It also overrides `--primary` /
 * `--primary-foreground` (the tokens `components/ui/button.tsx` already
 * consumes) so the real, CLI-generated `Button` component visibly re-skins
 * per tenant with zero changes to `button.tsx` itself.
 *
 * Test tenant used to validate this end-to-end (see
 * `docs/hitos/06_dashboard_skeleton.md`): `hito5-tenant-a`
 * (`admin@hito5-a.example`), whose `primaryColor` was deliberately set to
 * a pale, low-contrast color to prove the correction actually engages.
 *
 * Hito 17a adds `data-mood` on the same shell `<div>` the brand `style`
 * already lives on — resolved server-side, per request, from
 * `tenant.configJson.mood` (`lib/mood.ts#parseMood`, defaulting to
 * `"contemporaneo"` for every tenant that never picked one — zero visual
 * regression). This is the "atributo en el contenedor del dashboard" option
 * `docs/hitos/16c_dev_technical_feasibility.md` section 1.1 explicitly
 * allows (as opposed to `<html>`, which would also theme the public portal —
 * out of scope, `app/(public)/**`/`components/public/**` are untouched by
 * this hito). The Mood axis (typography/radius/spacing/motion) and the
 * brand-color axis (`--brand-primary`/`--primary`) are deliberately
 * independent `style`/`data-*` mechanisms on the SAME element, never
 * merged — the non-negotiable rule from `16a` §4.2: "el Mood decide la
 * forma, el Tenant decide siempre el color."
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const operator = await getCurrentOperator();
  if (!operator) {
    redirect("/login");
  }

  const tenant = await getTenantBranding(operator.tenantId);
  const accessible = getAccessibleBrandColors(tenant?.primaryColor ?? "#111111", NEUTRAL_SURFACE_HEX);
  const mood = parseMood(tenant?.configJson);

  const brandStyle: CSSProperties & Record<`--${string}`, string> = {
    "--brand-primary": accessible.brandPrimary,
    "--brand-on-primary": accessible.brandOnPrimary,
    "--primary": accessible.brandPrimary,
    "--primary-foreground": accessible.brandOnPrimary,
  };

  return (
    <SessionProvider operator={operator}>
      {/* Hito 9, Fase B: one tenant-wide `PENDING` list shared by the sidebar
          badge and the `/` Agenda/Calendario actions (`lib/pending-bookings-context.tsx`). */}
      <PendingBookingsProvider>
        {/* Hito 9 (fix calendar range): the Calendario sizes its time grid from
            `Tenant.businessHours`, read off the same response as the branding. */}
        <TenantScheduleProvider schedule={tenant ? { businessHours: tenant.businessHours, timezone: tenant.timezone } : null}>
          <div
            data-mood={mood}
            style={brandStyle}
            className={`${frauncesRoman.variable} ${spaceMonoBold.variable} flex h-svh w-full`}
          >
            <DashboardSidebar
              tenantName={tenant?.name ?? "Core Reservas"}
              logoUrl={tenant?.logoUrl ?? null}
              portalSlug={tenant?.slug ?? null}
            />
            <main className="flex-1 overflow-y-auto p-6">{children}</main>
          </div>
        </TenantScheduleProvider>
      </PendingBookingsProvider>
    </SessionProvider>
  );
}
