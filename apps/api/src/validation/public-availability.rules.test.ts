import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { availabilityReadWindow, isQueryableDay, mergeBusyIntervals, parseLocalDate } from "./public-availability.rules";

const d = (iso: string) => new Date(iso);

describe("public availability rules (Hito 22a)", () => {
  it("parses real calendar dates only", () => {
    assert.equal(parseLocalDate("1970-01-02"), 1);
    assert.equal(parseLocalDate("2026-02-30"), null);
    assert.equal(parseLocalDate("2026-2-3"), null);
    assert.equal(parseLocalDate("hoy"), null);
  });

  it("accepts today up to maxDays ahead on the business's calendar", () => {
    // 23:30 UTC on Oct 2 is already Oct 3 in Madrid.
    const now = d("2026-10-02T23:30:00Z");
    const oct3 = parseLocalDate("2026-10-03") as number;
    assert.equal(isQueryableDay(oct3 - 1, now, "Europe/Madrid", 14), false, "yesterday in Madrid");
    assert.equal(isQueryableDay(oct3, now, "Europe/Madrid", 14), true);
    assert.equal(isQueryableDay(oct3 + 14, now, "Europe/Madrid", 14), true);
    assert.equal(isQueryableDay(oct3 + 15, now, "Europe/Madrid", 14), false);
    assert.equal(isQueryableDay(oct3 - 1, now, "America/Mexico_City", 14), true, "still Oct 2 in Mexico");
  });

  it("reads a window that contains the local day in any zone", () => {
    const day = parseLocalDate("2026-10-05") as number;
    const { from, to } = availabilityReadWindow(day);
    assert.ok(from <= d("2026-10-04T10:00:00Z"), "Kiritimati (UTC+14) midnight");
    assert.ok(to >= d("2026-10-06T12:00:00Z"), "Baker Island (UTC-12) midnight");
  });

  it("merges overlapping and touching intervals and drops empty ones", () => {
    assert.deepEqual(
      mergeBusyIntervals([
        { startTime: d("2026-10-05T10:00:00Z"), endTime: d("2026-10-05T11:00:00Z") },
        { startTime: d("2026-10-05T08:00:00Z"), endTime: d("2026-10-05T09:00:00Z") },
        { startTime: d("2026-10-05T09:00:00Z"), endTime: d("2026-10-05T09:30:00Z") },
        { startTime: d("2026-10-05T10:30:00Z"), endTime: d("2026-10-05T10:45:00Z") },
        { startTime: d("2026-10-05T12:00:00Z"), endTime: d("2026-10-05T12:00:00Z") },
      ]),
      [
        { start: "2026-10-05T08:00:00.000Z", end: "2026-10-05T09:30:00.000Z" },
        { start: "2026-10-05T10:00:00.000Z", end: "2026-10-05T11:00:00.000Z" },
      ],
    );
  });
});
