/**
 * Unit tests for `booking-contact-name.rules.ts`. No test runner is installed
 * in `apps/api` (and dependencies may not be added), so this uses Node's
 * built-in `node:test` through the `tsx` already in the monorepo:
 *
 *   npx tsx --test apps/api/src/validation/booking-contact-name.rules.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeContactName,
  resolveBookingContactName,
  resolveContactNameForCreate,
} from "./booking-contact-name.rules";

test("normalizeContactName: trims and keeps real names", () => {
  assert.equal(normalizeContactName("  Ana  "), "Ana");
  assert.equal(normalizeContactName("Ana"), "Ana");
});

test("normalizeContactName: undefined, null, empty and whitespace-only become null", () => {
  assert.equal(normalizeContactName(undefined), null);
  assert.equal(normalizeContactName(null), null);
  assert.equal(normalizeContactName(""), null);
  assert.equal(normalizeContactName("   \t"), null);
});

test("resolveContactNameForCreate: explicit name wins over the user's name", () => {
  assert.equal(resolveContactNameForCreate("Beatriz", "Ana"), "Beatriz");
});

test("resolveContactNameForCreate: without explicit name it snapshots the user's name", () => {
  assert.equal(resolveContactNameForCreate(undefined, "Ana"), "Ana");
  assert.equal(resolveContactNameForCreate("  ", "Ana"), "Ana");
});

test("resolveBookingContactName: contactName ?? user.name", () => {
  assert.equal(resolveBookingContactName({ contactName: "Beatriz" }, "Ana"), "Beatriz");
  assert.equal(resolveBookingContactName({ contactName: null }, "Ana"), "Ana");
  assert.equal(resolveBookingContactName({ contactName: "  " }, "Ana"), "Ana");
});
