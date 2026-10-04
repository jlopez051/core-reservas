import { BookingStatus } from "@prisma/client";
import { ACTIVE_BOOKING_STATUSES } from "./booking.rules";
import { isNotBeforeClockTolerance } from "./public-booking.rules";

/**
 * Pure rules for moving a booking to another time (Hito 26d, gate 4.4
 * approved by the founder on 2026-10-04). Shared by the panel
 * (`PATCH /api/bookings/:id/time`) and the customer's booking link
 * (`POST /api/public/bookings/:token/reschedule`); the availability checks
 * (overlaps, time off, hours) live in `booking.service.ts#moveBooking`.
 */

export type RescheduleBlockReason = "NOT_ACTIVE" | "SAME_TIME" | "IN_PAST";

export type RescheduleCheck = { allowed: true } | { allowed: false; reason: RescheduleBlockReason };

/**
 * @param status - Current `Booking.status`; only `PENDING`/`CONFIRMED` can move.
 * @param currentStart - Current `Booking.startTime`.
 * @param newStart - Requested start time.
 * @param now - Current time.
 * @returns `allowed`, or why not: not active, the same time, or a time already
 *   past (same 5 min clock tolerance as a new public booking).
 */
export function checkReschedule(status: BookingStatus, currentStart: Date, newStart: Date, now: Date): RescheduleCheck {
  if (!ACTIVE_BOOKING_STATUSES.includes(status)) {
    return { allowed: false, reason: "NOT_ACTIVE" };
  }
  if (newStart.getTime() === currentStart.getTime()) {
    return { allowed: false, reason: "SAME_TIME" };
  }
  if (!isNotBeforeClockTolerance(newStart, now)) {
    return { allowed: false, reason: "IN_PAST" };
  }
  return { allowed: true };
}

/** End of the moved booking: it keeps its current duration (the service's duration may have changed since). */
export function rescheduledEndTime(currentStart: Date, currentEnd: Date, newStart: Date): Date {
  return new Date(newStart.getTime() + (currentEnd.getTime() - currentStart.getTime()));
}

/**
 * Status after the move. A change made by the customer goes back to
 * `PENDING` so the business confirms the new time; a change made by the
 * business keeps the status it had.
 */
export function rescheduledStatus(current: BookingStatus, byCustomer: boolean): BookingStatus {
  return byCustomer ? BookingStatus.PENDING : current;
}
