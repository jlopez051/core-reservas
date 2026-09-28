/**
 * TZ=UTC / TZ=Europe/Madrid must give the same result (the tenant's zone decides, not the device's).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalizeFirst, formatServicePrice, getDayLabelParts, splitSlotsByPartOfDay } from "./public-format";

test("price: es-ES with 2 decimals; 0 means 'no price' (free service shows only its duration, 10b S4)", () => {
  assert.equal(formatServicePrice("35"), "35,00");
  assert.equal(formatServicePrice("35.5"), "35,50");
  assert.equal(formatServicePrice("0"), null);
  assert.equal(formatServicePrice("0.00"), null);
  assert.equal(formatServicePrice("abc"), "abc");
});

test("day label is the TENANT's day, in Spanish", () => {
  // 2026-09-18 23:30Z: Friday in Los Angeles, Saturday in Madrid.
  const now = new Date(Date.UTC(2026, 8, 18, 23, 30));
  assert.deepEqual(getDayLabelParts(now, "Europe/Madrid"), { weekday: "sábado", day: "19", month: "septiembre" });
  assert.deepEqual(getDayLabelParts(now, "America/Los_Angeles"), { weekday: "viernes", day: "18", month: "septiembre" });
  assert.equal(getDayLabelParts(now, "Mars/Olympus"), null);
});

test("day label with daysAhead (Hito 13 M6): a target day other than today, still the TENANT's calendar", () => {
  // Wed 2026-09-16 07:00 Madrid (CEST) + 1 day = Thu 2026-09-17.
  const now = new Date(Date.UTC(2026, 8, 16, 5, 0));
  assert.deepEqual(getDayLabelParts(now, "Europe/Madrid", 1), { weekday: "jueves", day: "17", month: "septiembre" });
  // daysAhead=0 (default, unchanged) still reads today.
  assert.deepEqual(getDayLabelParts(now, "Europe/Madrid", 0), { weekday: "miércoles", day: "16", month: "septiembre" });
  assert.deepEqual(getDayLabelParts(now, "Europe/Madrid"), getDayLabelParts(now, "Europe/Madrid", 0));
  // Crosses a month boundary correctly: "today" is already 30 Sep in Madrid at this instant, +1 day = 1 Oct.
  const endOfMonth = new Date(Date.UTC(2026, 8, 29, 22, 0)); // 30 Sep, 00:00 Madrid (CEST)
  assert.deepEqual(getDayLabelParts(endOfMonth, "Europe/Madrid", 1), { weekday: "jueves", day: "1", month: "octubre" });
  assert.equal(getDayLabelParts(now, "Mars/Olympus", 1), null);
});

test("morning / afternoon split at 14:00, order preserved, single group possible", () => {
  assert.deepEqual(splitSlotsByPartOfDay(["09:00", "13:30", "14:00", "17:00"]), { morning: ["09:00", "13:30"], afternoon: ["14:00", "17:00"] });
  assert.deepEqual(splitSlotsByPartOfDay(["15:00"]), { morning: [], afternoon: ["15:00"] });
  assert.deepEqual(splitSlotsByPartOfDay([]), { morning: [], afternoon: [] });
});

test("capitalizeFirst", () => {
  assert.equal(capitalizeFirst("hoy a las 11:00"), "Hoy a las 11:00");
  assert.equal(capitalizeFirst(""), "");
});
