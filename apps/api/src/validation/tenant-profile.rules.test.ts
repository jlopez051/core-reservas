import { test } from "node:test";
import assert from "node:assert/strict";
import { hasOpenBeforeClose, isValidBusinessPhone } from "./tenant.rules";

test("hasOpenBeforeClose accepts closed days and ordered windows", () => {
  assert.equal(hasOpenBeforeClose({ mon: { open: "09:00", close: "14:00" }, sun: null }), true);
});

test("hasOpenBeforeClose rejects a window that closes before or when it opens", () => {
  assert.equal(hasOpenBeforeClose({ mon: { open: "14:00", close: "09:00" } }), false);
  assert.equal(hasOpenBeforeClose({ tue: { open: "09:00", close: "09:00" } }), false);
});

test("isValidBusinessPhone", () => {
  assert.equal(isValidBusinessPhone("+34 600 123 456"), true);
  assert.equal(isValidBusinessPhone("600123456"), true);
  assert.equal(isValidBusinessPhone("12345"), false);
  assert.equal(isValidBusinessPhone("+34-600"), false);
  assert.equal(isValidBusinessPhone("1234567890123456"), false);
});
