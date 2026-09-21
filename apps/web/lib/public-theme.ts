import { getAccessibleBrandColors, type AccessibleBrandColors } from "@/lib/contrast";

/**
 * Hex approximation of the portal's PAGE background, `--muted` (`oklch(0.96 0.005 260)`, `app/globals.css`).
 * Direction 1 "Recibo" (Hito 12 M5, `10a` 3.1) paints the page `--muted` and the top bar, receipt and cards
 * `--surface`; brand fills (selected slot/chip, the CTA on desktop, the receipt's top edge) therefore sit on
 * BOTH. `--muted` is the darker of the two, so a brand colour that clears 3:1 against it clears it against
 * `--surface` too.
 */
export const PORTAL_PAGE_HEX = "#f0f2f5";

/**
 * The portal's `--brand-primary` / `--brand-on-primary`: the SAME mechanism the dashboard uses
 * (`getAccessibleBrandColors`, WCAG 1.4.11 lightness nudge + black/white text pick) evaluated against the
 * portal's darkest background instead of the default surface. Differs from the default call only for pale
 * brand colours, which get nudged a few percent darker so they keep 3:1 on the `--muted` page (with the
 * default `#fcfcfe` a nudged pastel measured 3.05:1 on the surface but ~2.8:1 on `--muted`).
 *
 * The brand colour is used ONLY as a fill or a non-text stroke, never as text on a surface (`10a` R1).
 */
export function getPortalBrandColors(primaryColor: string): AccessibleBrandColors {
  return getAccessibleBrandColors(primaryColor, PORTAL_PAGE_HEX);
}
