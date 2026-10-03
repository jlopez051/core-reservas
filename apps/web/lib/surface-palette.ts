import { contrastRatio, hexToRgb, normalizeHex, relativeLuminance, rgbToHex } from "@/lib/contrast";
import type { CssVariables, SurfacePalette } from "@/types/theme";

/** WCAG AA for body text. */
const MIN_TEXT_CONTRAST = 4.5;
/** WCAG 1.4.11 for meaningful non-text strokes (the same 3:1 `--border-strong` keeps on the Mood palettes). */
const MIN_STROKE_CONTRAST = 3;

const DARK_INK = "#17171a";
const LIGHT_INK = "#f7f7f5";

/**
 * Status and error tokens for a dark background: the same values as the `.dark` block of `app/globals.css`,
 * whose fills are tuned to read on dark surfaces. A light background keeps the `:root` values.
 */
const DARK_STATUS_VARIABLES: CssVariables = {
  "--destructive": "oklch(0.704 0.191 22.216)",
  "--status-pending": "oklch(0.75 0.15 79.1)",
  "--status-pending-foreground": "oklch(0.15 0.05 70)",
  "--status-confirmed": "oklch(0.68 0.16 145)",
  "--status-confirmed-foreground": "oklch(0.15 0.05 150)",
  "--status-cancelled": "oklch(0.6 0.2 25)",
  "--status-cancelled-foreground": "oklch(0.98 0.01 25)",
  "--status-completed": "oklch(0.65 0.1 250)",
  "--status-completed-foreground": "oklch(0.15 0.02 250)",
  "--status-no-show": "oklch(0.66 0.12 310)",
  "--status-no-show-foreground": "oklch(0.15 0.02 310)",
  "--error-surface": "oklch(0.22 0.03 27)",
};

/** Linear blend of two hex colours in sRGB, `t` = share of `to` (0..1). */
function mix(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
}

/**
 * Blends `background` towards `toward` by `t`, backing off in steps while `ink` would fall under
 * {@link MIN_TEXT_CONTRAST} on the result, so a surface never costs the text its contrast.
 */
function surface(background: string, toward: string, t: number, ink: string): string {
  for (let share = t; share > 0; share -= 0.01) {
    const candidate = mix(background, toward, share);
    if (contrastRatio(ink, candidate) >= MIN_TEXT_CONTRAST) {
      return candidate;
    }
  }
  return background;
}

/** The first blend of `background` towards `ink`, from `start`, that clears `min` against every surface. */
function firstClearing(background: string, ink: string, start: number, min: number, surfaces: string[]): string {
  for (let share = start; share <= 1; share += 0.02) {
    const candidate = mix(background, ink, share);
    if (surfaces.every((s) => contrastRatio(candidate, s) >= min)) {
      return candidate;
    }
  }
  return ink;
}

/**
 * Derives the whole neutral palette (cards, subtle fills, borders, side bar, text) from ONE background colour
 * picked by the tenant (Hito 21f), so any colour stays readable without the tenant having to think about
 * contrast:
 * - text is a near-black or near-white ink, whichever contrasts more (pure black/white for mid tones, where
 *   the softened inks would fall under 4.5:1);
 * - surfaces are small blends of the background, each backed off until the ink still reads at 4.5:1 on it;
 * - secondary text and strong borders are the first blend towards the ink that clears 4.5:1 / 3:1 on every
 *   surface they sit on;
 * - a dark background also swaps in the dark status colours of `app/globals.css` and `color-scheme: dark`.
 *
 * The brand colour is NOT part of this palette: callers re-run `getAccessibleBrandColors` against it.
 *
 * @param backgroundHex the tenant's colour, `#rgb` or `#rrggbb` (already validated by the API)
 * @returns the palette and the CSS custom properties that apply it
 */
export function buildSurfacePalette(backgroundHex: string): SurfacePalette {
  const background = normalizeHex(backgroundHex);
  const isDark = relativeLuminance(hexToRgb(background)) < 0.18;

  const softInk = isDark ? LIGHT_INK : DARK_INK;
  const ink = contrastRatio(softInk, background) >= 7 ? softInk : isDark ? "#ffffff" : "#000000";

  const card = isDark ? surface(background, ink, 0.06, ink) : surface(background, "#ffffff", 0.6, ink);
  const muted = surface(background, ink, 0.05, ink);
  const sidebar = surface(background, ink, 0.03, ink);
  const sidebarAccent = surface(background, ink, 0.08, ink);
  const border = mix(background, ink, 0.14);
  const inkMuted = firstClearing(background, ink, 0.55, MIN_TEXT_CONTRAST, [background, card, muted, sidebar]);
  const borderStrong = firstClearing(background, ink, 0.3, MIN_STROKE_CONTRAST, [background, muted]);
  const inkDisabled = mix(background, ink, 0.35);

  const variables: CssVariables = {
    "--background": background,
    "--foreground": ink,
    "--card": card,
    "--card-foreground": ink,
    "--popover": card,
    "--popover-foreground": ink,
    "--secondary": muted,
    "--secondary-foreground": ink,
    "--muted": muted,
    "--muted-foreground": inkMuted,
    "--accent": muted,
    "--accent-foreground": ink,
    "--border": border,
    "--input": border,
    "--ring": borderStrong,
    "--border-strong": borderStrong,
    "--sidebar": sidebar,
    "--sidebar-foreground": ink,
    "--sidebar-accent": sidebarAccent,
    "--sidebar-accent-foreground": ink,
    "--sidebar-border": border,
    "--sidebar-ring": borderStrong,
    "--surface": background,
    "--ink": ink,
    "--ink-muted": inkMuted,
    "--ink-disabled": inkDisabled,
    ...(isDark ? DARK_STATUS_VARIABLES : {}),
  };

  return { isDark, background, card, muted, ink, inkMuted, borderStrong, variables };
}
