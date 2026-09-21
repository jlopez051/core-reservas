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

test("morning / afternoon split at 14:00, order preserved, single group possible", () => {
  assert.deepEqual(splitSlotsByPartOfDay(["09:00", "13:30", "14:00", "17:00"]), { morning: ["09:00", "13:30"], afternoon: ["14:00", "17:00"] });
  assert.deepEqual(splitSlotsByPartOfDay(["15:00"]), { morning: [], afternoon: ["15:00"] });
  assert.deepEqual(splitSlotsByPartOfDay([]), { morning: [], afternoon: [] });
});

test("capitalizeFirst", () => {
  assert.equal(capitalizeFirst("hoy a las 11:00"), "Hoy a las 11:00");
  assert.equal(capitalizeFirst(""), "");
});
