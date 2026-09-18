import { WEEKDAYS, type PublicBusinessHours, type Weekday } from "@/types/public";

/**
 * Pure functions computing the Paso 2 time-slot grid from
 * `Tenant.businessHours` + `Service.durationMin` — client-side, since no
 * real-time-availability endpoint exists (root design constraint, see
 * `docs/hitos/08c_fase3_marketing_strategy.md` section 0: "no existe un
 * endpoint de huecos libres en tiempo real"). The grid is always computed
 * against TODAY — there is no date picker in this spec (see `08c`'s
 * "Fast-follow: copy del grid vacío" for why one isn't built here) and no
 * public endpoint takes a date parameter.
 *
 * Deliberately does not account for existing `Booking` rows — the real
 * availability check only happens at submit time (`POST .../bookings`, may
 * return `409 CONFLICT`), by design (see `08c` section 1, "aviso de
 * honestidad" in Paso 2).
 */

/** Minutes between generated slot start times — matches the 30-min cadence
 * shown throughout `08d`'s Paso 2 wireframes (09:00, 09:30, 10:00, ...). */
const SLOT_STEP_MIN = 30;

/** JS `Date#getDay()` (0=Sunday..6=Saturday) to this system's `Weekday` key
 * (`mon`..`sun`), matching `apps/api/src/validation/tenant.rules.ts`'s
 * `WEEKDAYS` ordering. */
const JS_DAY_TO_WEEKDAY: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function weekdayForDate(date: Date): Weekday {
  return JS_DAY_TO_WEEKDAY[date.getDay()];
}

function parseHHmm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

/** Formats a minute-of-day offset back to `HH:mm`, zero-padded. */
export function minutesToHHmm(minutes: number): string {
  const h = Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (minutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

/**
 * Every slot start time (as `"HH:mm"` strings) today at which a service of
 * `durationMin` could start AND finish before today's closing time, that
 * also hasn't already passed (with a small buffer matching the backend's
 * own 5-minute clock tolerance — `apps/api/src/validation/public-booking.rules.ts#CLOCK_TOLERANCE_MS`
 * — so a slot that would be immediately rejected by the server is never
 * offered). Returns `[]` if the business is closed today, or if no slot of
 * this duration fits in whatever window remains open — both legitimate,
 * calmly-handled outcomes (see the "grid vacío" copy in
 * `components/public/time-slot-grid.tsx`), never a thrown error.
 */
export function generateTimeSlots(
  businessHours: PublicBusinessHours,
  durationMin: number,
  now: Date = new Date(),
): string[] {
  const todayKey = weekdayForDate(now);
  const window = businessHours[todayKey];
  if (!window) {
    return [];
  }

  const openMin = parseHHmm(window.open);
  const closeMin = parseHHmm(window.close);
  if (!(closeMin > openMin) || durationMin <= 0) {
    return [];
  }

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const CLOCK_TOLERANCE_MIN = 5;
  const earliestStart = Math.max(openMin, nowMin - CLOCK_TOLERANCE_MIN);

  const firstSlot = Math.ceil(earliestStart / SLOT_STEP_MIN) * SLOT_STEP_MIN;

  const slots: string[] = [];
  for (let start = firstSlot; start + durationMin <= closeMin; start += SLOT_STEP_MIN) {
    slots.push(minutesToHHmm(start));
  }
  return slots;
}

/** Combines a `"HH:mm"` slot with `now`'s date (today) into an ISO 8601
 * `startTime` for `POST .../bookings`. */
export function slotToIsoStartTime(slot: string, now: Date = new Date()): string {
  const [h, m] = slot.split(":").map(Number);
  const date = new Date(now);
  date.setHours(h, m, 0, 0);
  return date.toISOString();
}

/** Re-exported for callers that need the raw weekday order (e.g. tests). */
export { WEEKDAYS };
