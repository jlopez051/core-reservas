import assert from "node:assert/strict";
import { test } from "node:test";
import { BookingStatus } from "@prisma/client";
import { checkReschedule, rescheduledEndTime, rescheduledStatus } from "./booking-reschedule.rules";

const now = new Date("2026-10-04T10:00:00.000Z");
const current = new Date("2026-10-06T08:00:00.000Z");

test("only PENDING and CONFIRMED bookings can move", () => {
  const later = new Date("2026-10-07T08:00:00.000Z");
  assert.deepEqual(checkReschedule(BookingStatus.PENDING, current, later, now), { allowed: true });
  assert.deepEqual(checkReschedule(BookingStatus.CONFIRMED, current, later, now), { allowed: true });
  for (const status of [BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW]) {
    assert.deepEqual(checkReschedule(status, current, later, now), { allowed: false, reason: "NOT_ACTIVE" });
  }
});

test("the same time and a past time are rejected; the clock tolerance is 5 minutes", () => {
  assert.deepEqual(checkReschedule(BookingStatus.CONFIRMED, current, new Date(current), now), { allowed: false, reason: "SAME_TIME" });
  assert.deepEqual(checkReschedule(BookingStatus.CONFIRMED, current, new Date("2026-10-04T09:54:00.000Z"), now), {
    allowed: false,
    reason: "IN_PAST",
  });
  assert.deepEqual(checkReschedule(BookingStatus.CONFIRMED, current, new Date("2026-10-04T09:56:00.000Z"), now), { allowed: true });
});

test("a booking in the past can still be moved to the future", () => {
  const past = new Date("2026-10-03T08:00:00.000Z");
  assert.deepEqual(checkReschedule(BookingStatus.CONFIRMED, past, new Date("2026-10-05T08:00:00.000Z"), now), { allowed: true });
});

test("the moved booking keeps its duration", () => {
  const end = new Date("2026-10-06T08:45:00.000Z");
  assert.equal(rescheduledEndTime(current, end, new Date("2026-10-07T16:00:00.000Z")).toISOString(), "2026-10-07T16:45:00.000Z");
});

test("a customer change goes back to PENDING; a business change keeps the status", () => {
  assert.equal(rescheduledStatus(BookingStatus.CONFIRMED, true), BookingStatus.PENDING);
  assert.equal(rescheduledStatus(BookingStatus.CONFIRMED, false), BookingStatus.CONFIRMED);
  assert.equal(rescheduledStatus(BookingStatus.PENDING, false), BookingStatus.PENDING);
});
