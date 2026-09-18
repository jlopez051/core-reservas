/**
 * Unit tests for `business-hours.rules.ts` (Hito 9, `docs/hitos/09h_fix_business_hours.md`).
 * Node's built-in `node:test` through the `tsx` already in the monorepo:
 *
 *   TZ=UTC           npx tsx --test apps/api/src/validation/business-hours.rules.test.ts
 *   TZ=Europe/Madrid npx tsx --test apps/api/src/validation/business-hours.rules.test.ts
 *
 * Every instant is built with `Date.UTC`, and the rule must give the SAME
 * answer whatever the process `TZ` is (it must only ever use `Tenant.timezone`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWithinBusinessHours, type BusinessHoursCheck } from "./business-hours.rules";

const MADRID = "Europe/Madrid";
const utc = (y: number, mo: number, d: number, h: number, mi = 0): Date => new Date(Date.UTC(y, mo - 1, d, h, mi));

const NINE_TO_SIX = { open: "09:00", close: "18:00" };
const WEEK_9_18 = {
  mon: NINE_TO_SIX,
  tue: NINE_TO_SIX,
  wed: NINE_TO_SIX,
  thu: NINE_TO_SIX,
  fri: NINE_TO_SIX,
  sat: NINE_TO_SIX,
  sun: NINE_TO_SIX,
};

function reasonOf(result: BusinessHoursCheck): string {
  return result.within ? "WITHIN" : result.reason;
}

// 2026-09-16 is a Wednesday; Madrid is UTC+2 (CEST), so 09:00 local = 07:00Z.
test("inside the window -> within", () => {
  assert.deepEqual(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30)), {
    within: true,
  });
});

test("exact boundaries: start == open and end == close are inside", () => {
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 7, 0), utc(2026, 9, 16, 7, 30))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 15, 30), utc(2026, 9, 16, 16, 0))), "WITHIN");
  // The whole day: 09:00 -> 18:00.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 7, 0), utc(2026, 9, 16, 16, 0))), "WITHIN");
});

test("one minute outside each boundary is rejected", () => {
  // 08:59 local start.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 6, 59), utc(2026, 9, 16, 7, 29))), "BEFORE_OPENING");
  // 18:01 local end.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 15, 31), utc(2026, 9, 16, 16, 1))), "AFTER_CLOSING");
});

test("clearly before opening / after closing / start after close", () => {
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 3, 0), utc(2026, 9, 16, 3, 30))), "BEFORE_OPENING");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 19, 0), utc(2026, 9, 16, 19, 30))), "AFTER_CLOSING");
});

test("result carries weekday and window for a useful message", () => {
  const result = checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 3, 0), utc(2026, 9, 16, 3, 30));
  assert.deepEqual(result, { within: false, reason: "BEFORE_OPENING", weekday: "wed", window: NINE_TO_SIX });
});

test("closed day: explicit null and absent key are both CLOSED_DAY", () => {
  const withNull = { ...WEEK_9_18, wed: null };
  const { wed: _omitted, ...withoutWed } = WEEK_9_18;
  void _omitted;
  assert.equal(reasonOf(checkWithinBusinessHours(withNull, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "CLOSED_DAY");
  assert.equal(reasonOf(checkWithinBusinessHours(withoutWed, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "CLOSED_DAY");
});

test("day is the LOCAL weekday of start, not the UTC one", () => {
  // Wed 2026-09-16 23:30Z = Thu 01:30 local. Only Wednesday open (00:00-23:59 would fit) -> Thursday is closed.
  const onlyWed = { wed: { open: "00:00", close: "23:59" } };
  assert.equal(reasonOf(checkWithinBusinessHours(onlyWed, MADRID, utc(2026, 9, 16, 23, 30), utc(2026, 9, 17, 0, 0))), "CLOSED_DAY");
  // And Tue 22:30Z = Wed 00:30 local -> Wednesday's window applies.
  assert.equal(reasonOf(checkWithinBusinessHours(onlyWed, MADRID, utc(2026, 9, 15, 22, 30), utc(2026, 9, 15, 23, 0))), "WITHIN");
});

test("crossing local midnight is rejected even with an all-day window", () => {
  const allDay = { wed: { open: "00:00", close: "23:59" }, thu: { open: "00:00", close: "23:59" } };
  // 23:30 -> 00:30 local (Wed 21:30Z -> 22:30Z).
  assert.equal(reasonOf(checkWithinBusinessHours(allDay, MADRID, utc(2026, 9, 16, 21, 30), utc(2026, 9, 16, 22, 30))), "CROSSES_MIDNIGHT");
  // Ending exactly at 00:00 next day is also a different date.
  assert.equal(reasonOf(checkWithinBusinessHours(allDay, MADRID, utc(2026, 9, 16, 21, 30), utc(2026, 9, 16, 22, 0))), "CROSSES_MIDNIGHT");
});

test("overnight window (close <= open) is ignored -> CLOSED_DAY, same as the portal", () => {
  const overnight = { wed: { open: "22:00", close: "02:00" }, thu: NINE_TO_SIX };
  assert.equal(reasonOf(checkWithinBusinessHours(overnight, MADRID, utc(2026, 9, 16, 20, 30), utc(2026, 9, 16, 21, 0))), "CLOSED_DAY");
  const equal = { wed: { open: "09:00", close: "09:00" }, thu: NINE_TO_SIX };
  assert.equal(reasonOf(checkWithinBusinessHours(equal, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "CLOSED_DAY");
});

test("no businessHours at all -> NO_BUSINESS_HOURS (always rejected)", () => {
  for (const hours of [undefined, null, {}, [], "x", 42, { wed: null }, { mon: null, wed: null }, { wed: { open: "9:00", close: "18:00" } }]) {
    assert.equal(
      reasonOf(checkWithinBusinessHours(hours, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))),
      "NO_BUSINESS_HOURS",
      JSON.stringify(hours),
    );
  }
});

test("malformed day entries are treated as closed, not thrown", () => {
  for (const bad of [{ open: 9, close: 18 }, { open: "09:00" }, "09:00-18:00", [], { open: "24:00", close: "25:00" }]) {
    const hours = { mon: NINE_TO_SIX, wed: bad };
    assert.equal(reasonOf(checkWithinBusinessHours(hours, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "CLOSED_DAY", JSON.stringify(bad));
  }
});

test("timezone different from the system one decides the answer", () => {
  // 13:00Z Wed: Madrid 15:00 (inside 09-18); New York (EDT, UTC-4) 09:00 (inside, start==open);
  // Tokyo (UTC+9) 22:00 (outside); Los Angeles (UTC-7) 06:00 (before opening).
  const start = utc(2026, 9, 16, 13, 0);
  const end = utc(2026, 9, 16, 13, 30);
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, start, end)), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "America/New_York", start, end)), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "Asia/Tokyo", start, end)), "AFTER_CLOSING");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "America/Los_Angeles", start, end)), "BEFORE_OPENING");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "UTC", start, end)), "WITHIN");
});

test("half-hour-offset zone (Asia/Kolkata, UTC+5:30)", () => {
  // 03:30Z = 09:00 local (start==open) ; 03:29Z = 08:59 local.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "Asia/Kolkata", utc(2026, 9, 16, 3, 30), utc(2026, 9, 16, 4, 0))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, "Asia/Kolkata", utc(2026, 9, 16, 3, 29), utc(2026, 9, 16, 3, 59))), "BEFORE_OPENING");
});

test("DST spring forward (Madrid, Sun 2026-03-29, 02:00 CET -> 03:00 CEST at 01:00Z)", () => {
  // Day before (CET, UTC+1): 09:00 local = 08:00Z, 08:59 = 07:59Z.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 28, 8, 0), utc(2026, 3, 28, 8, 30))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 28, 7, 59), utc(2026, 3, 28, 8, 29))), "BEFORE_OPENING");
  // Day of the change (CEST, UTC+2): 09:00 local = 07:00Z, 08:59 = 06:59Z. A fixed +1 offset would get both wrong.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 7, 0), utc(2026, 3, 29, 7, 30))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 6, 59), utc(2026, 3, 29, 7, 29))), "BEFORE_OPENING");
  // 18:00 local = 16:00Z (end == close inside), 18:01 = 16:01Z outside.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 15, 30), utc(2026, 3, 29, 16, 0))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 15, 31), utc(2026, 3, 29, 16, 1))), "AFTER_CLOSING");
});

test("DST spring forward: a booking spanning the skipped hour is judged by the wall clock", () => {
  const night = { sun: { open: "00:30", close: "05:00" } };
  // 00:30Z = 01:30 CET; 01:30Z = 03:30 CEST (real duration 1h, wall span 2h). Inside 00:30-05:00.
  assert.equal(reasonOf(checkWithinBusinessHours(night, MADRID, utc(2026, 3, 29, 0, 30), utc(2026, 3, 29, 1, 30))), "WITHIN");
  // 02:30Z = 04:30 CEST -> 03:30Z = 05:30 CEST: ends after 05:00.
  assert.equal(reasonOf(checkWithinBusinessHours(night, MADRID, utc(2026, 3, 29, 2, 30), utc(2026, 3, 29, 3, 30))), "AFTER_CLOSING");
});

test("DST fall back (Madrid, Sun 2026-10-25, 03:00 CEST -> 02:00 CET at 01:00Z)", () => {
  // Day before (CEST, UTC+2): 09:00 local = 07:00Z.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 24, 7, 0), utc(2026, 10, 24, 7, 30))), "WITHIN");
  // Day of the change, after it (CET, UTC+1): 09:00 local = 08:00Z, 08:59 = 07:59Z. A fixed +2 offset would get both wrong.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 8, 0), utc(2026, 10, 25, 8, 30))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 7, 59), utc(2026, 10, 25, 8, 29))), "BEFORE_OPENING");
  // 18:00 local = 17:00Z (end == close inside), 18:01 = 17:01Z outside.
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 16, 30), utc(2026, 10, 25, 17, 0))), "WITHIN");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 16, 31), utc(2026, 10, 25, 17, 1))), "AFTER_CLOSING");
});

test("DST fall back: the repeated hour (02:00-03:00 shows twice) is judged by the wall clock", () => {
  const night = { sun: { open: "02:00", close: "03:00" } };
  // 00:30Z = 02:30 CEST (first pass) -> 01:30Z = 02:30 CET (second pass): both read 02:30, inside 02:00-03:00.
  assert.equal(reasonOf(checkWithinBusinessHours(night, MADRID, utc(2026, 10, 25, 0, 30), utc(2026, 10, 25, 1, 30))), "WITHIN");
  // 01:30Z = 02:30 CET -> 02:15Z = 03:15 CET: ends after close.
  assert.equal(reasonOf(checkWithinBusinessHours(night, MADRID, utc(2026, 10, 25, 1, 30), utc(2026, 10, 25, 2, 15))), "AFTER_CLOSING");
});

test("invalid interval: end <= start or NaN", () => {
  const t = utc(2026, 9, 16, 8, 0);
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, t, t)), "INVALID_INTERVAL");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, t, utc(2026, 9, 16, 7, 0))), "INVALID_INTERVAL");
  assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, MADRID, new Date(Number.NaN), t)), "INVALID_INTERVAL");
});

test("invalid timezone fails closed instead of throwing", () => {
  for (const tz of ["Mars/Olympus", "", "not a zone"]) {
    assert.equal(reasonOf(checkWithinBusinessHours(WEEK_9_18, tz, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "INVALID_TIMEZONE", tz);
  }
});
