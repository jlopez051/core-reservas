import { BookingStatus } from "@prisma/client";

/**
 * When a customer may cancel their own booking from the link (Hito 22a).
 * Pure; shared by the read endpoint (to show or hide the button) and the
 * cancel endpoint (to enforce it).
 */

/** Minimum notice, in hours, for a customer cancellation. Default agreed with the founder (2026-10-02). */
export const CUSTOMER_CANCEL_MIN_NOTICE_HOURS = 24;

export type CustomerCancelCheck =
  | { allowed: true; deadline: Date }
  | { allowed: false; reason: "NOT_ACTIVE" | "TOO_LATE"; deadline: Date };

/** Last moment the customer can cancel a booking that starts at `startTime`. */
export function customerCancelDeadline(startTime: Date): Date {
  return new Date(startTime.getTime() - CUSTOMER_CANCEL_MIN_NOTICE_HOURS * 60 * 60 * 1000);
}

/**
 * @param status - Current `Booking.status`.
 * @param startTime - `Booking.startTime`.
 * @param now - Current time.
 * @returns `allowed` only for `PENDING`/`CONFIRMED` bookings before the deadline.
 */
export function checkCustomerCancel(status: BookingStatus, startTime: Date, now: Date): CustomerCancelCheck {
  const deadline = customerCancelDeadline(startTime);
  if (status !== BookingStatus.PENDING && status !== BookingStatus.CONFIRMED) {
    return { allowed: false, reason: "NOT_ACTIVE", deadline };
  }
  if (now.getTime() > deadline.getTime()) {
    return { allowed: false, reason: "TOO_LATE", deadline };
  }
  return { allowed: true, deadline };
}
