import { test } from "node:test";
import assert from "node:assert/strict";
import { getDayOptions } from "./portal-days";

// Friday 2 October 2026, 08:00 in Madrid.
const NOW = new Date("2026-10-02T06:00:00Z");
const HOURS = {
  mon: { open: "09:00", close: "20:00" },
  tue: { open: "09:00", close: "20:00" },
  wed: { open: "09:00", close: "20:00" },
  thu: { open: "09:00", close: "20:00" },
  fri: { open: "09:00", close: "20:00" },
  sat: { open: "10:00", close: "14:00" },
  sun: null,
};

test("offers exactly today..today+maxDays, today first", () => {
  const days = getDayOptions(HOURS, "Europe/Madrid", NOW, 14);
  assert.ok(days);
  assert.equal(days.length, 15);
  assert.deepEqual(
    days.map((d) => d.daysAhead),
    Array.from({ length: 15 }, (_, i) => i),
  );
  assert.equal(days[0].isToday, true);
  assert.equal(days.filter((d) => d.isToday).length, 1);
});

test("labels come from the tenant calendar, in Spanish", () => {
  const days = getDayOptions(HOURS, "Europe/Madrid", NOW, 3);
  assert.ok(days);
  assert.deepEqual(
    days.map((d) => `${d.weekdayShort} ${d.day}`),
    ["Vie 2", "Sáb 3", "Dom 4", "Lun 5"],
  );
  assert.equal(days[0].month, "octubre");
});

test("closed days are flagged, not removed", () => {
  const days = getDayOptions(HOURS, "Europe/Madrid", NOW, 3);
  assert.ok(days);
  assert.deepEqual(
    days.map((d) => d.closed),
    [false, false, true, false],
  );
});

test("an invalid time zone yields no picker", () => {
  assert.equal(getDayOptions(HOURS, "Not/AZone", NOW), null);
});
