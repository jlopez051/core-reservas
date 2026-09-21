/**
 * Unit tests for `getBookingClientName` in `lib/booking-lookups.ts`
 * (Hito 9 fix, `docs/hitos/09g_fix_booking_name.md`) and, from Hito 12 M3, for the
 * customer-contact helpers (`getBookingContact`, `buildTelHref`, `buildMailtoHref`). Same runner as
 * `calendar-range.test.ts` (Node's built-in `node:test` via the `tsx` already
 * in the monorepo; `apps/web` has no test runner of its own):
 *
 *   npx tsx --test apps/web/lib/booking-lookups.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMailtoHref, buildTelHref, buildUserMap, getBookingClientName, getBookingContact } from "./booking-lookups";
import type { UserDto } from "../types/user";

const USER: UserDto = {
  id: "user-1",
  tenantId: "tenant-1",
  name: "Ana",
  phoneNumber: "+34600000001",
  email: null,
  createdAt: "2026-09-18T10:00:00.000Z",
};
const userMap = buildUserMap([USER]);

test("uses the booking's own contactName when present (two bookings, one user, two names)", () => {
  assert.equal(getBookingClientName({ userId: "user-1", contactName: "Ana" }, userMap), "Ana");
  assert.equal(getBookingClientName({ userId: "user-1", contactName: "Beatriz" }, userMap), "Beatriz");
});

test("legacy booking (contactName null) falls back to the user's name", () => {
  assert.equal(getBookingClientName({ userId: "user-1", contactName: null }, userMap), "Ana");
});

test("blank contactName counts as absent", () => {
  assert.equal(getBookingClientName({ userId: "user-1", contactName: "   " }, userMap), "Ana");
});

test("no contactName and unknown user falls back to the generic placeholder", () => {
  assert.equal(getBookingClientName({ userId: "missing", contactName: null }, userMap), "Cliente no disponible");
});

// --- Hito 12, M3 / B5: contact data shown to the Operator --------------------

test("getBookingContact returns phone and email with tel:/mailto: links", () => {
  const map = buildUserMap([{ ...USER, phoneNumber: "+34 600 000 001", email: " ana@example.com " }]);
  assert.deepEqual(getBookingContact({ userId: "user-1" }, map), {
    phone: "+34 600 000 001",
    phoneHref: "tel:+34600000001",
    email: "ana@example.com",
    emailHref: "mailto:ana@example.com",
  });
});

test("getBookingContact: no email on file (optional field) -> email and link are null", () => {
  const contact = getBookingContact({ userId: "user-1" }, userMap);
  assert.equal(contact.phone, "+34600000001");
  assert.equal(contact.phoneHref, "tel:+34600000001");
  assert.equal(contact.email, null);
  assert.equal(contact.emailHref, null);
});

test("getBookingContact: a blank email counts as absent", () => {
  const map = buildUserMap([{ ...USER, email: "   " }]);
  assert.equal(getBookingContact({ userId: "user-1" }, map).email, null);
});

test("getBookingContact: unknown user -> nothing to show", () => {
  assert.deepEqual(getBookingContact({ userId: "missing" }, userMap), {
    phone: null,
    phoneHref: null,
    email: null,
    emailHref: null,
  });
});

test("buildTelHref keeps only digits and a leading +, drops dial modifiers, and refuses junk", () => {
  assert.equal(buildTelHref("600 000 001"), "tel:600000001");
  assert.equal(buildTelHref("+34 (600) 000-001"), "tel:+34600000001");
  assert.equal(buildTelHref("600000001;ext=1,,2"), "tel:60000000112");
  assert.equal(buildTelHref("abc"), null);
  assert.equal(buildTelHref("12"), null);
});

test("buildMailtoHref refuses values that could add mailto fields or are malformed", () => {
  assert.equal(buildMailtoHref("ana@example.com"), "mailto:ana@example.com");
  assert.equal(buildMailtoHref("ana@example.com?bcc=x@y.com"), null);
  assert.equal(buildMailtoHref("ana@example.com,otro@example.com"), null);
  assert.equal(buildMailtoHref("no-es-un-email"), null);
});
