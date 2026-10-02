import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hoursFromRows, rowsFromHours, summarizeWeeklyHours } from "./weekly-hours";

const MORNING = { open: "09:00", close: "14:00" };

describe("summarizeWeeklyHours", () => {
  it("groups consecutive days with the same window", () => {
    const hours = { mon: MORNING, tue: MORNING, wed: MORNING, thu: MORNING, fri: MORNING, sat: { open: "10:00", close: "13:00" } };
    assert.deepEqual(summarizeWeeklyHours(hours), ["Lun–Vie 09:00–14:00", "Sáb 10:00–13:00"]);
  });
  it("splits around a closed day and ignores bad windows", () => {
    const hours = { mon: MORNING, wed: MORNING, thu: { open: "14:00", close: "09:00" } };
    assert.deepEqual(summarizeWeeklyHours(hours), ["Lun 09:00–14:00", "Mié 09:00–14:00"]);
    assert.deepEqual(summarizeWeeklyHours(null), []);
  });
});

describe("rowsFromHours / hoursFromRows", () => {
  it("starts from the business hours when the resource has none", () => {
    const rows = rowsFromHours(null, { mon: MORNING });
    assert.equal(rows.length, 7);
    assert.deepEqual(rows[0], { weekday: "mon", enabled: true, open: "09:00", close: "14:00" });
    assert.equal(rows[1]?.enabled, false);
  });
  it("round-trips valid rows", () => {
    const result = hoursFromRows(rowsFromHours({ mon: MORNING }, null));
    assert.ok(result.ok);
    if (result.ok) {
      assert.deepEqual(result.hours.mon, MORNING);
      assert.equal(result.hours.tue, null);
    }
  });
  it("rejects a backwards window and an all-closed week", () => {
    const rows = rowsFromHours({ mon: MORNING }, null).map((row) => (row.weekday === "mon" ? { ...row, close: "08:00" } : row));
    assert.equal(hoursFromRows(rows).ok, false);
    assert.equal(hoursFromRows(rowsFromHours({}, null)).ok, false);
  });
});
