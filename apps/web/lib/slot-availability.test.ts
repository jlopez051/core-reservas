import assert from "node:assert/strict";
import { test } from "node:test";
import { removeBusySlots, withoutOwnBooking } from "./slot-availability";
import { targetDateString } from "./business-hours";

// Friday 2 Oct 2026, 08:00 in Madrid (CEST, UTC+2). Monday 5 Oct is 3 days ahead.
const NOW = new Date("2026-10-02T06:00:00Z");
const SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00"];

test("targetDateString gives the tenant-calendar date of the target day", () => {
  assert.equal(targetDateString(NOW, "Europe/Madrid", 3), "2026-10-05");
  // 23:30 UTC is already the next day in Madrid.
  assert.equal(targetDateString(new Date("2026-10-02T23:30:00Z"), "Europe/Madrid", 0), "2026-10-03");
});

test("removes slots that overlap a busy interval, keeps back-to-back ones", () => {
  // Busy 10:00-11:00 Madrid = 08:00-09:00Z. A 60-min service at 09:00 ends at 10:00 (touching, kept);
  // 09:30 and 10:00 and 10:30 overlap; 11:00 starts when it ends (kept).
  const busy = [{ start: "2026-10-05T08:00:00.000Z", end: "2026-10-05T09:00:00.000Z" }];
  assert.deepEqual(removeBusySlots(SLOTS, busy, 60, "Europe/Madrid", NOW, 3), ["09:00", "11:00"]);
});

test("nothing busy keeps every slot; an interval on another day changes nothing", () => {
  assert.deepEqual(removeBusySlots(SLOTS, [], 30, "Europe/Madrid", NOW, 3), SLOTS);
  const otherDay = [{ start: "2026-10-06T08:00:00.000Z", end: "2026-10-06T09:00:00.000Z" }];
  assert.deepEqual(removeBusySlots(SLOTS, otherDay, 30, "Europe/Madrid", NOW, 3), SLOTS);
});

test("withoutOwnBooking cuts the booking being moved out of the busy intervals", () => {
  const own = { start: "2026-10-06T09:00:00.000Z", end: "2026-10-06T10:00:00.000Z" };
  // Merged with a booking right after it: only the other booking stays busy.
  assert.deepEqual(withoutOwnBooking([{ start: "2026-10-06T09:00:00.000Z", end: "2026-10-06T11:00:00.000Z" }], own), [
    { start: "2026-10-06T10:00:00.000Z", end: "2026-10-06T11:00:00.000Z" },
  ]);
  // Exactly its own interval: nothing left.
  assert.deepEqual(withoutOwnBooking([own], own), []);
  // Bookings on both sides, merged: two pieces.
  assert.deepEqual(withoutOwnBooking([{ start: "2026-10-06T08:00:00.000Z", end: "2026-10-06T11:00:00.000Z" }], own), [
    { start: "2026-10-06T08:00:00.000Z", end: "2026-10-06T09:00:00.000Z" },
    { start: "2026-10-06T10:00:00.000Z", end: "2026-10-06T11:00:00.000Z" },
  ]);
  // Unrelated intervals stay as they are.
  const other = { start: "2026-10-06T12:00:00.000Z", end: "2026-10-06T13:00:00.000Z" };
  assert.deepEqual(withoutOwnBooking([other], own), [other]);
});
