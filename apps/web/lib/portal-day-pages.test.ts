import { test } from "node:test";
import assert from "node:assert/strict";
import { pageDays, pageMonthLabel, pageOfDay } from "./portal-day-pages";
import type { DayOption } from "@/types/mood-components";

function day(daysAhead: number, month = "octubre"): DayOption {
  return { daysAhead, isToday: daysAhead === 0, weekdayShort: "Lun", weekday: "lunes", day: String(daysAhead + 1), month, closed: false };
}

const fifteen = Array.from({ length: 15 }, (_, i) => day(i, i < 10 ? "octubre" : "noviembre"));

test("pageDays splits into whole weeks and keeps the remainder", () => {
  const pages = pageDays(fifteen);
  assert.deepEqual(pages.map((p) => p.length), [7, 7, 1]);
  assert.equal(pages[1][0].daysAhead, 7);
  assert.deepEqual(pageDays([]), []);
});

test("pageOfDay finds the page of the selected day, 0 when unknown", () => {
  assert.equal(pageOfDay(fifteen, 0), 0);
  assert.equal(pageOfDay(fifteen, 6), 0);
  assert.equal(pageOfDay(fifteen, 7), 1);
  assert.equal(pageOfDay(fifteen, 14), 2);
  assert.equal(pageOfDay(fifteen, 99), 0);
});

test("pageMonthLabel names one month or both", () => {
  const [first, second] = pageDays(fifteen);
  assert.equal(pageMonthLabel(first), "Octubre");
  assert.equal(pageMonthLabel(second), "Octubre y noviembre");
  assert.equal(pageMonthLabel([]), "");
});
