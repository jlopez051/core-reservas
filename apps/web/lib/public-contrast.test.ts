/**
 * The portal's brand tokens with extreme primary colours (Hito 12 M5, `10a` 2.2/R1-R5). Uses the REAL mechanism
 * (`getPortalBrandColors` = `getAccessibleBrandColors` against the portal's darkest background) and the real
 * token values, and asserts the WCAG facts the design depends on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio, NEUTRAL_SURFACE_HEX } from "./contrast";
import { getPortalBrandColors, PORTAL_PAGE_HEX } from "./public-theme";

/** Hex of the neutral tokens (`app/globals.css`, oklch -> sRGB): the ratios are computed with the same formula the app uses. */
const SURFACE = "#fbfcfe";
const INK = "#0c1015";
const INK_MUTED = "#5f646b"; // ~ oklch(0.5 0.014 260)
const BORDER_STRONG = "#81868f"; // oklch(0.62 0.014 260)
const BORDER = "#dbdee3";

const EXTREMES: Array<[string, string]> = [
  ["muy claro", "#FFF3A8"],
  ["casi blanco", "#F2F2F7"],
  ["muy oscuro", "#0A0F2C"],
  ["negro", "#000000"],
  ["saturado magenta", "#FF0080"],
  ["saturado cian", "#00D5FF"],
  ["saturado amarillo", "#FFD400"],
  ["naranja", "#FF6A00"],
  ["azul medio", "#2F5BFF"],
];

test("the page background hex really is the darker neutral", () => {
  assert.ok(contrastRatio(PORTAL_PAGE_HEX, "#000000") < contrastRatio(SURFACE, "#000000"));
});

for (const [label, hex] of EXTREMES) {
  test(`brand ${label} (${hex}): fill >= 3:1 on BOTH backgrounds, text on the fill >= 4.5:1`, () => {
    const { brandPrimary, brandOnPrimary } = getPortalBrandColors(hex);
    assert.ok(contrastRatio(brandPrimary, PORTAL_PAGE_HEX) >= 3, `fill vs page ${contrastRatio(brandPrimary, PORTAL_PAGE_HEX)}`);
    assert.ok(contrastRatio(brandPrimary, SURFACE) >= 3, "fill vs surface");
    assert.ok(contrastRatio(brandPrimary, NEUTRAL_SURFACE_HEX) >= 3, "fill vs the dashboard surface constant");
    assert.ok(contrastRatio(brandOnPrimary, brandPrimary) >= 4.5, `text on fill ${contrastRatio(brandOnPrimary, brandPrimary)}`);
  });
}

test("fixed neutrals: ink/ink-muted on both backgrounds (AA text), border-strong >= 3:1 (A3), old border 1.31:1 (why it was replaced)", () => {
  for (const bg of [SURFACE, PORTAL_PAGE_HEX]) {
    assert.ok(contrastRatio(INK, bg) >= 15, "ink");
    assert.ok(contrastRatio(INK_MUTED, bg) >= 4.5, `ink-muted on ${bg}`);
    assert.ok(contrastRatio(BORDER_STRONG, bg) >= 3, `border-strong on ${bg}`);
  }
  assert.ok(contrastRatio(BORDER, SURFACE) < 1.5);
});

test("brand tint (8% brand into the surface) keeps ink-muted AA even with a black brand (10a R3/R7)", () => {
  // Worst case = black brand: 8% black mixed into the surface (sRGB approximation of the oklab mix).
  const mix = (a: number, b: number) => Math.round(a * 0.92 + b * 0.08);
  const [r, g, b] = [0xfb, 0xfc, 0xfe].map((c) => mix(c, 0));
  const tint = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  assert.ok(contrastRatio(INK_MUTED, tint) >= 4.5, `ink-muted on tint ${contrastRatio(INK_MUTED, tint)}`);
  assert.ok(contrastRatio(INK, tint) >= 15);
});

test("error text: --destructive on the portal page background is < 4.5:1, which is why field errors are ink text + destructive icon", () => {
  const DESTRUCTIVE = "#e7000b";
  assert.ok(contrastRatio(DESTRUCTIVE, SURFACE) >= 4.5);
  assert.ok(contrastRatio(DESTRUCTIVE, PORTAL_PAGE_HEX) < 4.5);
  assert.ok(contrastRatio(DESTRUCTIVE, PORTAL_PAGE_HEX) >= 3); // the non-text icon/border needs only 3:1
});
