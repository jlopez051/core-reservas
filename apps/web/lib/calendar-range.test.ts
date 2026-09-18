/**
 * Unit tests for `lib/calendar-range.ts` (Hito 9, `docs/hitos/09f_fix_calendar_range.md`).
 * `apps/web` has no test runner and this task may not add dependencies, so this
 * uses Node's built-in `node:test` through the `tsx` already in the monorepo:
 *
 *   TZ=Europe/Madrid npx tsx --test apps/web/lib/calendar-range.test.ts
 *
 * Every date is built from local-time fields, so the suite is timezone-agnostic;
 * `TZ=Europe/Madrid` just pins it to the zone of the real test data.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeCalendarRange,
  getVisibleDays,
  parseBusinessHours,
  toGridBounds,
  DEFAULT_CALENDAR_HOURS,
} from "./calendar-range";

// Local-time ISO helper (TZ=Europe/Madrid in the run command).
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();
const bk = (s: string, e: string) => ({ startTime: s, endTime: e });
const HOURS_9_18 = Object.fromEntries(["mon","tue","wed","thu","fri","sat","sun"].map((k) => [k, { open: "09:00", close: "18:00" }]));
// Wed 2026-09-16 (Mon 14 .. Sun 20)
const wed = new Date(2026, 8, 16);
const day = getVisibleDays("day", wed, 1);
const week = getVisibleDays("week", wed, 1);

test("week days start Monday and are 7", () => {
  assert.equal(week.length, 7);
  assert.equal(week[0].getDay(), 1);
  assert.equal(week[0].getDate(), 14);
  assert.equal(week[6].getDate(), 20);
  assert.equal(getVisibleDays("month", wed, 1).length, 0);
});
test("no bookings, normal hours -> exactly opening hours", () => {
  const r = computeCalendarRange({ days: week, businessHours: HOURS_9_18, bookings: [] });
  assert.deepEqual([r.startHour, r.endHour, r.scrollToMinutes], [9, 18, 540]);
});
test("hours 09:30-17:15 round outward", () => {
  const r = computeCalendarRange({ days: day, businessHours: { wed: { open: "09:30", close: "17:15" } }, bookings: [] });
  assert.deepEqual([r.startHour, r.endHour], [9, 18]);
});
test("min open / max close across days", () => {
  const r = computeCalendarRange({
    days: week,
    businessHours: { mon: { open: "10:00", close: "14:00" }, sat: { open: "08:00", close: "20:00" }, sun: null },
    bookings: [],
  });
  assert.deepEqual([r.startHour, r.endHour], [8, 20]);
});
test("missing / malformed / all-closed hours -> default", () => {
  for (const bh of [null, undefined, "x", [], {}, { wed: null }, { wed: { open: "9:00", close: "18:00" } }, { wed: { open: "18:00", close: "09:00" } }]) {
    const r = computeCalendarRange({ days: day, businessHours: bh, bookings: [] });
    assert.deepEqual([r.startHour, r.endHour], [DEFAULT_CALENDAR_HOURS.startHour, DEFAULT_CALENDAR_HOURS.endHour], JSON.stringify(bh));
  }
});
test("bookings widen: 05:30, 22:00, 23:56 (+10:00) with 9-18 hours", () => {
  const r = computeCalendarRange({
    days: day,
    businessHours: HOURS_9_18,
    bookings: [
      bk(at(2026, 9, 16, 5, 30), at(2026, 9, 16, 6, 30)),
      bk(at(2026, 9, 16, 10), at(2026, 9, 16, 11)),
      bk(at(2026, 9, 16, 22), at(2026, 9, 16, 23)),
      bk(at(2026, 9, 16, 23, 56), at(2026, 9, 17, 0, 56)),
    ],
  });
  assert.deepEqual([r.startHour, r.endHour, r.scrollToMinutes], [5, 24, 300]);
});
test("midnight crossing: contributes to the next visible day only", () => {
  const b = [bk(at(2026, 9, 16, 23, 30), at(2026, 9, 17, 0, 30))];
  // Day view of the 17th: segment 00:00-00:30 -> hours 0..1 widen start to 0
  const d17 = computeCalendarRange({ days: getVisibleDays("day", new Date(2026, 8, 17), 1), businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d17.startHour, d17.endHour, d17.scrollToMinutes], [0, 18, 0]);
  // Day view of the 16th: segment 23:30-24:00 -> end 24
  const d16 = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d16.startHour, d16.endHour, d16.scrollToMinutes], [9, 24, 23 * 60]);
  // Day view of the 18th: not touched
  const d18 = computeCalendarRange({ days: getVisibleDays("day", new Date(2026, 8, 18), 1), businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d18.startHour, d18.endHour], [9, 18]);
});
test("booking ending exactly at 00:00 does not touch next day", () => {
  const b = [bk(at(2026, 9, 16, 22), at(2026, 9, 17, 0, 0))];
  const d17 = computeCalendarRange({ days: getVisibleDays("day", new Date(2026, 8, 17), 1), businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d17.startHour, d17.endHour], [9, 18]);
  const d16 = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d16.startHour, d16.endHour], [9, 24]);
});
test("multi-day booking spans whole days", () => {
  const r = computeCalendarRange({ days: getVisibleDays("day", new Date(2026, 8, 17), 1), businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 12), at(2026, 9, 18, 12))] });
  assert.deepEqual([r.startHour, r.endHour], [0, 24]);
});
test("zero-length and on-the-hour bookings still get a full hour", () => {
  const z = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 21), at(2026, 9, 16, 21))] });
  assert.deepEqual([z.startHour, z.endHour], [9, 22]);
  const e = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 20), at(2026, 9, 16, 21))] });
  assert.deepEqual([e.startHour, e.endHour], [9, 21]);
});
test("short booking at closing time gets min visual span (17:45-18:00 -> grid to 19)", () => {
  const r = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 17, 45), at(2026, 9, 16, 18, 0))] });
  assert.deepEqual([r.startHour, r.endHour], [9, 19]);
  const ok = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 17, 30), at(2026, 9, 16, 18, 0))] });
  assert.deepEqual([ok.startHour, ok.endHour], [9, 18]);
});
test("min visual span never leaks into the next day", () => {
  const b = [bk(at(2026, 9, 16, 23, 50), at(2026, 9, 17, 0, 0))];
  const d17 = computeCalendarRange({ days: getVisibleDays("day", new Date(2026, 8, 17), 1), businessHours: HOURS_9_18, bookings: b });
  assert.deepEqual([d17.startHour, d17.endHour], [9, 18]);
});
test("bookings on non-visible days and invalid timestamps are ignored", () => {
  const r = computeCalendarRange({ days: day, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 20, 3), at(2026, 9, 20, 4)), bk("garbage", "nope")] });
  assert.deepEqual([r.startHour, r.endHour], [9, 18]);
});
test("month (no days) -> default range, bookings ignored", () => {
  const r = computeCalendarRange({ days: [], businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 16, 3), at(2026, 9, 16, 4))] });
  assert.deepEqual([r.startHour, r.endHour], [7, 21]);
});
test("scroll = first booking hour when inside, else opening; invariants", () => {
  const r = computeCalendarRange({ days: week, businessHours: HOURS_9_18, bookings: [bk(at(2026, 9, 18, 13, 20), at(2026, 9, 18, 14))] });
  assert.equal(r.scrollToMinutes, 13 * 60);
  for (const s of [r]) { assert.ok(s.startHour < s.endHour && s.endHour <= 24 && s.scrollToMinutes >= s.startHour * 60 && s.scrollToMinutes < s.endHour * 60); }
});
test("scroll ignores overnight tail when a real start exists (week)", () => {
  const r = computeCalendarRange({ days: week, businessHours: HOURS_9_18, bookings: [
    bk(at(2026, 9, 18, 23, 56), at(2026, 9, 19, 0, 56)), bk(at(2026, 9, 18, 5, 30), at(2026, 9, 18, 6, 30)) ] });
  assert.deepEqual([r.startHour, r.endHour, r.scrollToMinutes], [0, 24, 300]);
});
test("toGridBounds", () => {
  const g = toGridBounds({ startHour: 0, endHour: 24, scrollToMinutes: 300 });
  assert.equal(g.min.getHours(), 0);
  assert.equal(g.max.getHours(), 23); assert.equal(g.max.getMinutes(), 59);
  assert.equal(g.scrollToTime.getHours(), 5);
  const h = toGridBounds({ startHour: 9, endHour: 18, scrollToMinutes: 540 });
  assert.equal(h.max.getHours(), 18);
});
test("parseBusinessHours drops bad days, keeps good", () => {
  assert.deepEqual(parseBusinessHours({ mon: { open: "09:00", close: "18:00" }, tue: { open: "9", close: "x" }, foo: 1, wed: null }), { mon: { open: "09:00", close: "18:00" } });
});
