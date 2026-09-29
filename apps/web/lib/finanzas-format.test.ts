import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatCurrencyAmount, formatDaysInactive, formatRatePercent, formatSignedPercent } from "./finanzas-format";

describe("formatCurrencyAmount", () => {
  it("formats EUR with the euro symbol, not a bare number", () => {
    const result = formatCurrencyAmount(1234.5, "EUR");
    assert.match(result, /€/);
    assert.doesNotMatch(result, /^1234\.5$/);
  });

  it("formats USD with the dollar symbol", () => {
    const result = formatCurrencyAmount(1234.5, "USD");
    assert.match(result, /\$/);
  });

  it("EUR and USD render visibly differently for the same amount (the whole point of currencyCode)", () => {
    const eur = formatCurrencyAmount(100, "EUR");
    const usd = formatCurrencyAmount(100, "USD");
    assert.notEqual(eur, usd);
  });

  it("falls back to '<amount> <code>' for a well-formed but unrecognized code instead of throwing", () => {
    const result = formatCurrencyAmount(10, "ZZZ");
    assert.doesNotThrow(() => formatCurrencyAmount(10, "ZZZ"));
    assert.match(result, /ZZZ/);
  });

  it("formats zero without throwing (new tenant with no revenue yet)", () => {
    assert.doesNotThrow(() => formatCurrencyAmount(0, "EUR"));
  });
});

describe("formatSignedPercent", () => {
  it("prefixes a positive value with '+'", () => {
    assert.equal(formatSignedPercent(12.34), "+12.3%");
  });

  it("keeps the negative sign as-is for a negative value", () => {
    assert.equal(formatSignedPercent(-40), "-40.0%");
  });

  it("does not add a '+' for exactly zero", () => {
    assert.equal(formatSignedPercent(0), "0.0%");
  });
});

describe("formatRatePercent", () => {
  it("converts a 0..1 fraction to a percent string with no sign", () => {
    assert.equal(formatRatePercent(0.5), "50.0%");
  });

  it("handles zero (no recurring customers yet)", () => {
    assert.equal(formatRatePercent(0), "0.0%");
  });
});

describe("formatDaysInactive", () => {
  it("uses singular for exactly 1 day", () => {
    assert.equal(formatDaysInactive(1), "hace 1 día");
  });

  it("uses plural for 0 and for >1 days", () => {
    assert.equal(formatDaysInactive(0), "hace 0 días");
    assert.equal(formatDaysInactive(200), "hace 200 días");
  });
});
