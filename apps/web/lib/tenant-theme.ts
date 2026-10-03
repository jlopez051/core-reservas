import type { CSSProperties } from "react";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX, type AccessibleBrandColors } from "@/lib/contrast";
import { buildSurfacePalette } from "@/lib/surface-palette";
import type { CssVariables, SurfacePalette, TenantTheme } from "@/types/theme";

const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Reads the tenant's background colours from an UNTRUSTED `Tenant.configJson` (Hito 21f). Mirrors
 * `apps/api/src/validation/tenant.rules.ts#resolveThemeFromConfigJson`: a colour that is not a valid hex
 * colour is `null` (the Mood's own background).
 *
 * @param configJson raw `configJson` from `GET /api/tenants/:id` (`unknown`, never trusted)
 */
export function parseTenantTheme(configJson: unknown): TenantTheme {
  const empty: TenantTheme = { dashboardBackground: null, siteBackground: null };
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return empty;
  }
  const raw = (configJson as Record<string, unknown>).theme;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return empty;
  }
  const theme = raw as Record<string, unknown>;
  return { dashboardBackground: toColor(theme.dashboardBackground), siteBackground: toColor(theme.siteBackground) };
}

/** `value` when it is a valid hex colour, else `null`. */
export function toColor(value: unknown): string | null {
  return typeof value === "string" && HEX_COLOR_PATTERN.test(value) ? value : null;
}

/** The style a Mood root needs: brand variables, plus the derived palette when the tenant picked a background. */
export interface ThemedRootStyle {
  style: CSSProperties & CssVariables;
  brand: AccessibleBrandColors;
  palette: SurfacePalette | null;
}

/**
 * Builds the inline style of a Mood root (`[data-mood]` element) for a tenant (Hito 21f): the derived neutral
 * palette when `background` is set (it overrides the Mood's neutral tokens, inline wins over the
 * `[data-mood]` rule), and the brand colours re-evaluated against the surface they will actually sit on.
 *
 * @param primaryColor `Tenant.primaryColor`
 * @param background the tenant's colour for this surface, or `null` for the Mood's own
 * @param fallbackSurfaceHex what the brand colour is checked against when `background` is `null`
 *   (`NEUTRAL_SURFACE_HEX` in the dashboard, the portal page colour in the public pages)
 * @param surfaceOf which palette surface the brand colour must clear 3:1 on (the dashboard's page is
 *   `background`, the funnel's page is `muted`)
 */
export function buildThemedRootStyle(
  primaryColor: string,
  background: string | null,
  fallbackSurfaceHex: string = NEUTRAL_SURFACE_HEX,
  surfaceOf: "background" | "muted" = "background",
): ThemedRootStyle {
  const palette = background ? buildSurfacePalette(background) : null;
  const brand = getAccessibleBrandColors(primaryColor, palette ? palette[surfaceOf] : fallbackSurfaceHex);
  const style: CSSProperties & CssVariables = {
    ...(palette ? palette.variables : {}),
    "--brand-primary": brand.brandPrimary,
    "--brand-on-primary": brand.brandOnPrimary,
    "--primary": brand.brandPrimary,
    "--primary-foreground": brand.brandOnPrimary,
    colorScheme: palette?.isDark ? "dark" : "light",
  };
  return { style, brand, palette };
}
