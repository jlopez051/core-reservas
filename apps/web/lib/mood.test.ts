import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_MOOD, MOOD_VALUES, parseMood } from "./mood";

describe("parseMood", () => {
  it("accepts each of the 3 defined Moods from a real configJson shape", () => {
    for (const mood of MOOD_VALUES) {
      assert.equal(parseMood({ mood }), mood);
    }
  });

  it("defaults to 'contemporaneo' for null/undefined configJson (tenant never picked a Mood)", () => {
    assert.equal(parseMood(null), DEFAULT_MOOD);
    assert.equal(parseMood(undefined), DEFAULT_MOOD);
  });

  it("defaults for an empty object (Tenant.configJson's own DB default, '{}')", () => {
    assert.equal(parseMood({}), DEFAULT_MOOD);
  });

  it("defaults for a configJson with other keys but no 'mood'", () => {
    assert.equal(parseMood({ someOtherFutureKey: true }), DEFAULT_MOOD);
  });

  it("defaults for a malformed 'mood' (wrong type, unknown value, whitespace)", () => {
    assert.equal(parseMood({ mood: 123 }), DEFAULT_MOOD);
    assert.equal(parseMood({ mood: null }), DEFAULT_MOOD);
    assert.equal(parseMood({ mood: "Contemporaneo" }), DEFAULT_MOOD);
    assert.equal(parseMood({ mood: "minimalista" }), DEFAULT_MOOD);
    assert.equal(parseMood({ mood: " editorial" }), DEFAULT_MOOD);
  });

  it("defaults for non-object configJson (array, string, number — should never happen but never trusted)", () => {
    assert.equal(parseMood([]), DEFAULT_MOOD);
    assert.equal(parseMood("editorial"), DEFAULT_MOOD);
    assert.equal(parseMood(42), DEFAULT_MOOD);
  });

  it("preserves other keys is not this function's job — it only reads 'mood'", () => {
    assert.equal(parseMood({ mood: "editorial", futureKey: "x" }), "editorial");
  });

  it("maps the retired 'artesanal' Mood (still stored by older tenants) to the default", () => {
    assert.equal(parseMood({ mood: "artesanal" }), DEFAULT_MOOD);
  });
});
