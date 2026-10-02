import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed, stateless token for the customer's "view / cancel my booking" link
 * (Hito 22a, gates 4.3 + 4.4 approved by the founder on 2026-10-02).
 *
 * Format: `<bookingId>.<expiresAtEpochSeconds>.<signature>`, where the
 * signature is HMAC-SHA256 (base64url) of `v1.<bookingId>.<expiresAt>` with
 * `BOOKING_LINK_SECRET`. Nothing is stored in the database: any code that knows
 * the booking id and its start time can rebuild the same link (step 4 of the
 * portal, the confirmation email). The token proves who may see or cancel ONE
 * booking; it is never logged.
 */

/** How long after the booking's start time its link keeps working. */
export const BOOKING_LINK_TTL_AFTER_START_MS = 7 * 24 * 60 * 60 * 1000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EPOCH_SECONDS_PATTERN = /^\d{1,12}$/;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function sign(bookingId: string, expiresAtSeconds: string, secret: string): string {
  return createHmac("sha256", secret).update(`v1.${bookingId}.${expiresAtSeconds}`).digest("base64url");
}

/** When the link of a booking that starts at `startTime` stops working. */
export function bookingLinkExpiry(startTime: Date): Date {
  return new Date(startTime.getTime() + BOOKING_LINK_TTL_AFTER_START_MS);
}

/**
 * Builds the token for `bookingId`, valid until `expiresAt`.
 *
 * @param bookingId - `Booking.id` (a UUID).
 * @param expiresAt - Usually {@link bookingLinkExpiry} of the booking's start time.
 * @param secret - `resolveBookingLinkSecret(process.env)`.
 */
export function createBookingLinkToken(bookingId: string, expiresAt: Date, secret: string): string {
  const expiresAtSeconds = String(Math.floor(expiresAt.getTime() / 1000));
  return `${bookingId}.${expiresAtSeconds}.${sign(bookingId, expiresAtSeconds, secret)}`;
}

/**
 * Checks a token and returns the booking id it grants access to, or `null`
 * when it is malformed, forged or expired. Every failure looks the same to the
 * caller, which answers a uniform `404`.
 *
 * @param token - The raw path segment.
 * @param now - Current time (injectable for tests).
 * @param secret - `resolveBookingLinkSecret(process.env)`.
 */
export function verifyBookingLinkToken(token: string, now: Date, secret: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [bookingId, expiresAtSeconds, signature] = parts;
  if (!UUID_PATTERN.test(bookingId) || !EPOCH_SECONDS_PATTERN.test(expiresAtSeconds) || !SIGNATURE_PATTERN.test(signature)) {
    return null;
  }

  const expected = Buffer.from(sign(bookingId, expiresAtSeconds, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return null;
  }

  if (Number(expiresAtSeconds) * 1000 <= now.getTime()) {
    return null;
  }
  return bookingId.toLowerCase();
}
