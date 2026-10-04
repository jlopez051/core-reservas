/**
 * When the day-before reminder of a confirmed booking is sent (Hito 26c).
 * Pure; used by `services/booking-reminder.service.ts`.
 *
 * The reminder goes out between 30 h and 24.5 h before the start, so it
 * arrives while the customer can still cancel from their link (the link
 * closes 24 h before, `customer-cancel.rules.ts`). Bookings made less than
 * 48 h ahead get no reminder: their confirmation email is recent enough.
 */

const HOUR_MS = 60 * 60 * 1000;

/** Earliest point of the window, in hours before the start. */
export const REMINDER_WINDOW_OPENS_HOURS = 30;
/** Latest point of the window, in hours before the start (just before the cancel deadline). */
export const REMINDER_WINDOW_CLOSES_HOURS = 24.5;
/** Minimum time between booking and start for a reminder to make sense. */
export const REMINDER_MIN_LEAD_HOURS = 48;

/** Start times whose reminder is due at `now`: `(from, to]`. */
export function reminderStartRange(now: Date): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() + REMINDER_WINDOW_CLOSES_HOURS * HOUR_MS),
    to: new Date(now.getTime() + REMINDER_WINDOW_OPENS_HOURS * HOUR_MS),
  };
}

/**
 * Whether a confirmed booking with no reminder yet should get one at `now`.
 *
 * @param startTime - `Booking.startTime`.
 * @param createdAt - `Booking.createdAt`.
 * @param now - Current time.
 */
export function isReminderDue(startTime: Date, createdAt: Date, now: Date): boolean {
  const { from, to } = reminderStartRange(now);
  const inWindow = startTime.getTime() > from.getTime() && startTime.getTime() <= to.getTime();
  const bookedFarEnoughAhead = startTime.getTime() - createdAt.getTime() >= REMINDER_MIN_LEAD_HOURS * HOUR_MS;
  return inWindow && bookedFarEnoughAhead;
}
