import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkWithinResourceHours,
  effectiveWeeklyHours,
  findOverlappingTimeOff,
  isValidWorkingHours,
  resourceOffersService,
  timeOffMinutesWithin,
  validateTimeOff,
} from "./resource-availability.rules";

const TZ = "Europe/Madrid";
const BUSINESS = {
  mon: { open: "09:00", close: "20:00" },
  tue: { open: "09:00", close: "20:00" },
  wed: null,
  sat: { open: "10:00", close: "14:00" },
};

describe("resourceOffersService", () => {
  it("offers every service when nothing is configured", () => {
    assert.equal(resourceOffersService([], "s1"), true);
  });
  it("offers only the configured services otherwise", () => {
    assert.equal(resourceOffersService(["s1", "s2"], "s2"), true);
    assert.equal(resourceOffersService(["s1"], "s3"), false);
  });
});

describe("effectiveWeeklyHours", () => {
  it("returns the business hours when the resource has none", () => {
    const hours = effectiveWeeklyHours(BUSINESS, null);
    assert.deepEqual(hours.mon, { open: "09:00", close: "20:00" });
    assert.equal(hours.wed, null);
    assert.equal(hours.sun, null);
  });
  it("intersects both windows day by day", () => {
    const hours = effectiveWeeklyHours(BUSINESS, {
      mon: { open: "08:00", close: "14:00" },
      tue: { open: "15:00", close: "21:00" },
      wed: { open: "09:00", close: "13:00" },
      sat: { open: "15:00", close: "18:00" },
    });
    assert.deepEqual(hours.mon, { open: "09:00", close: "14:00" });
    assert.deepEqual(hours.tue, { open: "15:00", close: "20:00" });
    assert.equal(hours.wed, null, "business closed wins");
    assert.equal(hours.sat, null, "no overlap is closed");
    assert.equal(hours.thu, null);
  });
  it("treats a day missing from the resource hours as closed", () => {
    const hours = effectiveWeeklyHours(BUSINESS, { mon: { open: "10:00", close: "12:00" } });
    assert.deepEqual(hours.mon, { open: "10:00", close: "12:00" });
    assert.equal(hours.tue, null);
  });
});

describe("checkWithinResourceHours", () => {
  // 2026-10-05 is a Monday; Madrid is UTC+2 in October.
  it("accepts anything when the resource has no own hours", () => {
    const check = checkWithinResourceHours(null, TZ, new Date("2026-10-05T04:00:00Z"), new Date("2026-10-05T05:00:00Z"));
    assert.deepEqual(check, { within: true });
  });
  it("rejects a booking after the resource's closing time", () => {
    const own = { mon: { open: "09:00", close: "14:00" } };
    const inside = checkWithinResourceHours(own, TZ, new Date("2026-10-05T10:00:00Z"), new Date("2026-10-05T12:00:00Z"));
    assert.equal(inside.within, true);
    const after = checkWithinResourceHours(own, TZ, new Date("2026-10-05T11:30:00Z"), new Date("2026-10-05T12:30:00Z"));
    assert.equal(after.within, false);
    if (!after.within) assert.equal(after.reason, "AFTER_CLOSING");
  });
  it("rejects a day the resource does not work", () => {
    const own = { mon: { open: "09:00", close: "14:00" } };
    const tuesday = checkWithinResourceHours(own, TZ, new Date("2026-10-06T08:00:00Z"), new Date("2026-10-06T09:00:00Z"));
    assert.equal(tuesday.within, false);
    if (!tuesday.within) assert.equal(tuesday.reason, "CLOSED_DAY");
  });
});

describe("findOverlappingTimeOff", () => {
  const off = [{ id: "t1", startTime: new Date("2026-10-05T10:00:00Z"), endTime: new Date("2026-10-05T12:00:00Z") }];
  it("finds a period that overlaps", () => {
    assert.equal(findOverlappingTimeOff(off, new Date("2026-10-05T11:00:00Z"), new Date("2026-10-05T13:00:00Z"))?.id, "t1");
  });
  it("ignores touching periods", () => {
    assert.equal(findOverlappingTimeOff(off, new Date("2026-10-05T12:00:00Z"), new Date("2026-10-05T13:00:00Z")), null);
    assert.equal(findOverlappingTimeOff(off, new Date("2026-10-05T09:00:00Z"), new Date("2026-10-05T10:00:00Z")), null);
  });
});

describe("validateTimeOff", () => {
  it("accepts a normal period", () => {
    assert.equal(validateTimeOff(new Date("2026-10-05T00:00:00Z"), new Date("2026-10-12T00:00:00Z"), "Vacaciones"), null);
  });
  it("rejects an empty or reversed period", () => {
    const at = new Date("2026-10-05T00:00:00Z");
    assert.equal(validateTimeOff(at, at, null), "INVALID_INTERVAL");
  });
  it("rejects more than a year and a long reason", () => {
    assert.equal(validateTimeOff(new Date("2026-01-01T00:00:00Z"), new Date("2027-06-01T00:00:00Z"), null), "TOO_LONG");
    assert.equal(
      validateTimeOff(new Date("2026-10-05T00:00:00Z"), new Date("2026-10-06T00:00:00Z"), "x".repeat(121)),
      "REASON_TOO_LONG",
    );
  });
});

describe("timeOffMinutesWithin", () => {
  it("clips to the window and counts overlapping periods once", () => {
    const base = Date.parse("2026-10-05T07:00:00Z");
    const hour = 60 * 60 * 1000;
    const offs = [
      { startTime: new Date(base - hour), endTime: new Date(base + hour) },
      { startTime: new Date(base + 30 * 60 * 1000), endTime: new Date(base + 2 * hour) },
      { startTime: new Date(base + 5 * hour), endTime: new Date(base + 20 * hour) },
    ];
    // Window 07:00-13:00 UTC: covered 07:00-09:00 (120) and 12:00-13:00 (60).
    assert.equal(timeOffMinutesWithin(offs, base, base + 6 * hour), 180);
  });
});

describe("isValidWorkingHours", () => {
  it("accepts weekday windows and closed days", () => {
    assert.equal(isValidWorkingHours({ mon: { open: "09:00", close: "14:00" }, tue: null }), true);
  });
  it("rejects backwards windows, unknown days and an all-closed week", () => {
    assert.equal(isValidWorkingHours({ mon: { open: "14:00", close: "09:00" } }), false);
    assert.equal(isValidWorkingHours({ monday: { open: "09:00", close: "14:00" } }), false);
    assert.equal(isValidWorkingHours({ mon: null }), false);
    assert.equal(isValidWorkingHours({}), false);
  });
});
