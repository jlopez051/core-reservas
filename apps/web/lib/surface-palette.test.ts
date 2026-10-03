import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrastRatio } from "@/lib/contrast";
import { buildSurfacePalette } from "@/lib/surface-palette";
import { buildThemedRootStyle, parseTenantTheme } from "@/lib/tenant-theme";

/** Light, dark, mid tones (the hardest case: black and white text both sit near 4.5:1), saturated and odd colours. */
const BACKGROUNDS = [
  "#ffffff", "#000000", "#fff", "#f5efe6", "#fdf6e3", "#e8f0ff", "#777777", "#808080", "#767676", "#8a8a8a",
  "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff", "#1e3a5f", "#0b0f1a", "#2d1b0e", "#556b2f",
  "#c0392b", "#16a085", "#f39c12", "#8e44ad", "#7f8c8d", "#bdc3c7", "#34495e", "#ffc0cb", "#9fa8da", "#6d4c41",
];

describe("buildSurfacePalette (Hito 21f)", () => {
  for (const bg of BACKGROUNDS) {
    it(`keeps every text and stroke readable on ${bg}`, () => {
      const p = buildSurfacePalette(bg);
      const sidebar = p.variables["--sidebar"];
      const sidebarAccent = p.variables["--sidebar-accent"];
      for (const s of [p.background, p.card, p.muted, sidebar, sidebarAccent]) {
        assert.ok(contrastRatio(p.ink, s) >= 4.5, `ink on ${s}: ${contrastRatio(p.ink, s).toFixed(2)}`);
      }
      for (const s of [p.background, p.card, p.muted, sidebar]) {
        assert.ok(contrastRatio(p.inkMuted, s) >= 4.5, `muted text on ${s}: ${contrastRatio(p.inkMuted, s).toFixed(2)}`);
      }
      for (const s of [p.background, p.muted]) {
        assert.ok(contrastRatio(p.borderStrong, s) >= 3, `strong border on ${s}: ${contrastRatio(p.borderStrong, s).toFixed(2)}`);
      }
    });
  }

  it("uses light text and the dark status colours on a dark background", () => {
    const p = buildSurfacePalette("#101418");
    assert.equal(p.isDark, true);
    assert.ok(p.variables["--status-pending"]);
    assert.ok(contrastRatio(p.ink, "#ffffff") < 1.1);
  });

  it("uses dark text and keeps the default status colours on a light background", () => {
    const p = buildSurfacePalette("#f5efe6");
    assert.equal(p.isDark, false);
    assert.equal(p.variables["--status-pending"], undefined);
    assert.ok(contrastRatio(p.ink, "#000000") < 1.2);
  });

  it("paints the chosen colour as the page and the surface", () => {
    const p = buildSurfacePalette("#ABC");
    assert.equal(p.variables["--background"], "#aabbcc");
    assert.equal(p.variables["--surface"], "#aabbcc");
  });
});

describe("buildThemedRootStyle (Hito 21f)", () => {
  it("only sets brand variables when there is no background", () => {
    const { style, palette } = buildThemedRootStyle("#3355ff", null);
    assert.equal(palette, null);
    assert.equal(style["--background"], undefined);
    assert.ok(style["--brand-primary"]);
    assert.equal(style.colorScheme, "light");
  });

  for (const [bg, brand] of [["#0b0f1a", "#111111"], ["#ffffff", "#fff3a8"], ["#808080", "#7f7f7f"], ["#f5efe6", "#c49a6c"]]) {
    it(`keeps the brand colour at 3:1 on the page for ${brand} on ${bg}`, () => {
      const { brand: b, palette } = buildThemedRootStyle(brand, bg, undefined, "muted");
      assert.ok(palette);
      assert.ok(contrastRatio(b.brandPrimary, palette.muted) >= 3, `${b.brandPrimary} on ${palette.muted}: ${contrastRatio(b.brandPrimary, palette.muted).toFixed(2)}`);
    });
  }

  it("switches the colour scheme to dark on a dark background", () => {
    assert.equal(buildThemedRootStyle("#3355ff", "#111111").style.colorScheme, "dark");
  });
});

describe("parseTenantTheme (Hito 21f)", () => {
  it("reads valid colours and drops invalid ones", () => {
    assert.deepEqual(parseTenantTheme({ theme: { dashboardBackground: "#112233", siteBackground: "blue" } }), {
      dashboardBackground: "#112233",
      siteBackground: null,
    });
  });

  it("falls back to nulls on malformed configJson", () => {
    for (const raw of [null, undefined, 1, [], {}, { theme: [] }, { theme: "x" }]) {
      assert.deepEqual(parseTenantTheme(raw), { dashboardBackground: null, siteBackground: null });
    }
  });
});
