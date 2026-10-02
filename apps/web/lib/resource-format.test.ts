import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountDelta, formatMinutes, formatTimeInZone, rateDelta } from "./resource-format";

describe("resource-format", () => {
  it("formats times in the tenant's zone, not the process zone", () => {
    assert.equal(formatTimeInZone("2026-10-15T08:00:00.000Z", "Europe/Madrid"), "10:00");
    assert.equal(formatTimeInZone("2026-10-15T08:00:00.000Z", "America/Mexico_City"), "02:00");
  });

  it("formats durations", () => {
    assert.equal(formatMinutes(45), "45 min");
    assert.equal(formatMinutes(180), "3 h");
    assert.equal(formatMinutes(150), "2 h 30 min");
  });

  it("gives rate changes in points", () => {
    assert.equal(rateDelta(0.62, 0.5), "↑ 12 pts");
    assert.equal(rateDelta(0.1, 0.05), "↑ 5 pts");
    assert.equal(rateDelta(0.5, 0.5), "= que antes");
    assert.equal(rateDelta(null, 0.5), undefined);
  });

  it("gives amount changes in percent and never divides by zero", () => {
    assert.equal(amountDelta(150, 100), "↑ 50 %");
    assert.equal(amountDelta(80, 100), "↓ 20 %");
    assert.equal(amountDelta(80, 0), undefined);
  });
});
