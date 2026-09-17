/**
 * WCAG contrast utilities for tenant brand theming (Hito 6).
 *
 * `Tenant.primaryColor` is an arbitrary hex color chosen by whoever
 * configured the tenant (see `prisma/schema.prisma`). Injected raw as the
 * background of the brand button/accents, two things can go wrong:
 *
 * 1. The color can be too close in lightness to the app's neutral surface
 *    (e.g. a pale tenant brand color against our near-white `--surface`),
 *    making the brand element nearly invisible — WCAG 2.1 SC 1.4.11
 *    ("Non-text Contrast") requires >= 3:1 between a UI component and its
 *    background.
 * 2. Whatever text/icon sits on top of the brand color needs a readable
 *    color (`--brand-on-primary`) — plain black or white almost always
 *    works well once (1) is satisfied, but we still pick whichever of the
 *    two reads best rather than assuming one.
 *
 * `getAccessibleBrandColors` is a pure, dependency-free, directly
 * unit-testable function implementing both checks. No DOM/network access —
 * safe to call from a Server Component per request (see
 * `app/(dashboard)/layout.tsx`).
 *
 * Note on threshold choice: an earlier version of this function compared
 * the raw brand color only against pure black/white (for the *text*
 * check) and used that same 3:1 threshold to decide whether to adjust.
 * That check can mathematically never fail: for any color, whichever of
 * black/white contrasts better against it is always >= ~4.58:1 (the ratio
 * at the luminance where both candidates tie). The adjustment that
 * actually matters in practice — and the one WCAG 1.4.11 is about — is
 * the brand color's separation from the *background it sits on*, which is
 * what's implemented below.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

/** WCAG 2.1 SC 1.4.11 threshold for non-text UI components against their background. */
export const MIN_UI_CONTRAST = 3;

/**
 * Hex approximation of this app's neutral `--surface` token
 * (`oklch(0.99 0.003 260)` in `app/globals.css`). Used as the default
 * background to check tenant brand colors against when the caller doesn't
 * have a more specific one on hand.
 */
export const NEUTRAL_SURFACE_HEX = "#fcfcfe";

const HEX_PATTERN = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Normalizes `#abc` / `abc` / `#aabbcc` / `aabbcc` to a lowercase `#aabbcc`. Throws on malformed input. */
export function normalizeHex(hex: string): string {
  const match = HEX_PATTERN.exec(hex.trim());
  if (!match) {
    throw new Error(`Invalid hex color: "${hex}"`);
  }
  const digits = match[1];
  const expanded =
    digits.length === 3
      ? digits
          .split("")
          .map((c) => c + c)
          .join("")
      : digits;
  return `#${expanded.toLowerCase()}`;
}

export function hexToRgb(hex: string): Rgb {
  const normalized = normalizeHex(hex);
  const intValue = parseInt(normalized.slice(1), 16);
  return {
    r: (intValue >> 16) & 255,
    g: (intValue >> 8) & 255,
    b: intValue & 255,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const toHex = (channel: number) => Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function srgbChannelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function relativeLuminance(rgb: Rgb): number {
  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colors, in the range [1, 21]. */
export function contrastRatio(hexA: string, hexB: string): number {
  const luminanceA = relativeLuminance(hexToRgb(hexA));
  const luminanceB = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(luminanceA, luminanceB);
  const darker = Math.min(luminanceA, luminanceB);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return { h: h * 60, s, l };
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hn = h / 360;
  return {
    r: hue2rgb(p, q, hn + 1 / 3) * 255,
    g: hue2rgb(p, q, hn) * 255,
    b: hue2rgb(p, q, hn - 1 / 3) * 255,
  };
}

export interface AccessibleBrandColors {
  /** The (possibly lightness-adjusted) brand color, safe to use as a background. */
  brandPrimary: string;
  /** `#ffffff` or `#000000` — whichever text color reads best on `brandPrimary`. */
  brandOnPrimary: string;
  /** True if the raw input color needed a lightness adjustment to clear `MIN_UI_CONTRAST` against `surfaceHex`. */
  adjusted: boolean;
  /** Final contrast ratio between `brandPrimary` and `surfaceHex`. */
  contrastVsSurface: number;
  /** Final contrast ratio between `brandPrimary` and `brandOnPrimary`. */
  contrastVsText: number;
}

const MAX_ADJUSTMENT_STEPS = 50;
const LIGHTNESS_STEP = 0.02;

/**
 * Computes a WCAG-AA-safe `{ brandPrimary, brandOnPrimary }` pair from a
 * tenant's raw `primaryColor`.
 *
 * 1. If `primaryColor` doesn't clear `MIN_UI_CONTRAST` (3:1) against
 *    `surfaceHex`, nudges its HSL lightness away from the surface's
 *    lightness (darker if the surface is light, lighter if the surface is
 *    dark) in small steps until it does, capped at `MAX_ADJUSTMENT_STEPS`
 *    so it always terminates.
 * 2. Picks whichever of pure black/white contrasts best against the
 *    (possibly adjusted) `brandPrimary` as `brandOnPrimary`.
 *
 * @param primaryColorHex - `Tenant.primaryColor`, any `#rgb`/`#rrggbb` hex.
 * @param surfaceHex - the background the brand element sits on; defaults
 *   to this app's `--surface` token (`NEUTRAL_SURFACE_HEX`).
 */
export function getAccessibleBrandColors(
  primaryColorHex: string,
  surfaceHex: string = NEUTRAL_SURFACE_HEX,
): AccessibleBrandColors {
  let rgb = hexToRgb(primaryColorHex);
  const surfaceIsLight = relativeLuminance(hexToRgb(surfaceHex)) >= 0.5;

  let contrastVsSurface = contrastRatio(rgbToHex(rgb), surfaceHex);
  let adjusted = false;

  if (contrastVsSurface < MIN_UI_CONTRAST) {
    adjusted = true;
    const hsl = rgbToHsl(rgb);
    let l = hsl.l;

    for (let i = 0; i < MAX_ADJUSTMENT_STEPS; i++) {
      l = surfaceIsLight ? Math.max(0, l - LIGHTNESS_STEP) : Math.min(1, l + LIGHTNESS_STEP);
      const candidateRgb = hslToRgb({ h: hsl.h, s: hsl.s, l });
      rgb = candidateRgb;
      contrastVsSurface = contrastRatio(rgbToHex(candidateRgb), surfaceHex);
      if (contrastVsSurface >= MIN_UI_CONTRAST) {
        break;
      }
      if (l <= 0 || l >= 1) {
        break; // hit the end of the lightness range, stop iterating
      }
    }
  }

  const brandPrimary = rgbToHex(rgb);
  const ratioVsWhite = contrastRatio(brandPrimary, "#ffffff");
  const ratioVsBlack = contrastRatio(brandPrimary, "#000000");
  const brandOnPrimary = ratioVsWhite >= ratioVsBlack ? "#ffffff" : "#000000";

  return {
    brandPrimary,
    brandOnPrimary,
    adjusted,
    contrastVsSurface,
    contrastVsText: Math.max(ratioVsWhite, ratioVsBlack),
  };
}
