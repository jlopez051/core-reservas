/**
 * Background colours a tenant picks on top of its Mood (Hito 21f, `docs/hitos/21f_fondos_y_moods.md`).
 * Stored in `Tenant.configJson.theme`; mirrors `apps/api/src/validation/tenant.rules.ts#TenantTheme`
 * (kept in sync by hand: the two apps share no runtime code). `null` = the Mood's own background.
 */
export interface TenantTheme {
  /** Background of the private dashboard. */
  dashboardBackground: string | null;
  /** Background of the public pages: landing, booking funnel, privacy notice, manage-booking page. */
  siteBackground: string | null;
}

/** A CSS custom-property map that can be spread into a React `style`. */
export type CssVariables = Record<`--${string}`, string>;

/**
 * The neutral palette derived from one background colour (`lib/surface-palette.ts#buildSurfacePalette`).
 * Every value is a `#rrggbb` hex so its contrast can be checked in tests.
 */
export interface SurfacePalette {
  /** True when the text on this background is light. */
  isDark: boolean;
  /** The background itself (normalised hex): `--background` and `--surface`. */
  background: string;
  /** Cards and popovers. */
  card: string;
  /** Subtle fills, and the funnel page behind its cards. */
  muted: string;
  /** Main text. */
  ink: string;
  /** Secondary text, at least 4.5:1 on `background`, `card` and `muted`. */
  inkMuted: string;
  /** Non-text strokes that must stay visible, at least 3:1 on `background` and `muted`. */
  borderStrong: string;
  /** The CSS custom properties to apply on the Mood root (overrides the Mood's neutral tokens). */
  variables: CssVariables;
}
