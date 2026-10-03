import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio } from "./contrast";
import { inverseBackground, inverseSectionStyle, sectionToneOf } from "./landing-design";

const design = { fontPair: "mood" as const, hero: "mood" as const, servicesLayout: "mood" as const, teamLayout: "mood" as const };

test("sectionToneOf returns the chosen tone, plain by default", () => {
  const landing = { design: { ...design, sectionTones: [{ id: "about" as const, tone: "inverse" as const }] } };
  assert.equal(sectionToneOf(landing, "about"), "inverse");
  assert.equal(sectionToneOf(landing, "faq"), "plain");
});

test("inverseBackground is a dark tone of the brand colour", () => {
  assert.equal(inverseBackground("#2f6b4f"), "#08130e");
  assert.equal(inverseBackground("not-a-colour"), "#1c1c1c");
});

test("inverseSectionStyle keeps text and the brand button legible on the band, for light and dark brands", () => {
  for (const brand of ["#2f6b4f", "#fff3a8", "#000000", "#e11d48"]) {
    const style = inverseSectionStyle(brand) as Record<string, string>;
    const background = style["--surface"] ?? "";
    assert.ok(contrastRatio(style["--ink"] ?? "", background) >= 7, `${brand}: ink`);
    assert.ok(contrastRatio(style["--ink-muted"] ?? "", background) >= 4.5, `${brand}: muted ink`);
    assert.ok(contrastRatio(style["--brand-primary"] ?? "", background) >= 3, `${brand}: button`);
  }
});
