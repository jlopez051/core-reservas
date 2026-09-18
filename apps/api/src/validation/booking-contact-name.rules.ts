/**
 * Pure rules for `Booking.contactName` (Hito 9, fix `docs/hitos/09g_fix_booking_name.md`).
 *
 * Background: `User` is unique per `(tenantId, phoneNumber)`, so several
 * bookings made with the same phone number share ONE `User` whose `name` is
 * the first one ever typed. Each `Booking` therefore stores the name typed in
 * ITS OWN form in the nullable `contactName` column. Rows created before the
 * column existed keep `null`, and every consumer resolves the displayed name
 * as `contactName ?? user.name` (see {@link resolveBookingContactName}).
 *
 * Framework-agnostic and side-effect free so it can be unit tested
 * (`npx tsx --test apps/api/src/validation/booking-contact-name.rules.test.ts`).
 */

/**
 * Normalizes a name typed in a form: trims it, and turns `undefined`,
 * `null`, empty or whitespace-only input into `null`.
 *
 * @param raw - the raw value (possibly absent) from a request body.
 * @returns the trimmed name, or `null` when there is nothing usable.
 */
export function normalizeContactName(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Value to persist in `Booking.contactName` on creation: the explicit name
 * the caller sent, or — when none was sent — the chosen `User`'s name, so a
 * booking created by an Operator always carries a snapshot of the name it
 * was booked under.
 *
 * @param explicit - `contactName` from the request body, if any.
 * @param userName - `User.name` of the user the booking is attached to.
 * @returns the normalized name to store (never blank if `userName` is not blank).
 */
export function resolveContactNameForCreate(explicit: string | null | undefined, userName: string): string | null {
  return normalizeContactName(explicit) ?? normalizeContactName(userName);
}

/**
 * Name to DISPLAY (or put in an email) for an existing booking:
 * `contactName ?? user.name`. A blank `contactName` counts as absent.
 *
 * @param booking - anything carrying the booking's nullable `contactName`.
 * @param userName - `User.name` of the booking's user (the legacy fallback).
 * @returns the booking's own name when present, else the user's name.
 */
export function resolveBookingContactName(booking: { contactName: string | null }, userName: string): string {
  return normalizeContactName(booking.contactName) ?? userName;
}
