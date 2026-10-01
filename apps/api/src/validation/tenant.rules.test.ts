import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_MOOD, isValidCurrencyCode, isValidMood, MOOD_VALUES, resolveMoodFromConfigJson } from "./tenant.rules";

/**
 * Tests for `isValidCurrencyCode` (Hito 17, `Tenant.currencyCode`, gate 4.1
 * approved). Pure format check only — see the function's doc comment for
 * why this is a shape check (3-letter uppercase) rather than a lookup
 * against the real ISO 4217 currency list, same lightweight approach as
 * `isValidHexColor` in this same file.
 */
describe("isValidCurrencyCode", () => {
  it("accepts 3-letter uppercase codes", () => {
    assert.equal(isValidCurrencyCode("EUR"), true);
    assert.equal(isValidCurrencyCode("USD"), true);
    assert.equal(isValidCurrencyCode("GBP"), true);
  });

  it("rejects lowercase or mixed-case input", () => {
    assert.equal(isValidCurrencyCode("eur"), false);
    assert.equal(isValidCurrencyCode("Eur"), false);
    assert.equal(isValidCurrencyCode("eUR"), false);
  });

  it("rejects the wrong length", () => {
    assert.equal(isValidCurrencyCode("EU"), false);
    assert.equal(isValidCurrencyCode("EURO"), false);
    assert.equal(isValidCurrencyCode(""), false);
  });

  it("rejects non-letter characters", () => {
    assert.equal(isValidCurrencyCode("EU1"), false);
    assert.equal(isValidCurrencyCode("E-R"), false);
    assert.equal(isValidCurrencyCode(" EUR"), false);
    assert.equal(isValidCurrencyCode("EUR "), false);
  });

  it("does NOT validate against the real ISO 4217 list (format-only, matches isValidHexColor's approach)", () => {
    // 'ZZZ' is shaped like a currency code but is not a real ISO 4217
    // currency. This is a deliberate, documented limitation, not a bug.
    assert.equal(isValidCurrencyCode("ZZZ"), true);
  });
});

/**
 * Tests for `isValidMood` (Hito 17a, `docs/hitos/16c_dev_technical_feasibility.md`
 * section 2). `mood` lives inside `Tenant.configJson`, not a real column —
 * this is a closed 3-value list, unlike `isValidCurrencyCode`'s open format
 * check, so it is exhaustively tested against `MOOD_VALUES` rather than a
 * regex pattern.
 */
describe("isValidMood", () => {
  it("accepts exactly the 3 defined Moods", () => {
    assert.deepEqual(MOOD_VALUES, ["contemporaneo", "editorial", "artesanal"]);
    for (const mood of MOOD_VALUES) {
      assert.equal(isValidMood(mood), true);
    }
  });

  it("rejects case variants, near-misses and unrelated strings", () => {
    assert.equal(isValidMood("Contemporaneo"), false);
    assert.equal(isValidMood("CONTEMPORANEO"), false);
    assert.equal(isValidMood("editorial "), false);
    assert.equal(isValidMood("artesanal2"), false);
    assert.equal(isValidMood(""), false);
    assert.equal(isValidMood("minimalista"), false);
  });
});

describe("resolveMoodFromConfigJson", () => {
  it("returns the stored Mood when it is valid", () => {
    for (const mood of MOOD_VALUES) {
      assert.equal(resolveMoodFromConfigJson({ mood, other: 1 }), mood);
    }
  });

  it("falls back to the default Mood for anything else", () => {
    for (const raw of [null, undefined, "editorial", [], {}, { mood: "Editorial" }, { mood: 3 }]) {
      assert.equal(resolveMoodFromConfigJson(raw), DEFAULT_MOOD);
    }
  });
});
