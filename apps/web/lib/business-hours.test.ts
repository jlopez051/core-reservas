/**
 * Unit tests for `lib/business-hours.ts` + `lib/zoned-time.ts` (Hito 9,
 * `docs/hitos/09h_fix_business_hours.md`): the portal's slot grid is computed on
 * the TENANT's clock, not the device's, and the ISO `startTime` sent to the server
 * round-trips to the slot the customer picked.
 *
 *   TZ=UTC           npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours.test.ts
 *   TZ=Europe/Madrid npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours.test.ts
 *
 * Results must be identical for both `TZ` values (the device zone must not matter).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateTimeSlots, slotToIsoStartTime } from "./business-hours";
import { getZonedParts, zonedWallTimeToInstant } from "./zoned-time";

const MADRID = "Europe/Madrid";
const utc = (y: number, mo: number, d: number, h: number, mi = 0): Date => new Date(Date.UTC(y, mo - 1, d, h, mi));
const NINE_TO_ONE = { open: "09:00", close: "13:00" };
const WEEK = { mon: NINE_TO_ONE, tue: NINE_TO_ONE, wed: NINE_TO_ONE, thu: NINE_TO_ONE, fri: NINE_TO_ONE, sat: null };

test("slots are computed on the tenant clock: same instant, different zone, different day/hours", () => {
  // Wed 2026-09-16 05:00Z = 07:00 Madrid (before opening -> whole window) ...
  assert.deepEqual(generateTimeSlots(WEEK, 60, MADRID, utc(2026, 9, 16, 5, 0)), ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00"]);
  // ... but Pacific/Kiritimati is UTC+14: the same instant is 19:00 Wed there -> after closing.
  assert.deepEqual(generateTimeSlots(WEEK, 60, "Pacific/Kiritimati", utc(2026, 9, 16, 5, 0)), []);
  // 23:00Z Fri = Sat 01:00 Madrid: Saturday is closed even though the UTC (and possibly device) day is Friday.
  assert.deepEqual(generateTimeSlots(WEEK, 30, MADRID, utc(2026, 9, 18, 23, 0)), []);
});

test("'now' is read on the tenant clock (past slots dropped with the 5-minute tolerance)", () => {
  // 09:47 Madrid (07:47Z) -> earliest start 09:42 -> first slot 10:00.
  const slots = generateTimeSlots(WEEK, 60, MADRID, utc(2026, 9, 16, 7, 47));
  assert.equal(slots[0], "10:00");
  assert.equal(slots[slots.length - 1], "12:00");
});

test("closing time is inclusive for the END (mirrors the server): last slot ends exactly at close", () => {
  assert.equal(generateTimeSlots(WEEK, 60, MADRID, utc(2026, 9, 16, 5)).at(-1), "12:00");
  assert.equal(generateTimeSlots(WEEK, 30, MADRID, utc(2026, 9, 16, 5)).at(-1), "12:30");
});

test("absent/null day, overnight window, invalid zone, no hours -> no slots", () => {
  assert.deepEqual(generateTimeSlots({}, 30, MADRID, utc(2026, 9, 16, 5)), []);
  assert.deepEqual(generateTimeSlots({ wed: null }, 30, MADRID, utc(2026, 9, 16, 5)), []);
  assert.deepEqual(generateTimeSlots({ wed: { open: "22:00", close: "02:00" } }, 30, MADRID, utc(2026, 9, 16, 5)), []);
  assert.deepEqual(generateTimeSlots(WEEK, 30, "Mars/Olympus", utc(2026, 9, 16, 5)), []);
});

test("slotToIsoStartTime: the ISO instant reads back as the picked wall time in the tenant zone", () => {
  const now = utc(2026, 9, 16, 5, 0);
  assert.equal(slotToIsoStartTime("09:00", MADRID, now), "2026-09-16T07:00:00.000Z"); // CEST, UTC+2
  assert.equal(slotToIsoStartTime("12:30", "America/New_York", now), "2026-09-16T16:30:00.000Z"); // EDT, UTC-4
  assert.equal(slotToIsoStartTime("09:00", "Asia/Kolkata", now), "2026-09-16T03:30:00.000Z"); // UTC+5:30
  const parts = getZonedParts(new Date(slotToIsoStartTime("10:30", MADRID, now)), MADRID);
  assert.equal(parts.minuteOfDay, 10 * 60 + 30);
});

test("slotToIsoStartTime uses the tenant's TODAY, not the UTC/device day", () => {
  // 23:30Z Wed 16 = Thu 17 01:30 in Madrid -> 'today' for the tenant is Thu 17.
  assert.equal(slotToIsoStartTime("09:00", MADRID, utc(2026, 9, 16, 23, 30)), "2026-09-17T07:00:00.000Z");
});

test("wall time -> instant across DST changes (Madrid)", () => {
  assert.equal(zonedWallTimeToInstant(2026, 3, 28, 9 * 60, MADRID).toISOString(), "2026-03-28T08:00:00.000Z"); // CET
  assert.equal(zonedWallTimeToInstant(2026, 3, 29, 9 * 60, MADRID).toISOString(), "2026-03-29T07:00:00.000Z"); // CEST
  assert.equal(zonedWallTimeToInstant(2026, 10, 24, 9 * 60, MADRID).toISOString(), "2026-10-24T07:00:00.000Z"); // CEST
  assert.equal(zonedWallTimeToInstant(2026, 10, 25, 9 * 60, MADRID).toISOString(), "2026-10-25T08:00:00.000Z"); // CET
  // Repeated hour (02:30 shows twice on 2026-10-25): either instant is valid, it must read back as 02:30.
  assert.equal(getZonedParts(zonedWallTimeToInstant(2026, 10, 25, 2 * 60 + 30, MADRID), MADRID).minuteOfDay, 2 * 60 + 30);
  // Skipped hour (02:30 does not exist on 2026-03-29): lands one hour later on the wall clock, never throws.
  const skipped = zonedWallTimeToInstant(2026, 3, 29, 2 * 60 + 30, MADRID);
  assert.equal(getZonedParts(skipped, MADRID).minuteOfDay, 3 * 60 + 30);
});
