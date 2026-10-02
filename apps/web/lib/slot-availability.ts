import type { BusyInterval } from "@core-reservas/types";
import { slotToIsoStartTime } from "@/lib/business-hours";

/**
 * Hito 22a (finding B6): real availability in the portal. The grid is still built from the bookable hours
 * (`diagnoseSlots`); this removes the slots whose `[start, start + durationMin)` overlaps a busy interval
 * from `GET /api/public/tenants/:slug/availability` (active bookings and time off, merged by the API).
 * Same strict comparison as the server's anti-overlap check, so back-to-back slots stay offered.
 *
 * @param slots - `"HH:mm"` on the tenant's clock for the target day.
 * @param busy - Merged busy intervals of the selected resource.
 * @param durationMin - `Service.durationMin`.
 * @param timeZone - `Tenant.timezone` (valid: slots only exist for a valid zone).
 * @param now - Same `now` the grid used.
 * @param daysAhead - Target day, same meaning as in `generateTimeSlots`.
 */
export function removeBusySlots(
  slots: readonly string[],
  busy: readonly BusyInterval[],
  durationMin: number,
  timeZone: string,
  now: Date,
  daysAhead: number,
): string[] {
  if (busy.length === 0) {
    return [...slots];
  }
  const intervals = busy.map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
  return slots.filter((slot) => {
    const start = Date.parse(slotToIsoStartTime(slot, timeZone, now, daysAhead));
    const end = start + durationMin * 60_000;
    return !intervals.some((i) => i.start < end && i.end > start);
  });
}
