import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { moodFontClassName } from "@/app/fonts/mood-fonts";
import { fontPairRoot } from "@/app/fonts/pair-fonts";
import { getPublicTenant } from "@/lib/public-api";
import { PORTAL_PAGE_HEX } from "@/lib/public-theme";
import { buildThemedRootStyle } from "@/lib/tenant-theme";
import { PublicTenantProvider } from "@/lib/public-tenant-context";
import { copy } from "@/lib/public-copy";
import { getSiteOrigin } from "@/lib/site-url";
import { tenantIconDataUri } from "@/lib/tenant-icon";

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
  const origin = getSiteOrigin();
  return {
    title: tenant ? copy("meta.title", { tenantName: tenant.name }) : "Reserva no encontrada",
    // Hito 24a: absolute URLs (Open Graph images, canonical links) resolve against the portal's real origin.
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    // Hito 24a: the business's own tab icon (its logo, else its initial on its colour), never the platform's.
    ...(tenant ? { icons: { icon: tenant.logoUrl ?? tenantIconDataUri(tenant.name, tenant.primaryColor) } } : {}),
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

  // Hito 21f: with a site background the derived palette replaces the Mood's neutral tokens and the brand colour
  // is checked against the funnel page (`--muted`); without one, the brand is checked against the light portal
  // page as before (Hito 12 M5) and the scheme stays light.
  const fonts = fontPairRoot(tenant.landing?.design.fontPair ?? "mood");
  const { style: brandStyle } = buildThemedRootStyle(tenant.primaryColor, tenant.siteBackground, PORTAL_PAGE_HEX, "muted");

  // Direction 1 "Recibo" (Hito 12 M5): the page background is `--muted`, the top bar/receipt/cards are `--surface`.
  // The old `pb-16` is gone (it stacked with the page's own bottom padding: 112px of dead space).
  return (
    <PublicTenantProvider tenant={tenant}>
      {/* Hito 20a: `data-mood` on the portal's own root (never `<html>`, same isolation as the dashboard shell),
          plus ONLY the active Mood's font variable, so a visitor never downloads another Mood's family.
          Hito 20d: the landing (`/{slug}`) and the funnel (`/{slug}/reservar`) both render under it. */}
      {/* Hito 24b: a published landing's font pair overrides the Mood's fonts on every public page of the business. */}
      <div
        data-mood={tenant.mood}
        style={{ ...brandStyle, ...fonts.style }}
        className={`${moodFontClassName(tenant.mood)} ${fonts.className} min-h-svh bg-muted`}
      >
        {children}
      </div>
    </PublicTenantProvider>
  );
}
