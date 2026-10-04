import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingDurationMinutes, canRescheduleBooking, rescheduledEnd, rescheduleErrorMessage } from "./booking-reschedule";

test("only PENDING and CONFIRMED bookings can move", () => {
  assert.equal(canRescheduleBooking("PENDING"), true);
  assert.equal(canRescheduleBooking("CONFIRMED"), true);
  for (const status of ["CANCELLED", "COMPLETED", "NO_SHOW"] as const) {
    assert.equal(canRescheduleBooking(status), false);
  }
});

test("the moved booking keeps its duration", () => {
  const end = rescheduledEnd("2026-10-06T08:00:00.000Z", "2026-10-06T08:45:00.000Z", new Date("2026-10-07T15:30:00.000Z"));
  assert.equal(end.toISOString(), "2026-10-07T16:15:00.000Z");
  assert.equal(bookingDurationMinutes("2026-10-06T08:00:00.000Z", "2026-10-06T08:45:00.000Z"), 45);
});

test("errors are Spanish and never the backend message", () => {
  assert.match(rescheduleErrorMessage("CONFLICT", 409), /solapa/);
  assert.match(rescheduleErrorMessage("RESOURCE_UNAVAILABLE", 409), /ausencia/);
  assert.match(rescheduleErrorMessage("SOMETHING_NEW", 500), /No se pudo cambiar la hora/);
  assert.match(rescheduleErrorMessage(null, null), /conexión/);
});
