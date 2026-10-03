import type { CSSProperties } from "react";
import { hexToRgb, normalizeHex, rgbToHex } from "@/lib/contrast";
import { buildThemedRootStyle } from "@/lib/tenant-theme";
import type { LandingConfig, LandingSectionId, LandingSectionTone } from "@/types/public";

/**
 * Pure helpers for the business's own design choices on its landing (Hito 24b, `LandingConfig.design`).
 * Unit-tested in `lib/landing-design.test.ts`.
 */

/** Background a section was given; `"plain"` when none. */
export function sectionToneOf(landing: Pick<LandingConfig, "design">, id: LandingSectionId): LandingSectionTone {
  return landing.design.sectionTones.find((item) => item.id === id)?.tone ?? "plain";
}

/**
 * Background of an "inverse" section: the brand colour taken almost to black (18% of each channel), so the
 * band reads as the business's own dark colour rather than a generic black. Falls back to a neutral dark for
 * a malformed stored colour.
 */
export function inverseBackground(primaryColor: string): string {
  try {
    const { r, g, b } = hexToRgb(normalizeHex(primaryColor));
    return rgbToHex({ r: Math.round(r * 0.18), g: Math.round(g * 0.18), b: Math.round(b * 0.18) });
  } catch {
    return "#1c1c1c";
  }
}

/**
 * Inline palette of an "inverse" section: the full neutral palette derived from {@link inverseBackground}
 * (ink, muted ink, borders, cards, all contrast-checked by `lib/surface-palette.ts`) and the brand colour
 * re-checked against that dark background, so buttons and links stay legible inside the band.
 */
export function inverseSectionStyle(primaryColor: string): CSSProperties {
  return buildThemedRootStyle(primaryColor, inverseBackground(primaryColor), undefined, "background").style;
}
