import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatUnits, fromDateTimeLocalValue, isHttpsImageUrl, toDateTimeLocalValue, toNullableText } from "./product-format";

describe("product-format", () => {
  it("accepts only https image links", () => {
    assert.equal(isHttpsImageUrl("https://x.test/a.jpg"), true);
    assert.equal(isHttpsImageUrl("http://x.test/a.jpg"), false);
    assert.equal(isHttpsImageUrl("javascript:alert(1)"), false);
    assert.equal(isHttpsImageUrl("no"), false);
  });

  it("turns blank text into null", () => {
    assert.equal(toNullableText("  "), null);
    assert.equal(toNullableText(" a "), "a");
  });

  it("round-trips a datetime-local value", () => {
    const date = new Date(2026, 9, 3, 9, 5);
    const value = toDateTimeLocalValue(date);
    assert.equal(value, "2026-10-03T09:05");
    assert.equal(fromDateTimeLocalValue(value), date.toISOString());
    assert.equal(fromDateTimeLocalValue(""), null);
  });

  it("pluralises units", () => {
    assert.equal(formatUnits(1), "1 ud.");
    assert.equal(formatUnits(3), "3 uds.");
  });
});
