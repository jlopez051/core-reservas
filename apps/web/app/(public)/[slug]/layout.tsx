import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicTenant } from "@/lib/public-api";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import { PublicTenantProvider } from "@/lib/public-tenant-context";

/**
 * Server Component root of the public booking portal (Hito 8, Fase 3 —
 * `core-reservas.com/{slug}`). Resolves the tenant via the PUBLIC DTO
 * (`GET /api/public/tenants/:slug`, Fase 1 — reused unmodified) and injects
 * `--brand-primary`/`--brand-on-primary` with the SAME
 * `getAccessibleBrandColors()` WCAG correction `app/(dashboard)/layout.tsx`
 * already uses for the authenticated dashboard — see
 * `docs/hitos/08d_fase3_design_spec.md` section 2.1: "Ningún cálculo nuevo,
 * ninguna lógica de contraste nueva."
 *
 * Also overrides `--primary`/`--primary-foreground` (same trick as the
 * dashboard layout) so the shared `components/ui/button.tsx` (shadcn)
 * re-skins per tenant with zero changes to `button.tsx` itself —
 * `components/public/primary-button.tsx` relies on this.
 *
 * Deliberately does NOT call `getCurrentOperator()` and does NOT mount
 * `<SessionProvider>` (dashboard-only) — this route group has no `Operator`
 * session concept at all, by design (CTO memo, "aislamiento de sesión...
 * garantizado por construcción" of Next.js route groups).
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  return {
    title: tenant ? `Reserva en ${tenant.name}` : "Reserva no encontrada",
  };
}

export default async function PublicPortalLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);

  if (!tenant) {
    notFound();
  }

  const accessible = getAccessibleBrandColors(tenant.primaryColor, NEUTRAL_SURFACE_HEX);

  const brandStyle: CSSProperties & Record<`--${string}`, string> = {
    "--brand-primary": accessible.brandPrimary,
    "--brand-on-primary": accessible.brandOnPrimary,
    "--primary": accessible.brandPrimary,
    "--primary-foreground": accessible.brandOnPrimary,
  };

  return (
    <PublicTenantProvider tenant={tenant}>
      <div style={brandStyle} className="min-h-svh bg-surface pb-16">
        {children}
      </div>
    </PublicTenantProvider>
  );
}
