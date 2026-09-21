import type { CSSProperties, ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentOperator, getTenantBranding } from "@/lib/api-server";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import { PendingBookingsProvider } from "@/lib/pending-bookings-context";
import { SessionProvider } from "@/lib/session-context";
import { TenantScheduleProvider } from "@/lib/tenant-schedule-context";
import { DashboardSidebar } from "@/components/dashboard/sidebar";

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
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const operator = await getCurrentOperator();
  if (!operator) {
    redirect("/login");
  }

  const tenant = await getTenantBranding(operator.tenantId);
  const accessible = getAccessibleBrandColors(tenant?.primaryColor ?? "#111111", NEUTRAL_SURFACE_HEX);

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
          <div style={brandStyle} className="flex h-svh w-full">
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
