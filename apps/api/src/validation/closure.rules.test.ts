import { test } from "node:test";
import assert from "node:assert/strict";
import { closureOn, closureSpanDays, isClosedAt, localDateIn, upcomingClosures } from "./closure.rules";
import { readClosures, tenantClosuresSchema } from "../schemas/closures.schema";

const summer = { startsOn: "2026-08-10", endsOn: "2026-08-23", label: "Vacaciones" };
const xmas = { startsOn: "2026-12-24", endsOn: "2026-12-26", label: null };

test("closureSpanDays counts both ends", () => {
  assert.equal(closureSpanDays("2026-12-24", "2026-12-24"), 1);
  assert.equal(closureSpanDays("2026-12-24", "2026-12-26"), 3);
  assert.equal(closureSpanDays("2026-03-28", "2026-03-30"), 3);
});

test("closureOn includes the first and last day", () => {
  assert.equal(closureOn([summer, xmas], "2026-08-10"), summer);
  assert.equal(closureOn([summer, xmas], "2026-08-23"), summer);
  assert.equal(closureOn([summer, xmas], "2026-08-24"), null);
  assert.equal(closureOn([summer, xmas], "2026-12-25"), xmas);
});

test("upcomingClosures drops past periods and sorts by start", () => {
  assert.deepEqual(upcomingClosures([xmas, summer], "2026-08-23"), [summer, xmas]);
  assert.deepEqual(upcomingClosures([xmas, summer], "2026-08-24"), [xmas]);
});

test("isClosedAt reads the day on the business's calendar", () => {
  // 23:30 UTC on 23 Dec is already 24 Dec in Madrid (UTC+1) but still 23 Dec in New York.
  const instant = new Date("2026-12-23T23:30:00Z");
  assert.equal(localDateIn(instant, "Europe/Madrid"), "2026-12-24");
  assert.equal(isClosedAt([xmas], "Europe/Madrid", instant), true);
  assert.equal(isClosedAt([xmas], "America/New_York", instant), false);
  assert.equal(isClosedAt([], "Europe/Madrid", instant), false);
});

test("tenantClosuresSchema validates, trims and sorts", () => {
  const parsed = tenantClosuresSchema.parse({
    closures: [
      { startsOn: "2026-12-24", endsOn: "2026-12-26", label: "  " },
      { startsOn: "2026-08-10", endsOn: "2026-08-23", label: " Vacaciones " },
    ],
  });
  assert.deepEqual(parsed.closures, [summer, xmas]);
});

test("tenantClosuresSchema rejects bad periods", () => {
  const bad = [
    { startsOn: "2026-12-26", endsOn: "2026-12-24", label: null },
    { startsOn: "2026-02-30", endsOn: "2026-03-01", label: null },
    { startsOn: "2026-01-01", endsOn: "2026-06-01", label: null },
    { startsOn: "2026-01-01", endsOn: "2026-01-02", label: "x".repeat(61) },
    { startsOn: "2026-01-01", endsOn: "2026-01-02", label: null, extra: true },
  ];
  for (const closure of bad) {
    assert.equal(tenantClosuresSchema.safeParse({ closures: [closure] }).success, false, JSON.stringify(closure));
  }
  const tooMany = Array.from({ length: 25 }, () => xmas);
  assert.equal(tenantClosuresSchema.safeParse({ closures: tooMany }).success, false);
});

test("readClosures treats a missing or invalid stored list as no closures", () => {
  assert.deepEqual(readClosures(null), []);
  assert.deepEqual(readClosures({}), []);
  assert.deepEqual(readClosures({ closures: [{ startsOn: "nope" }] }), []);
  assert.deepEqual(readClosures({ closures: [xmas], mood: "editorial" }), [xmas]);
});
