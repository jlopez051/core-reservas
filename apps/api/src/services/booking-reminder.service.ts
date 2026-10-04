import { bookingRepository } from "../repositories/booking.repository";
import { isReminderDue, reminderStartRange } from "../validation/booking-reminder.rules";
import { notificationService } from "./notification.service";

/** How often the reminder job looks for due bookings. */
export const REMINDER_TICK_MS = 10 * 60 * 1000;
/** Max bookings handled per tick; the rest wait for the next one. */
const REMINDER_BATCH = 200;

/** Counts of one tick, for the log line (no ids, no PII). */
export interface ReminderTickResult {
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Day-before reminders (Hito 26c, migration approved by the founder on
 * 2026-10-04). Each tick picks `CONFIRMED` bookings without a reminder whose
 * start is 24.5–30 h ahead (`validation/booking-reminder.rules.ts`), claims
 * each one atomically (`bookingRepository.claimReminder`, so a second API
 * process never sends it twice) and sends the email. A failed send is not
 * retried: the claim stays, and the CRM shows it as `FAILED`.
 */
export const bookingReminderService = {
  /**
   * Runs one pass at `now`.
   *
   * @param now - Current time (injectable for tests).
   * @returns How many reminders were sent, failed or skipped (no email on file).
   */
  async runTick(now: Date = new Date()): Promise<ReminderTickResult> {
    const { from, to } = reminderStartRange(now);
    const candidates = await bookingRepository.findReminderCandidates(from, to, REMINDER_BATCH);
    const result: ReminderTickResult = { sent: 0, failed: 0, skipped: 0 };

    for (const booking of candidates) {
      if (!isReminderDue(booking.startTime, booking.createdAt, now)) continue;
      if (!(await bookingRepository.claimReminder(booking.tenantId, booking.id, now))) continue;
      const outcome = await notificationService.sendBookingReminder({
        tenantId: booking.tenantId,
        bookingId: booking.id,
        userId: booking.userId,
        contactName: booking.contactName,
        serviceId: booking.serviceId,
        resourceId: booking.resourceId,
        startTime: booking.startTime,
      });
      if (outcome === "SENT") result.sent += 1;
      else if (outcome === "FAILED") result.failed += 1;
      else result.skipped += 1;
    }
    return result;
  },
};

/**
 * Starts the in-process job (called once from `server.ts`). Runs a first tick
 * right away, then every {@link REMINDER_TICK_MS}; a tick never overlaps the
 * previous one. The timer is `unref`'d so it never keeps the process alive.
 *
 * @returns A function that stops the job.
 */
export function startBookingReminderJob(intervalMs: number = REMINDER_TICK_MS): () => void {
  let running = false;
  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const { sent, failed, skipped } = await bookingReminderService.runTick();
      if (sent + failed + skipped > 0) {
        console.log(`[reminders] sent=${sent} failed=${failed} skipped=${skipped}`);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(`[reminders] tick failed: ${reason}`);
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
