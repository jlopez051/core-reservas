/**
 * Unit tests for `lib/getting-started.ts` (Hito 26b). Run with `npx tsx --test apps/web/lib/getting-started.test.ts`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeGettingStartedSteps, NEUTRAL_START_COLOR, type GettingStartedInput } from "./getting-started";

const fresh: GettingStartedInput = {
  configJson: { mood: "contemporaneo" },
  logoUrl: null,
  primaryColor: NEUTRAL_START_COLOR,
  activeServiceCount: 0,
  activeResourceCount: 0,
  bookingCount: 0,
  legal: { legalName: null, contactEmail: null },
  landingEnabled: false,
};

test("a freshly created business has every step pending, in order", () => {
  const steps = computeGettingStartedSteps(fresh);
  assert.deepEqual(
    steps.map((step) => step.id),
    ["profile", "services", "team", "brand", "legal", "website", "booking"],
  );
  assert.equal(steps.some((step) => step.done), false);
});

test("a set-up business has every step done", () => {
  const steps = computeGettingStartedSteps({
    configJson: { onboarding: { profileReviewed: true } },
    logoUrl: null,
    primaryColor: "#7A8B5C",
    activeServiceCount: 3,
    activeResourceCount: 2,
    bookingCount: 1,
    legal: { legalName: "Estudio S.L.", contactEmail: "hola@estudio.es" },
    landingEnabled: true,
  });
  assert.equal(steps.every((step) => step.done), true);
});

test("brand counts a logo even with the neutral colour; legal needs both fields", () => {
  const steps = computeGettingStartedSteps({ ...fresh, logoUrl: "https://x.test/logo.png", legal: { legalName: "A", contactEmail: " " } });
  assert.equal(steps.find((step) => step.id === "brand")?.done, true);
  assert.equal(steps.find((step) => step.id === "legal")?.done, false);
});

test("a malformed configJson never marks the profile step done", () => {
  for (const configJson of [null, "x", [], { onboarding: "yes" }, { onboarding: { profileReviewed: "true" } }]) {
    assert.equal(computeGettingStartedSteps({ ...fresh, configJson })[0]?.done, false);
  }
});
