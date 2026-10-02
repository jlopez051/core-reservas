import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BOOKING_LINK_TTL_AFTER_START_MS,
  bookingLinkExpiry,
  createBookingLinkToken,
  verifyBookingLinkToken,
} from "./booking-link-token";

const SECRET = "test-secret-with-enough-variety-0123456789";
const BOOKING_ID = "3f1c2b4a-9d8e-4f7a-8b6c-5d4e3f2a1b0c";
const NOW = new Date("2026-10-02T10:00:00Z");
const LATER = new Date("2026-10-10T10:00:00Z");

describe("booking link token", () => {
  it("round-trips the booking id before expiry", () => {
    const token = createBookingLinkToken(BOOKING_ID, LATER, SECRET);
    assert.equal(verifyBookingLinkToken(token, NOW, SECRET), BOOKING_ID);
  });

  it("rejects an expired token", () => {
    const token = createBookingLinkToken(BOOKING_ID, LATER, SECRET);
    assert.equal(verifyBookingLinkToken(token, LATER, SECRET), null);
  });

  it("rejects a token signed with another secret", () => {
    const token = createBookingLinkToken(BOOKING_ID, LATER, "another-secret-with-enough-variety-9876");
    assert.equal(verifyBookingLinkToken(token, NOW, SECRET), null);
  });

  it("rejects a token whose id or expiry was changed", () => {
    const token = createBookingLinkToken(BOOKING_ID, LATER, SECRET);
    const [, exp, sig] = token.split(".");
    const otherId = "00000000-0000-4000-8000-000000000000";
    assert.equal(verifyBookingLinkToken(`${otherId}.${exp}.${sig}`, NOW, SECRET), null);
    assert.equal(verifyBookingLinkToken(`${BOOKING_ID}.${Number(exp) + 3600}.${sig}`, NOW, SECRET), null);
  });

  it("rejects malformed input", () => {
    for (const bad of ["", "a.b", "a.b.c.d", `${BOOKING_ID}.abc.${"x".repeat(43)}`, `not-a-uuid.123.${"x".repeat(43)}`]) {
      assert.equal(verifyBookingLinkToken(bad, NOW, SECRET), null, bad);
    }
  });

  it("expires a fixed time after the booking starts", () => {
    const start = new Date("2026-10-05T09:00:00Z");
    assert.equal(bookingLinkExpiry(start).getTime() - start.getTime(), BOOKING_LINK_TTL_AFTER_START_MS);
  });
});
