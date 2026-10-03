import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, closureAtInstant, closureNotice, closureOn, isClosureDay, parseClosures } from "./closures";
import { getOpenStatus } from "./landing";
import { getDayOptions } from "./portal-days";

const MADRID = "Europe/Madrid";
// Monday 21 December 2026, 10:00 in Madrid.
const now = new Date("2026-12-21T09:00:00Z");
const xmas = { startsOn: "2026-12-24", endsOn: "2026-12-26", label: null };

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("closureOn includes both ends", () => {
  assert.equal(closureOn([xmas], "2026-12-24"), xmas);
  assert.equal(closureOn([xmas], "2026-12-26"), xmas);
  assert.equal(closureOn([xmas], "2026-12-27"), null);
});

test("isClosureDay counts days on the business's calendar", () => {
  assert.equal(isClosureDay([xmas], MADRID, now, 2), false);
  assert.equal(isClosureDay([xmas], MADRID, now, 3), true);
  assert.equal(isClosureDay([xmas], MADRID, now, 6), false);
  assert.equal(isClosureDay([xmas], "Not/AZone", now, 3), false);
});

test("closureNotice announces the next closure within the notice window", () => {
  assert.equal(closureNotice([xmas], MADRID, now), "Cerramos del 24 al 26 de diciembre.");
  assert.equal(closureNotice([{ ...xmas, endsOn: "2026-12-24" }], MADRID, now), "Cerramos el 24 de diciembre.");
  assert.equal(
    closureNotice([{ startsOn: "2026-12-30", endsOn: "2027-01-06", label: "Vacaciones de Navidad." }], MADRID, now),
    "Vacaciones de Navidad. Cerramos del 30 de diciembre al 6 de enero.",
  );
  // Too far ahead, or already over: nothing.
  assert.equal(closureNotice([{ startsOn: "2027-02-01", endsOn: "2027-02-02", label: null }], MADRID, now), null);
  assert.equal(closureNotice([{ startsOn: "2026-12-01", endsOn: "2026-12-20", label: null }], MADRID, now), null);
  assert.equal(closureNotice([], MADRID, now), null);
});

test("closureNotice says until when during a closure and joins adjacent periods", () => {
  const during = new Date("2026-12-25T09:00:00Z");
  assert.equal(closureNotice([xmas], MADRID, during), "Cerrado hasta el 26 de diciembre.");
  assert.equal(
    closureNotice([xmas, { startsOn: "2026-12-27", endsOn: "2026-12-31", label: null }], MADRID, during),
    "Cerrado hasta el 31 de diciembre.",
  );
});

test("getOpenStatus skips closure days", () => {
  const hours = {
    mon: { open: "09:00", close: "18:00" },
    tue: { open: "09:00", close: "18:00" },
    wed: { open: "09:00", close: "18:00" },
  };
  assert.deepEqual(getOpenStatus(hours, MADRID, now), { state: "open", closesAt: "18:00" });
  const closedToday = [{ startsOn: "2026-12-21", endsOn: "2026-12-22", label: null }];
  assert.deepEqual(getOpenStatus(hours, MADRID, now, closedToday), { state: "closed", opensAt: { day: "wed", time: "09:00" } });
  const wholeWeek = [{ startsOn: "2026-12-21", endsOn: "2027-01-10", label: null }];
  assert.deepEqual(getOpenStatus(hours, MADRID, now, wholeWeek), { state: "closed", opensAt: null });
});

test("getDayOptions marks closure days as closed", () => {
  const hours = { mon: { open: "09:00", close: "18:00" }, thu: { open: "09:00", close: "18:00" } };
  const days = getDayOptions(hours, MADRID, now, 7, [xmas]);
  assert.ok(days);
  assert.equal(days[0].closed, false); // Monday 21
  assert.equal(days[3].closed, true); // Thursday 24, normally open
});

test("parseClosures keeps only well-formed periods", () => {
  assert.deepEqual(parseClosures(null), []);
  assert.deepEqual(parseClosures({ closures: "x" }), []);
  assert.deepEqual(
    parseClosures({ closures: [xmas, { startsOn: "2026-12-26", endsOn: "2026-12-24" }, { startsOn: 1 }, { ...xmas, label: "  Navidad " }] }),
    [xmas, { ...xmas, label: "Navidad" }],
  );
});

test("closureAtInstant reads the instant on the business's calendar", () => {
  const lateEvening = new Date("2026-12-23T23:30:00Z"); // 00:30 on the 24th in Madrid
  assert.equal(closureAtInstant([xmas], MADRID, lateEvening), xmas);
  assert.equal(closureAtInstant([xmas], "America/New_York", lateEvening), null);
  assert.equal(closureAtInstant([xmas], MADRID, new Date("invalid")), null);
});
