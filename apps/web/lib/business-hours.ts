import { WEEKDAYS, type PublicBusinessHours } from "@/types/public";
import { getZonedParts, isValidTimeZone, zonedWallTimeToInstant } from "@/lib/zoned-time";

/**
 * Pure functions computing the Paso 2 time-slot grid from
 * `Tenant.businessHours` + `Service.durationMin` — client-side, since no
 * real-time-availability endpoint exists (root design constraint, see
 * `docs/hitos/08c_fase3_marketing_strategy.md` section 0: "no existe un
 * endpoint de huecos libres en tiempo real"). The grid is always computed
 * against TODAY — on the TENANT's wall clock (`Tenant.timezone`, Hito 9 fix
 * `09h`: before it, "today", the weekday and "now" came from the DEVICE's
 * zone, so a customer whose phone was in another zone saw hours that the
 * server, which evaluates `Tenant.businessHours` on `Tenant.timezone`, then
 * rejected) — there is no date picker in this spec (see `08c`'s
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
 * Every slot start time (as `"HH:mm"` strings, on the TENANT's wall clock)
 * today at which a service of `durationMin` could start AND finish before
 * today's closing time, that also hasn't already passed (with a small buffer
 * matching the backend's own 5-minute clock tolerance —
 * `apps/api/src/validation/public-booking.rules.ts#CLOCK_TOLERANCE_MS` — so a
 * slot that would be immediately rejected by the server is never offered).
 * Returns `[]` if the business is closed today, if no slot of this duration
 * fits in whatever window remains open, or if `timeZone` is not a valid IANA
 * name (the server rejects every request for such a tenant, so offering
 * nothing is coherent) — all legitimate, calmly-handled outcomes (see the
 * "grid vacío" copy in `components/public/time-slot-grid.tsx`), never a
 * thrown error.
 *
 * Semantics (mirrored EXACTLY by the server,
 * `apps/api/src/validation/business-hours.rules.ts`): a day that is absent or
 * `null` is closed; a window with `close <= open` is ignored (closed); a
 * tenant with no usable window at all never gets a slot; a slot is offered iff
 * `start >= open` and `start + durationMin <= close`.
 *
 * @param businessHours - `Tenant.businessHours`.
 * @param durationMin - `Service.durationMin`.
 * @param timeZone - `Tenant.timezone` (IANA). Day, weekday and "now" are read on this zone's clock.
 * @param now - Injectable for tests.
 */
export function generateTimeSlots(
  businessHours: PublicBusinessHours,
  durationMin: number,
  timeZone: string,
  now: Date = new Date(),
): string[] {
  if (!isValidTimeZone(timeZone)) {
    return [];
  }
  const local = getZonedParts(now, timeZone);
  const window = businessHours[local.weekday];
  if (!window) {
    return [];
  }

  const openMin = parseHHmm(window.open);
  const closeMin = parseHHmm(window.close);
  if (!(closeMin > openMin) || durationMin <= 0) {
    return [];
  }

  const nowMin = local.minuteOfDay;
  const CLOCK_TOLERANCE_MIN = 5;
  const earliestStart = Math.max(openMin, nowMin - CLOCK_TOLERANCE_MIN);

  const firstSlot = Math.ceil(earliestStart / SLOT_STEP_MIN) * SLOT_STEP_MIN;

  const slots: string[] = [];
  for (let start = firstSlot; start + durationMin <= closeMin; start += SLOT_STEP_MIN) {
    slots.push(minutesToHHmm(start));
  }
  return slots;
}

/**
 * Why a service has no bookable slot today (Hito 12 M5, `10b` H2/S5). The
 * portal only offers TODAY, so an empty grid has three different real causes
 * that need three different messages (the old single "No hay horarios
 * suficientes..." was wrong for two of them):
 *
 * - `closed`   - the business does not open today (day absent/`null`, an unusable
 *                `close <= open` window, no hours at all, or an unknown zone).
 * - `pastLast` - it opens today but the last possible start has already passed
 *                (nothing of ANY duration can start any more).
 * - `noFit`    - time remains (or the window is just too short for a start) but
 *                THIS service does not fit: a shorter one might.
 */
export type TodayStatus = "open" | "closed" | "pastLast";

/** Diagnosis of today's grid for one service: the slots, or the cause of having none. */
export type SlotDiagnosis = { kind: "ok"; slots: string[] } | { kind: "closed" } | { kind: "pastLast" } | { kind: "noFit" };

/**
 * Duration-independent status of TODAY on the tenant's clock: is the business
 * closed, is everything already past, or can a start still happen? (`open` does
 * NOT promise a given service fits - see {@link diagnoseSlots}). Uses the same
 * 30-minute cadence and 5-minute clock tolerance as {@link generateTimeSlots}.
 *
 * @param now - Injectable for tests.
 */
export function getTodayStatus(businessHours: PublicBusinessHours, timeZone: string, now: Date = new Date()): TodayStatus {
  if (!isValidTimeZone(timeZone)) {
    return "closed";
  }
  const local = getZonedParts(now, timeZone);
  const window = businessHours[local.weekday];
  if (!window) {
    return "closed";
  }
  const openMin = parseHHmm(window.open);
  const closeMin = parseHHmm(window.close);
  if (!(closeMin > openMin)) {
    return "closed";
  }
  const CLOCK_TOLERANCE_MIN = 5;
  const earliestStart = local.minuteOfDay - CLOCK_TOLERANCE_MIN;
  const firstSlot = Math.ceil(Math.max(openMin, earliestStart) / SLOT_STEP_MIN) * SLOT_STEP_MIN;
  // "Past" only when the CLOCK is what pushed the first start to/after closing;
  // a window that is merely too short for any 30-minute-aligned start (e.g.
  // 23:45-23:59) is not "the last hour already passed".
  return firstSlot >= closeMin && earliestStart > openMin ? "pastLast" : "open";
}

/**
 * Slots for `durationMin` today, or WHY there are none ({@link SlotDiagnosis}).
 * `kind: "ok"` always carries a non-empty `slots` list.
 */
export function diagnoseSlots(
  businessHours: PublicBusinessHours,
  durationMin: number,
  timeZone: string,
  now: Date = new Date(),
): SlotDiagnosis {
  const status = getTodayStatus(businessHours, timeZone, now);
  if (status !== "open") {
    return { kind: status };
  }
  const slots = generateTimeSlots(businessHours, durationMin, timeZone, now);
  return slots.length > 0 ? { kind: "ok", slots } : { kind: "noFit" };
}

/**
 * Combines a tenant-wall-clock `"HH:mm"` slot with TODAY'S date on that same
 * clock into the ISO 8601 `startTime` for `POST .../bookings`. DST-aware
 * (see `lib/zoned-time.ts#zonedWallTimeToInstant`).
 *
 * @param timeZone - `Tenant.timezone`; must be valid (a slot can only exist for a valid one, see {@link generateTimeSlots}).
 * @throws RangeError if `timeZone` is not a valid IANA name.
 */
export function slotToIsoStartTime(slot: string, timeZone: string, now: Date = new Date()): string {
  const today = getZonedParts(now, timeZone);
  return zonedWallTimeToInstant(today.year, today.month, today.day, parseHHmm(slot), timeZone).toISOString();
}

/** Re-exported for callers that need the raw weekday order (e.g. tests). */
export { WEEKDAYS };
