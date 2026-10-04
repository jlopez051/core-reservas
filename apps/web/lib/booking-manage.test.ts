import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingManagePath, getManagedWhenParts, initialRescheduleDaysAhead, managedStatusKey, telHref } from "./booking-manage";

test("getManagedWhenParts formats on the business's clock, not the device's", () => {
  // 08:30 UTC = 10:30 in Madrid (CEST, UTC+2) and 02:30 in Mexico City (UTC-6, no DST since 2022).
  assert.deepEqual(getManagedWhenParts("2026-09-18T08:30:00.000Z", "Europe/Madrid"), {
    weekday: "viernes",
    day: "18",
    month: "septiembre",
    time: "10:30",
  });
  assert.equal(getManagedWhenParts("2026-09-18T08:30:00.000Z", "America/Mexico_City")?.time, "02:30");
});

test("getManagedWhenParts returns null for bad input", () => {
  assert.equal(getManagedWhenParts("nope", "Europe/Madrid"), null);
  assert.equal(getManagedWhenParts("2026-09-18T08:30:00.000Z", "Mars/Olympus"), null);
});

test("bookingManagePath builds /{slug}/reserva/{token}", () => {
  assert.equal(bookingManagePath("estudio", "a.1.b_c-d"), "/estudio/reserva/a.1.b_c-d");
});

test("telHref keeps digits and a leading plus", () => {
  assert.equal(telHref("+34 600 12 34 56"), "tel:+34600123456");
  assert.equal(telHref("(55) 1234-5678"), "tel:5512345678");
  assert.equal(telHref("sin teléfono"), null);
});

test("managedStatusKey maps every status to its copy key", () => {
  assert.equal(managedStatusKey("NO_SHOW"), "manage.status.NO_SHOW");
});

test("initialRescheduleDaysAhead opens the picker on the booking's own local day", () => {
  const now = new Date("2026-10-04T21:30:00.000Z"); // 23:30 in Madrid, Sunday 4
  assert.equal(initialRescheduleDaysAhead("2026-10-06T22:30:00.000Z", "Europe/Madrid", now, 14), 3); // 00:30 Wednesday 7
  assert.equal(initialRescheduleDaysAhead("2026-10-04T21:45:00.000Z", "Europe/Madrid", now, 14), 0);
  assert.equal(initialRescheduleDaysAhead("2026-10-30T10:00:00.000Z", "Europe/Madrid", now, 14), 0); // beyond the window
  assert.equal(initialRescheduleDaysAhead("2026-10-01T10:00:00.000Z", "Europe/Madrid", now, 14), 0); // past
  assert.equal(initialRescheduleDaysAhead("2026-10-06T10:00:00.000Z", "Not/AZone", now, 14), 0);
});
