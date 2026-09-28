/**
 * Tests of the three causes of an empty grid (Hito 12 M5, `10b` H2/S5): `getTodayStatus` and `diagnoseSlots`.
 * Independent of the device zone (the tenant clock decides):
 *
 *   TZ=UTC           npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours-diagnosis.test.ts
 *   TZ=Europe/Madrid npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours-diagnosis.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnoseSlots, generateTimeSlots, getTodayStatus } from "./business-hours";

const MADRID = "Europe/Madrid";
/** Wed 2026-09-16 in Madrid is UTC+2 (CEST): `madrid(h, m)` builds the instant whose Madrid wall clock reads h:m. */
const madrid = (h: number, m = 0): Date => new Date(Date.UTC(2026, 8, 16, h - 2, m));
const NINE_TO_SIX = { open: "09:00", close: "18:00" };
const WEEK = { mon: NINE_TO_SIX, tue: NINE_TO_SIX, wed: NINE_TO_SIX, thu: NINE_TO_SIX, fri: NINE_TO_SIX, sat: null };

test("closed: day absent, null, unusable window, no hours, unknown zone", () => {
  assert.equal(getTodayStatus({}, MADRID, madrid(10)), "closed");
  assert.equal(getTodayStatus({ wed: null }, MADRID, madrid(10)), "closed");
  assert.equal(getTodayStatus({ wed: { open: "18:00", close: "09:00" } }, MADRID, madrid(10)), "closed");
  assert.equal(getTodayStatus({ wed: { open: "09:00", close: "09:00" } }, MADRID, madrid(10)), "closed");
  assert.equal(getTodayStatus(WEEK, "Mars/Olympus", madrid(10)), "closed");
  // Saturday is closed in WEEK, whatever the device zone says.
  assert.equal(getTodayStatus(WEEK, MADRID, new Date(Date.UTC(2026, 8, 19, 8, 0))), "closed");
  assert.deepEqual(diagnoseSlots(WEEK, 30, MADRID, new Date(Date.UTC(2026, 8, 19, 8, 0))), { kind: "closed" });
});

test("the day is the TENANT's: 23:30Z Fri is already Saturday (closed) in Madrid", () => {
  assert.equal(getTodayStatus(WEEK, MADRID, new Date(Date.UTC(2026, 8, 18, 23, 30))), "closed");
  assert.equal(getTodayStatus(WEEK, "America/Los_Angeles", new Date(Date.UTC(2026, 8, 18, 23, 30))), "open");
});

test("pastLast: it opens today but nothing of ANY duration can still start", () => {
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(20, 30)), "pastLast");
  assert.deepEqual(diagnoseSlots(WEEK, 30, MADRID, madrid(20, 30)), { kind: "pastLast" });
  // Even a very short service: after the last 30-min-aligned start the day is over.
  assert.deepEqual(diagnoseSlots(WEEK, 5, MADRID, madrid(18, 1)), { kind: "pastLast" });
  // Exactly at closing.
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(18, 0)), "pastLast");
});

test("pastLast boundary: 17:24 still allows a 17:30 start; 17:36 does not (5-minute tolerance, 30-minute cadence)", () => {
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(17, 24)), "open");
  assert.deepEqual(diagnoseSlots(WEEK, 30, MADRID, madrid(17, 24)), { kind: "ok", slots: ["17:30"] });
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(17, 36)), "pastLast");
});

test("noFit: time remains (or the day is long enough for others) but THIS service does not fit", () => {
  // 17:30 with a 60-min service and close 18:00: a 30-min one would still fit, so it is "does not fit", not "day over".
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(17, 30)), "open");
  assert.deepEqual(diagnoseSlots(WEEK, 60, MADRID, madrid(17, 30)), { kind: "noFit" });
  assert.deepEqual(diagnoseSlots(WEEK, 30, MADRID, madrid(17, 30)), { kind: "ok", slots: ["17:30"] });
  // Longer than the whole opening window.
  assert.deepEqual(diagnoseSlots(WEEK, 600, MADRID, madrid(7, 0)), { kind: "noFit" });
  assert.deepEqual(diagnoseSlots(WEEK, 1500, MADRID, madrid(7, 0)), { kind: "noFit" });
});

test("a window too short for any 30-minute-aligned start is 'noFit', not 'the last hour passed'", () => {
  const late = { wed: { open: "23:45", close: "23:59" } };
  assert.equal(getTodayStatus(late, MADRID, madrid(8, 0)), "open");
  assert.deepEqual(diagnoseSlots(late, 5, MADRID, madrid(8, 0)), { kind: "noFit" });
});

test("ok carries a non-empty slot list identical to the grid (before opening: the whole window)", () => {
  const d = diagnoseSlots(WEEK, 60, MADRID, madrid(7, 0));
  assert.equal(d.kind, "ok");
  if (d.kind === "ok") {
    assert.equal(d.slots[0], "09:00");
    assert.equal(d.slots.at(-1), "17:00");
  }
});

// Hito 13 M6 (`docs/hitos/13c_m6_future_dates.md`): `daysAhead` (default 0 = today, every pre-M6 test
// above still calls with no 5th/4th argument and must keep passing unchanged).
test("daysAhead=0 (default) matches every pre-M6 assertion above (no argument passed)", () => {
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(10)), getTodayStatus(WEEK, MADRID, madrid(10), 0));
  assert.deepEqual(diagnoseSlots(WEEK, 60, MADRID, madrid(7, 0)), diagnoseSlots(WEEK, 60, MADRID, madrid(7, 0), 0));
});

test("a future day can never be 'pastLast', however late 'now' is - only TODAY's own clock can push the first start past closing", () => {
  // 20:30 Madrid (long after WEEK's 18:00 close) - today is pastLast, but tomorrow (also open) is simply open.
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(20, 30), 0), "pastLast");
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(20, 30), 1), "open");
  assert.deepEqual(diagnoseSlots(WEEK, 60, MADRID, madrid(20, 30), 1), { kind: "ok", slots: ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"] });
});

test("a future day offers the FULL window regardless of the current time of day (no clock-tolerance trimming applies to it)", () => {
  const firstSlotTomorrow = generateTimeSlots(WEEK, 60, MADRID, madrid(7, 0), 1)[0];
  const sameFirstSlotAtNoon = generateTimeSlots(WEEK, 60, MADRID, madrid(12, 0), 1)[0];
  assert.equal(firstSlotTomorrow, "09:00");
  assert.equal(sameFirstSlotAtNoon, "09:00");
});

test("a future day can still be 'closed' (a weekday the tenant does not open) or 'noFit' (duration too long for the window)", () => {
  // WEEK: Wednesday 2026-09-16 -> Saturday (closed in WEEK) is 3 days ahead.
  assert.equal(getTodayStatus(WEEK, MADRID, madrid(10), 3), "closed");
  assert.deepEqual(diagnoseSlots(WEEK, 30, MADRID, madrid(10), 3), { kind: "closed" });
  // Tomorrow (Thursday, open 09-18): a 1500-minute service does not fit in any day's window.
  assert.deepEqual(diagnoseSlots(WEEK, 1500, MADRID, madrid(10), 1), { kind: "noFit" });
});

test("each empty cause is mutually exclusive across a whole day of 'now' values", () => {
  for (let minute = 0; minute < 24 * 60; minute += 7) {
    const now = madrid(Math.floor(minute / 60), minute % 60);
    const d = diagnoseSlots(WEEK, 60, MADRID, now);
    assert.ok(["ok", "pastLast", "noFit"].includes(d.kind), `unexpected ${d.kind} at minute ${minute}`);
    if (d.kind === "ok") {
      assert.ok(d.slots.length > 0);
    }
  }
});
