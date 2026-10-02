import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { moodFontClassName } from "@/app/fonts/mood-fonts";
import { getPublicTenant } from "@/lib/public-api";
import { getPortalBrandColors } from "@/lib/public-theme";
import { PublicTenantProvider } from "@/lib/public-tenant-context";
import { copy } from "@/lib/public-copy";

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
    title: tenant ? copy("meta.title", { tenantName: tenant.name }) : "Reserva no encontrada",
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

  const accessible = getPortalBrandColors(tenant.primaryColor);

  const brandStyle: CSSProperties & Record<`--${string}`, string> = {
    "--brand-primary": accessible.brandPrimary,
    "--brand-on-primary": accessible.brandOnPrimary,
    "--primary": accessible.brandPrimary,
    "--primary-foreground": accessible.brandOnPrimary,
    // The portal is light-only (Hito 12 M5, `10a` R6/7.3): `getAccessibleBrandColors` is evaluated against the
    // LIGHT surface, so a dark scheme would break the contrast guarantee.
    colorScheme: "light",
  };

  // Direction 1 "Recibo" (Hito 12 M5): the page background is `--muted`, the top bar/receipt/cards are `--surface`.
  // The old `pb-16` is gone (it stacked with the page's own bottom padding: 112px of dead space).
  return (
    <PublicTenantProvider tenant={tenant}>
      {/* Hito 20a: `data-mood` on the portal's own root (never `<html>`, same isolation as the dashboard shell),
          plus ONLY the active Mood's font variable, so a visitor never downloads another Mood's family.
          Hito 20d: the landing (`/{slug}`) and the funnel (`/{slug}/reservar`) both render under it. */}
      <div data-mood={tenant.mood} style={brandStyle} className={`${moodFontClassName(tenant.mood)} min-h-svh bg-muted`}>
        {children}
      </div>
    </PublicTenantProvider>
  );
}
