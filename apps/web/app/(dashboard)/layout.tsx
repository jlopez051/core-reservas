import type { CSSProperties, ReactNode } from "react";
import { redirect } from "next/navigation";
import { moodFontClassName } from "@/app/fonts/mood-fonts";
import { getCurrentOperator, getTenantBranding } from "@/lib/api-server";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import { parseMood } from "@/lib/mood";
import { PendingBookingsProvider } from "@/lib/pending-bookings-context";
import { SessionProvider } from "@/lib/session-context";
import { TenantScheduleProvider } from "@/lib/tenant-schedule-context";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardTopNav } from "@/components/dashboard/top-nav";
import { DashboardMoodProvider } from "@/lib/dashboard-mood-context";

// Mood fonts (Hito 18b) now live in `app/fonts/mood-fonts.ts`, shared with the public portal (Hito 20a);
// this shell applies only the active Mood's variable (`moodFontClassName`).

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
  const tenantName = tenant?.name ?? "Core Reservas";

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
          {/* Hito 20a: the Mood also picks the navigation and page frame - a grouped side bar
              (Contemporáneo), a top bar over one reading column (Editorial), a side bar that is a block
              of the Mood's dark ink (Artesanal, Hito 21a). The brand `style` and `data-mood` stay on the same element. */}
          <DashboardMoodProvider
            value={{
              mood,
              portalSlug: tenant?.slug ?? null,
              tenantName,
              logoUrl: tenant?.logoUrl ?? null,
              coverImageUrl: tenant?.coverImageUrl ?? null,
            }}
          >
            {mood === "editorial" ? (
              <div data-mood={mood} style={brandStyle} className={`${moodFontClassName(mood)} flex h-svh w-full flex-col`}>
                <DashboardTopNav tenantName={tenantName} portalSlug={tenant?.slug ?? null} />
                <main className="flex-1 overflow-y-auto">
                  <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-8 sm:py-8">{children}</div>
                </main>
              </div>
            ) : (
              <div data-mood={mood} style={brandStyle} className={`${moodFontClassName(mood)} flex h-svh w-full flex-col md:flex-row`}>
                {/* Under 768px a 256px side bar covered most of the screen: every Mood uses the top bar there. */}
                <div className="md:hidden">
                  <DashboardTopNav tenantName={tenantName} portalSlug={tenant?.slug ?? null} />
                </div>
                <DashboardSidebar
                  tenantName={tenantName}
                  portalSlug={tenant?.slug ?? null}
                  variant={mood === "artesanal" ? "block" : "grouped"}
                />
                <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
              </div>
            )}
          </DashboardMoodProvider>
        </TenantScheduleProvider>
      </PendingBookingsProvider>
    </SessionProvider>
  );
}
