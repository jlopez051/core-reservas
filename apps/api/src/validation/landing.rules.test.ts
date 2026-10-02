import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANDING_SECTION_IDS, type LandingSection } from "@core-reservas/types";
import { createDefaultLandingConfig, isHttpsUrl, isValidLandingSections, LANDING_LIMITS } from "./landing.rules";

describe("isHttpsUrl", () => {
  it("accepts absolute https URLs", () => {
    assert.equal(isHttpsUrl("https://example.com/a.jpg"), true);
    assert.equal(isHttpsUrl("https://maps.app.goo.gl/abc"), true);
  });

  it("rejects every other scheme, relative URLs and garbage", () => {
    assert.equal(isHttpsUrl("http://example.com"), false);
    assert.equal(isHttpsUrl("javascript:alert(1)"), false);
    assert.equal(isHttpsUrl("data:image/png;base64,AAAA"), false);
    assert.equal(isHttpsUrl("//example.com/a.jpg"), false);
    assert.equal(isHttpsUrl("/a.jpg"), false);
    assert.equal(isHttpsUrl("not a url"), false);
  });

  it("rejects URLs over the length limit", () => {
    assert.equal(isHttpsUrl(`https://example.com/${"a".repeat(LANDING_LIMITS.url)}`), false);
  });
});

describe("isValidLandingSections", () => {
  const all = (): LandingSection[] => LANDING_SECTION_IDS.map((id) => ({ id, visible: true }));

  it("accepts every id once, in any order", () => {
    assert.equal(isValidLandingSections(all()), true);
    assert.equal(isValidLandingSections([...all()].reverse()), true);
  });

  it("accepts hiding optional sections", () => {
    const sections = all().map((s) => (s.id === "gallery" || s.id === "faq" ? { ...s, visible: false } : s));
    assert.equal(isValidLandingSections(sections), true);
  });

  it("rejects hiding services or hours", () => {
    for (const required of ["services", "hours"] as const) {
      const sections = all().map((s) => (s.id === required ? { ...s, visible: false } : s));
      assert.equal(isValidLandingSections(sections), false, required);
    }
  });

  it("rejects missing or duplicated ids", () => {
    assert.equal(isValidLandingSections(all().slice(1)), false);
    const duplicated = all();
    duplicated[1] = { id: "services", visible: true };
    assert.equal(isValidLandingSections(duplicated), false);
  });
});

describe("createDefaultLandingConfig", () => {
  it("is unpublished and lists every section visible", () => {
    const config = createDefaultLandingConfig();
    assert.equal(config.enabled, false);
    assert.equal(isValidLandingSections(config.sections), true);
  });
});
