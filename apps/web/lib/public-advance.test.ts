/**
 * Tests for the client-side mirror of the server's advance-booking limit (Hito 13 M6,
 * `docs/hitos/13c_m6_future_dates.md`). Boundary cases matter most here: the whole point of this module is
 * to disable, in the date picker, EXACTLY the range the server would reject - "ni un día más ni uno menos".
 *
 *   TZ=UTC           npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/public-advance.test.ts
 *   TZ=Europe/Madrid npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/public-advance.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MAX_ADVANCE_DAYS,
  dayLooksDifferentOnDevice,
  getSelectableDateRange,
  parseMaxAdvanceDays,
  parseSelectedDateToDaysAhead,
} from "./public-advance";

const MADRID = "Europe/Madrid";
const utc = (y: number, mo: number, d: number, h: number, mi = 0): Date => new Date(Date.UTC(y, mo - 1, d, h, mi));

test("DEFAULT_MAX_ADVANCE_DAYS mirrors apps/api's DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS (14)", () => {
  assert.equal(DEFAULT_MAX_ADVANCE_DAYS, 14);
});

test("parseMaxAdvanceDays: default on unset/blank, accepts 0..365, falls back (never throws) outside that range", () => {
  assert.equal(parseMaxAdvanceDays(undefined), 14);
  assert.equal(parseMaxAdvanceDays(""), 14);
  assert.equal(parseMaxAdvanceDays("   "), 14);
  assert.equal(parseMaxAdvanceDays("0"), 0);
  assert.equal(parseMaxAdvanceDays("365"), 365);
  assert.equal(parseMaxAdvanceDays("21"), 21);
  // Never throws for garbage - a bad client env value must not crash the funnel (unlike the server, which
  // fails the deploy for the same kind of value via `security-config.ts#parseIntegerInRange`).
  assert.equal(parseMaxAdvanceDays("-1"), 14);
  assert.equal(parseMaxAdvanceDays("366"), 14);
  assert.equal(parseMaxAdvanceDays("not-a-number"), 14);
  assert.equal(parseMaxAdvanceDays("14.5"), 14);
});

test("getSelectableDateRange: min is today, max is EXACTLY today + maxDays (the last day the server accepts, verified against booking-advance.rules.ts's own documented boundary)", () => {
  // Wed 2026-09-16 07:00 Madrid (CEST, UTC+2).
  const now = utc(2026, 9, 16, 5, 0);
  const range = getSelectableDateRange(MADRID, now, 14);
  assert.ok(range);
  assert.equal(range.min, "2026-09-16");
  // today + 14 days = 2026-09-30 (server accepts THROUGH this day's last minute, per
  // apps/api/src/validation/booking-advance.rules.ts's own doc comment: "any start on today+14 (local) is
  // accepted through its last minute and today+15 (local) is rejected").
  assert.equal(range.max, "2026-09-30");
});

test("boundary case, real numbers: maxDays=14 from 2026-09-16 -> max=2026-09-30 (day 14), NOT 2026-09-29 (day 13)", () => {
  // This is the exact case the task's literal wording ('max = hoy + (tope - 1)') would get wrong: it would
  // disable 2026-09-30, a day booking-advance.rules.ts's own doc comment says the server ACCEPTS. Disabling
  // an accepted day violates "ni un día más ni uno menos" just as much as offering a rejected one.
  const now = utc(2026, 9, 16, 5, 0);
  const range = getSelectableDateRange(MADRID, now, 14);
  assert.ok(range);
  assert.notEqual(range.max, "2026-09-29");
  assert.equal(range.max, "2026-09-30");
});

test("month/year boundary: maxDays=5 from 2026-12-29 -> max=2027-01-03", () => {
  const now = utc(2026, 12, 29, 10, 0); // CET, UTC+1
  const range = getSelectableDateRange(MADRID, now, 5);
  assert.ok(range);
  assert.equal(range.min, "2026-12-29");
  assert.equal(range.max, "2027-01-03");
});

test("maxDays=0: min === max === today (same local day only)", () => {
  const now = utc(2026, 9, 16, 5, 0);
  const range = getSelectableDateRange(MADRID, now, 0);
  assert.ok(range);
  assert.equal(range.min, "2026-09-16");
  assert.equal(range.max, "2026-09-16");
});

test("the day is the TENANT's, not the device/UTC day (mirrors business-hours.ts's own H8 fix)", () => {
  // 23:30Z Fri 18 Sep 2026 = Sat 19 Sep 01:30 in Madrid.
  const now = utc(2026, 9, 18, 23, 30);
  const range = getSelectableDateRange(MADRID, now, 14);
  assert.ok(range);
  assert.equal(range.min, "2026-09-19");
});

test("an invalid timeZone returns null (the grid offers nothing for one anyway)", () => {
  assert.equal(getSelectableDateRange("Mars/Olympus", utc(2026, 9, 16, 5, 0), 14), null);
});

test("parseSelectedDateToDaysAhead round-trips getSelectableDateRange's min/max/todayDayNumber", () => {
  const now = utc(2026, 9, 16, 5, 0);
  const range = getSelectableDateRange(MADRID, now, 14);
  assert.ok(range);
  assert.equal(parseSelectedDateToDaysAhead(range.min, range.todayDayNumber), 0);
  assert.equal(parseSelectedDateToDaysAhead(range.max, range.todayDayNumber), 14);
  assert.equal(parseSelectedDateToDaysAhead("2026-09-17", range.todayDayNumber), 1);
  assert.equal(parseSelectedDateToDaysAhead("2026-09-15", range.todayDayNumber), -1);
});

test("parseSelectedDateToDaysAhead: malformed input never throws, returns null", () => {
  assert.equal(parseSelectedDateToDaysAhead("", 0), null);
  assert.equal(parseSelectedDateToDaysAhead("not-a-date", 0), null);
  assert.equal(parseSelectedDateToDaysAhead("2026-9-1", 0), null); // must be zero-padded, matches <input type="date">'s own format
});

test("dayLooksDifferentOnDevice: H5 - only 'hoy' (daysAhead=0) can mislead; an explicit future/past date never does", () => {
  // `now.getFullYear()/getMonth()/getDate()` (no explicit zone) reads the PROCESS's own TZ - by design,
  // this is what stands in for "the device's zone" (see the function's own doc comment). To stay correct
  // under BOTH `TZ=UTC` and `TZ=Europe/Madrid` (this suite's required run matrix), this instant is chosen
  // squarely mid-day in both zones (10:00 UTC = 12:00 Madrid, both still 16 Sep) so the device's calendar
  // day reads 2026-09-16 either way.
  const midDay = utc(2026, 9, 16, 10, 0);
  // Today (daysAhead=0) on the tenant's clock IS 2026-09-16 too at this instant: no mismatch.
  assert.equal(dayLooksDifferentOnDevice(MADRID, 0, midDay), false);
  // Verified live in the browser (Chromium, Hito 13 M6 phase-1 script): selecting a day 6 days ahead must
  // NOT show this note - the copy already names an explicit date there, never "hoy". Regression-guards the
  // real bug found during verification (an earlier version of this function ignored `daysAhead`).
  assert.equal(dayLooksDifferentOnDevice(MADRID, 1, midDay), false);
  assert.equal(dayLooksDifferentOnDevice(MADRID, 6, midDay), false);
  assert.equal(dayLooksDifferentOnDevice(MADRID, -1, midDay), false);
});

test("dayLooksDifferentOnDevice: H5 core case - 'hoy' (daysAhead=0) near midnight, device zone ahead of the tenant's", () => {
  // The function reads the DEVICE's calendar day via plain (system-TZ) Date getters, which in this test
  // process IS whatever `TZ` the suite runs under (UTC or Europe/Madrid) - so a genuine cross-zone
  // "device ahead of tenant" scenario cannot be constructed deterministically for BOTH required TZ values
  // in a single assertion. Both are exercised explicitly instead, matching whichever zone happens to be
  // "ahead": at 23:30 UTC, Madrid (UTC+1/+2) is already on the NEXT calendar day. Under `TZ=UTC`, the
  // device reads the earlier day, so "hoy" (tenant) legitimately differs from the device's own "today".
  if (new Date().getTimezoneOffset() === 0) {
    const nearMidnightUtc = utc(2026, 9, 16, 23, 30); // 2026-09-17 00:30/01:30 in Madrid depending on DST
    assert.equal(dayLooksDifferentOnDevice(MADRID, 0, nearMidnightUtc), true);
  }
});

test("dayLooksDifferentOnDevice: invalid timeZone -> false (nothing to warn about)", () => {
  assert.equal(dayLooksDifferentOnDevice("Mars/Olympus", 0, utc(2026, 9, 16, 10, 0)), false);
});
