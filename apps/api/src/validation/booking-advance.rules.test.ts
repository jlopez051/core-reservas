import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkWithinAdvanceLimit, daysAheadInTimeZone } from "./booking-advance.rules";

const MADRID = "Europe/Madrid";

describe("daysAheadInTimeZone", () => {
  it("is 0 for the same local day and counts whole local days", () => {
    const now = new Date("2026-09-21T10:00:00Z"); // 12:00 in Madrid (CEST)
    assert.equal(daysAheadInTimeZone(new Date("2026-09-21T21:59:00Z"), now, MADRID), 0); // 23:59 Madrid
    assert.equal(daysAheadInTimeZone(new Date("2026-09-21T22:00:00Z"), now, MADRID), 1); // 00:00 next day Madrid
    assert.equal(daysAheadInTimeZone(new Date("2026-10-05T10:00:00Z"), now, MADRID), 14);
  });

  it("reads both instants on the tenant zone, not the server zone", () => {
    // 23:30 in Los Angeles on Sep 21 is already Sep 22 in UTC.
    const now = new Date("2026-09-22T06:30:00Z");
    const start = new Date("2026-09-22T15:00:00Z"); // Sep 22 08:00 LA
    assert.equal(daysAheadInTimeZone(start, now, "America/Los_Angeles"), 1);
    assert.equal(daysAheadInTimeZone(start, now, "UTC"), 0);
  });

  it("is negative for the past (judged elsewhere, must not throw)", () => {
    assert.equal(daysAheadInTimeZone(new Date("2026-09-19T10:00:00Z"), new Date("2026-09-21T10:00:00Z"), MADRID), -2);
  });

  it("falls back to UTC for an unknown zone instead of throwing", () => {
    const now = new Date("2026-09-21T10:00:00Z");
    assert.equal(daysAheadInTimeZone(new Date("2026-09-24T10:00:00Z"), now, "Not/AZone"), 3);
  });

  it("is not shifted by a DST change inside the range (Madrid falls back on 2026-10-25)", () => {
    const now = new Date("2026-10-20T10:00:00Z");
    assert.equal(daysAheadInTimeZone(new Date("2026-11-03T10:00:00Z"), now, MADRID), 14);
  });
});

describe("checkWithinAdvanceLimit", () => {
  const now = new Date("2026-09-21T10:00:00Z"); // Mon 12:00 Madrid

  it("accepts up to and including today+N local days, through the last minute", () => {
    // N=14 -> 2026-10-05 is the last accepted local date.
    assert.deepEqual(checkWithinAdvanceLimit(new Date("2026-10-05T00:00:00Z"), now, MADRID, 14), { within: true, daysAhead: 14 });
    // 23:59 Madrid on the last day (21:59Z, CEST until Oct 25).
    assert.equal(checkWithinAdvanceLimit(new Date("2026-10-05T21:59:00Z"), now, MADRID, 14).within, true);
  });

  it("rejects from the first minute of today+N+1 local", () => {
    // 00:00 Madrid on 2026-10-06 = 2026-10-05T22:00Z.
    const result = checkWithinAdvanceLimit(new Date("2026-10-05T22:00:00Z"), now, MADRID, 14);
    assert.deepEqual(result, { within: false, reason: "TOO_FAR_AHEAD", daysAhead: 15 });
  });

  it("does not depend on the time of day of `now` (a rolling 336h cut-off would)", () => {
    const earlyMorning = new Date("2026-09-20T22:30:00Z"); // 00:30 Madrid on the 21st
    const lateNight = new Date("2026-09-21T21:30:00Z"); // 23:30 Madrid on the 21st
    const start = new Date("2026-10-05T18:00:00Z");
    assert.equal(checkWithinAdvanceLimit(start, earlyMorning, MADRID, 14).within, true);
    assert.equal(checkWithinAdvanceLimit(start, lateNight, MADRID, 14).within, true);
  });

  it("maxDays = 0 means same local day only", () => {
    assert.equal(checkWithinAdvanceLimit(new Date("2026-09-21T21:00:00Z"), now, MADRID, 0).within, true);
    assert.equal(checkWithinAdvanceLimit(new Date("2026-09-22T08:00:00Z"), now, MADRID, 0).within, false);
  });

  it("lets past starts through (another rule rejects them)", () => {
    assert.equal(checkWithinAdvanceLimit(new Date("2026-09-01T10:00:00Z"), now, MADRID, 14).within, true);
  });

  it("fails closed on an invalid Date", () => {
    assert.equal(checkWithinAdvanceLimit(new Date("nope"), now, MADRID, 14).within, false);
  });
});
