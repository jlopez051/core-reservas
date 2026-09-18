/**
 * Unit tests for `getBookingClientName` in `lib/booking-lookups.ts`
 * (Hito 9 fix, `docs/hitos/09g_fix_booking_name.md`). Same runner as
 * `calendar-range.test.ts` (Node's built-in `node:test` via the `tsx` already
 * in the monorepo; `apps/web` has no test runner of its own):
 *
 *   npx tsx --test apps/web/lib/booking-lookups.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildUserMap, getBookingClientName } from "./booking-lookups";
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
