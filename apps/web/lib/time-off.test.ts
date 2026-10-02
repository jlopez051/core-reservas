import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatTimeOffRange, timeOffRangeFromForm } from "./time-off";

const TZ = "Europe/Madrid";

describe("timeOffRangeFromForm", () => {
  it("turns whole days into local midnights, end exclusive", () => {
    const range = timeOffRangeFromForm({ allDay: true, fromDate: "2026-10-12", toDate: "2026-10-16", fromTime: "", toTime: "" }, TZ);
    assert.deepEqual(range, { ok: true, startTime: "2026-10-11T22:00:00.000Z", endTime: "2026-10-16T22:00:00.000Z" });
  });
  it("crosses the DST change on whole days", () => {
    const range = timeOffRangeFromForm({ allDay: true, fromDate: "2026-10-24", toDate: "2026-10-25", fromTime: "", toTime: "" }, TZ);
    // 24 Oct 00:00 CEST to 26 Oct 00:00 CET.
    assert.deepEqual(range, { ok: true, startTime: "2026-10-23T22:00:00.000Z", endTime: "2026-10-25T23:00:00.000Z" });
  });
  it("uses the times when not whole days, and rejects a backwards range", () => {
    const range = timeOffRangeFromForm({ allDay: false, fromDate: "2026-10-12", toDate: "2026-10-12", fromTime: "10:00", toTime: "12:30" }, TZ);
    assert.deepEqual(range, { ok: true, startTime: "2026-10-12T08:00:00.000Z", endTime: "2026-10-12T10:30:00.000Z" });
    const backwards = timeOffRangeFromForm({ allDay: false, fromDate: "2026-10-12", toDate: "2026-10-12", fromTime: "12:00", toTime: "10:00" }, TZ);
    assert.equal(backwards.ok, false);
  });
});

describe("formatTimeOffRange", () => {
  it("labels whole days with the last day inclusive", () => {
    assert.equal(formatTimeOffRange("2026-10-11T22:00:00.000Z", "2026-10-16T22:00:00.000Z", TZ), "lun, 12 oct – vie, 16 oct");
    assert.equal(formatTimeOffRange("2026-10-11T22:00:00.000Z", "2026-10-12T22:00:00.000Z", TZ), "lun, 12 oct");
  });
  it("labels a period inside one day with its hours", () => {
    assert.equal(formatTimeOffRange("2026-10-12T08:00:00.000Z", "2026-10-12T10:30:00.000Z", TZ), "lun, 12 oct, 10:00–12:30");
  });
});
