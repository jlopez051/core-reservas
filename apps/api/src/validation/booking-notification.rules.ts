import { BookingStatus } from "@prisma/client";

/**
 * Pure predicates for the customer-facing status-update email triggers used
 * by `booking.service.ts#updateBookingStatus`. Extracted so the
 * founder-approved trigger matrix can be unit-tested without touching
 * Postgres/Resend — same "pure rule + tests" pattern as
 * `booking.rules.ts#isValidStatusTransition`. Does NOT change
 * `booking.rules.ts`'s transition table (Hito 4, firm) — these functions
 * only decide whether a NOTIFICATION fires for a transition that the state
 * machine already allowed; they never allow/deny a transition themselves.
 *
 * Both predicates receive `expectedStatus` as the REAL status the
 * compare-and-swap in `booking.service.ts` just proved the booking had
 * immediately before this write (never the raw, unchecked client-sent
 * value) — see the class-level doc comment on `updateBookingStatus`.
 */

/**
 * `PENDING -> CONFIRMED` or `PENDING -> CANCELLED` (Hito 9, Fase A,
 * founder approval 2026-09-18, point 3): the original notification scope —
 * the end customer learns whether their still-pending request was accepted
 * or not.
 */
export function isPendingResolutionNotification(
  expectedStatus: BookingStatus,
  status: BookingStatus,
): status is Extract<BookingStatus, "CONFIRMED" | "CANCELLED"> {
  return (
    expectedStatus === BookingStatus.PENDING &&
    (status === BookingStatus.CONFIRMED || status === BookingStatus.CANCELLED)
  );
}

/**
 * `CONFIRMED -> CANCELLED` (Hito 13, `docs/hitos/13d_noshow_notification.md`,
 * founder-approved scope extension, 2026-09-28): the business cancels a
 * booking that was ALREADY confirmed. Before this, the end customer kept a
 * false "Confirmado" belief and could show up for nothing — a real no-show
 * risk. Deliberately narrower than "any transition into CANCELLED": does
 * NOT cover `PENDING -> CANCELLED` (already handled by
 * {@link isPendingResolutionNotification}) and does not fire for
 * `CONFIRMED -> COMPLETED`.
 */
export function isConfirmedCancellationNotification(expectedStatus: BookingStatus, status: BookingStatus): boolean {
  return expectedStatus === BookingStatus.CONFIRMED && status === BookingStatus.CANCELLED;
}
