import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LandingConfig } from "@core-reservas/types";
import { landingConfigSchema, readLandingConfig } from "./landing.schema";
import { createDefaultLandingConfig, LANDING_LIMITS } from "../validation/landing.rules";

function validLanding(): LandingConfig {
  return {
    ...createDefaultLandingConfig(),
    enabled: true,
    hero: { headline: "Titular", subheadline: null },
    about: { text: "Texto", imageUrl: "https://example.com/a.jpg" },
    gallery: [{ url: "https://example.com/g.jpg", alt: "Interior" }],
    contact: {
      address: "Calle 1",
      mapsUrl: "https://maps.example.com/x",
      phone: "+34 600 000 000",
      email: "hola@example.com",
      social: [{ network: "instagram", url: "https://instagram.com/x" }],
    },
    faq: [{ question: "¿Pregunta?", answer: "Respuesta" }],
    seo: { description: "Descripción" },
  };
}

describe("landingConfigSchema", () => {
  it("accepts a full valid landing", () => {
    assert.equal(landingConfigSchema.safeParse(validLanding()).success, true);
  });

  it("normalizes blank optional texts and email to null", () => {
    const input = validLanding();
    const parsed = landingConfigSchema.parse({
      ...input,
      hero: { headline: "   ", subheadline: "" },
      contact: { ...input.contact, email: " " },
    });
    assert.equal(parsed.hero.headline, null);
    assert.equal(parsed.hero.subheadline, null);
    assert.equal(parsed.contact.email, null);
  });

  it("rejects non-https URLs anywhere", () => {
    const input = validLanding();
    const bad = [
      { ...input, about: { text: "x", imageUrl: "javascript:alert(1)" } },
      { ...input, gallery: [{ url: "http://example.com/g.jpg", alt: "x" }] },
      { ...input, contact: { ...input.contact, mapsUrl: "data:text/html,x" } },
      { ...input, contact: { ...input.contact, social: [{ network: "web", url: "ftp://x.com" }] } },
    ];
    for (const value of bad) {
      assert.equal(landingConfigSchema.safeParse(value).success, false);
    }
  });

  it("rejects unknown keys (strict)", () => {
    assert.equal(landingConfigSchema.safeParse({ ...validLanding(), html: "<b>x</b>" }).success, false);
    const input = validLanding();
    assert.equal(
      landingConfigSchema.safeParse({ ...input, hero: { ...input.hero, extra: "x" } }).success,
      false,
    );
  });

  it("enforces length and count limits", () => {
    const input = validLanding();
    assert.equal(
      landingConfigSchema.safeParse({ ...input, hero: { headline: "a".repeat(LANDING_LIMITS.headline + 1), subheadline: null } })
        .success,
      false,
    );
    const tooMany = Array.from({ length: LANDING_LIMITS.galleryItems + 1 }, () => input.gallery[0]);
    assert.equal(landingConfigSchema.safeParse({ ...input, gallery: tooMany }).success, false);
  });

  it("rejects hidden required sections", () => {
    const input = validLanding();
    const sections = input.sections.map((s) => (s.id === "services" ? { ...s, visible: false } : s));
    assert.equal(landingConfigSchema.safeParse({ ...input, sections }).success, false);
  });
});

describe("readLandingConfig", () => {
  it("returns the stored landing when valid", () => {
    const stored = validLanding();
    assert.deepEqual(readLandingConfig({ mood: "editorial", landing: stored }), stored);
  });

  it("falls back to the unpublished default for missing or invalid data", () => {
    const fallback = createDefaultLandingConfig();
    assert.deepEqual(readLandingConfig(null), fallback);
    assert.deepEqual(readLandingConfig({}), fallback);
    assert.deepEqual(readLandingConfig([]), fallback);
    assert.deepEqual(readLandingConfig({ landing: { ...validLanding(), enabled: "yes" } }), fallback);
  });
});
