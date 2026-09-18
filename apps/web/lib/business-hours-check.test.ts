/**
 * Unit tests for `lib/business-hours-check.ts` (Hito 9, `docs/hitos/09h_fix_business_hours.md`),
 * the dashboard twin of `apps/api/src/validation/business-hours.rules.ts` (same cases):
 *
 *   TZ=UTC           npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours-check.test.ts
 *   TZ=Europe/Madrid npx tsx --tsconfig apps/web/tsconfig.json --test apps/web/lib/business-hours-check.test.ts
 *
 * Instants are built with `Date.UTC`; the answer must not depend on the process `TZ`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assessBusinessHours, describeOutsideHours, type BusinessHoursAssessment } from "./business-hours-check";

const MADRID = "Europe/Madrid";
const utc = (y: number, mo: number, d: number, h: number, mi = 0): Date => new Date(Date.UTC(y, mo - 1, d, h, mi));
const NINE_TO_SIX = { open: "09:00", close: "18:00" };
const WEEK_9_18 = { mon: NINE_TO_SIX, tue: NINE_TO_SIX, wed: NINE_TO_SIX, thu: NINE_TO_SIX, fri: NINE_TO_SIX, sat: NINE_TO_SIX, sun: NINE_TO_SIX };

function tag(result: BusinessHoursAssessment): string {
  return result.status === "outside" ? result.reason : result.status;
}

test("inside, and exact boundaries (start == open, end == close) are within", () => {
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 8, 0), utc(2026, 9, 16, 8, 30))), "within");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 7, 0), utc(2026, 9, 16, 16, 0))), "within");
});

test("one minute outside each boundary", () => {
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 6, 59), utc(2026, 9, 16, 7, 29))), "BEFORE_OPENING");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 15, 31), utc(2026, 9, 16, 16, 1))), "AFTER_CLOSING");
});

test("closed day (null and absent), local weekday of start", () => {
  const { wed: _omitted, ...withoutWed } = WEEK_9_18;
  void _omitted;
  assert.equal(tag(assessBusinessHours({ ...WEEK_9_18, wed: null }, MADRID, utc(2026, 9, 16, 8), utc(2026, 9, 16, 9))), "CLOSED_DAY");
  assert.equal(tag(assessBusinessHours(withoutWed, MADRID, utc(2026, 9, 16, 8), utc(2026, 9, 16, 9))), "CLOSED_DAY");
  const onlyWed = { wed: { open: "00:00", close: "23:59" } };
  assert.equal(tag(assessBusinessHours(onlyWed, MADRID, utc(2026, 9, 16, 23, 30), utc(2026, 9, 17, 0, 0))), "CLOSED_DAY");
});

test("crossing local midnight", () => {
  const allDay = { wed: { open: "00:00", close: "23:59" }, thu: { open: "00:00", close: "23:59" } };
  assert.equal(tag(assessBusinessHours(allDay, MADRID, utc(2026, 9, 16, 21, 30), utc(2026, 9, 16, 22, 30))), "CROSSES_MIDNIGHT");
});

test("overnight window (close <= open) counts as closed", () => {
  assert.equal(tag(assessBusinessHours({ wed: { open: "22:00", close: "02:00" }, thu: NINE_TO_SIX }, MADRID, utc(2026, 9, 16, 20, 30), utc(2026, 9, 16, 21))), "CLOSED_DAY");
});

test("no usable businessHours / invalid tz / invalid interval -> unknown (no warning)", () => {
  for (const hours of [undefined, null, {}, [], "x", { wed: null }, { wed: { open: "9:00", close: "18:00" } }]) {
    assert.equal(tag(assessBusinessHours(hours, MADRID, utc(2026, 9, 16, 8), utc(2026, 9, 16, 9))), "unknown", JSON.stringify(hours));
  }
  for (const tz of [null, undefined, "", "Mars/Olympus"]) {
    assert.equal(tag(assessBusinessHours(WEEK_9_18, tz, utc(2026, 9, 16, 8), utc(2026, 9, 16, 9))), "unknown", String(tz));
  }
  const t = utc(2026, 9, 16, 8);
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, t, t)), "unknown");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, new Date(Number.NaN), t)), "unknown");
});

test("timezone other than the system one decides", () => {
  const start = utc(2026, 9, 16, 13, 0);
  const end = utc(2026, 9, 16, 13, 30);
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, start, end)), "within");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, "America/New_York", start, end)), "within");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, "Asia/Tokyo", start, end)), "AFTER_CLOSING");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, "America/Los_Angeles", start, end)), "BEFORE_OPENING");
});

test("DST spring forward and fall back (Madrid): 09:00 local is inside on both sides", () => {
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 28, 8), utc(2026, 3, 28, 8, 30))), "within"); // CET
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 7), utc(2026, 3, 29, 7, 30))), "within"); // CEST
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 3, 29, 6, 59), utc(2026, 3, 29, 7, 29))), "BEFORE_OPENING");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 24, 7), utc(2026, 10, 24, 7, 30))), "within"); // CEST
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 8), utc(2026, 10, 25, 8, 30))), "within"); // CET
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 7, 59), utc(2026, 10, 25, 8, 29))), "BEFORE_OPENING");
  assert.equal(tag(assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 10, 25, 16, 31), utc(2026, 10, 25, 17, 1))), "AFTER_CLOSING");
});

test("messages are concrete Spanish sentences with the local times", () => {
  const before = assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 6, 30), utc(2026, 9, 16, 7, 0));
  const after = assessBusinessHours(WEEK_9_18, MADRID, utc(2026, 9, 16, 15, 45), utc(2026, 9, 16, 16, 15));
  const closed = assessBusinessHours({ ...WEEK_9_18, wed: null }, MADRID, utc(2026, 9, 16, 8), utc(2026, 9, 16, 9));
  assert.ok(before.status === "outside" && after.status === "outside" && closed.status === "outside");
  assert.equal(describeOutsideHours(before), "La reserva empieza a las 08:30, antes de la apertura (09:00).");
  assert.equal(describeOutsideHours(after), "La reserva termina a las 18:15, después del cierre (18:00).");
  assert.equal(describeOutsideHours(closed), "El negocio no abre los miércoles.");
});
