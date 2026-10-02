import { BookingStatus } from "@prisma/client";

/**
 * Pure, framework-agnostic validation rules for the `Booking` domain entity.
 *
 * Shared by the Zod request DTO schema (`src/schemas/booking.schema.ts`,
 * fast-fail HTTP-layer validation) and by `booking.service.ts` (defense in
 * depth: the service enforces the same business rules for any caller, not
 * only HTTP requests that went through Zod first).
 */

/** A booking's time range is valid only if it ends strictly after it
 * starts (zero-length or inverted ranges are rejected). */
export function isEndAfterStart(startTime: Date, endTime: Date): boolean {
  return endTime.getTime() > startTime.getTime();
}

/**
 * The `Booking.status` state machine (Hito 4, founder-approved, firm — do
 * not add/relax transitions without explicit re-approval):
 *
 * ```
 * PENDING   -> CONFIRMED | CANCELLED
 * CONFIRMED -> CANCELLED | COMPLETED | NO_SHOW
 * CANCELLED -> (terminal, no transitions out)
 * COMPLETED -> (terminal, no transitions out)
 * NO_SHOW   -> (terminal, no transitions out)
 * ```
 *
 * `CONFIRMED -> NO_SHOW` added in Hito 20f (CRM Fase 2 A1, approved by the
 * founder on 2026-10-02); it is also time-gated, see `canMarkNoShow`.
 */
const ALLOWED_STATUS_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  [BookingStatus.PENDING]: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  [BookingStatus.CONFIRMED]: [BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.NO_SHOW]: [],
};

/** Statuses that count as "holding" a slot on a `Resource` — used by the
 * anti-overlap check in `booking.repository.ts`/`booking.service.ts`. A
 * `CANCELLED`, `COMPLETED` or `NO_SHOW` booking never blocks a new one. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = [BookingStatus.PENDING, BookingStatus.CONFIRMED];

export function isValidStatusTransition(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * A booking can only be marked `NO_SHOW` once its start time has passed
 * (Hito 20f, A1): before that, the customer can still show up.
 *
 * @param startTime The booking's `startTime`.
 * @param now Reference instant (injected for tests).
 */
export function canMarkNoShow(startTime: Date, now: Date): boolean {
  return startTime.getTime() <= now.getTime();
}
