import { WEEKDAYS, type PublicBusinessHours, type Weekday } from "@/types/public";
import { getZonedParts, isValidTimeZone, zonedWallTimeToInstant } from "@/lib/zoned-time";

/**
 * Pure functions computing the Paso 2 time-slot grid from
 * `Tenant.businessHours` + `Service.durationMin` — client-side, since no
 * real-time-availability endpoint exists (root design constraint, see
 * `docs/hitos/08c_fase3_marketing_strategy.md` section 0: "no existe un
 * endpoint de huecos libres en tiempo real"; reaffirmed for a date RANGE by
 * `docs/hitos/13a_appsec_review_consolidada.md` finding M6-1: sondear el
 * `POST` real crearía `Booking`s `PENDING` reales, y un endpoint de lectura
 * nuevo sería un endpoint público nuevo sin aprobar). The grid is computed
 * against a TARGET day — on the TENANT's wall clock (`Tenant.timezone`,
 * Hito 9 fix `09h`: before it, "today", the weekday and "now" came from the
 * DEVICE's zone, so a customer whose phone was in another zone saw hours
 * that the server, which evaluates `Tenant.businessHours` on
 * `Tenant.timezone`, then rejected).
 *
 * Hito 13 M6 adds an OPTIONAL `daysAhead` parameter (default `0` = today) so
 * every existing caller keeps working unchanged. `daysAhead` is a whole
 * number of TENANT-calendar days from "now" (`1` = tomorrow on the tenant's
 * clock, mirroring `apps/api/src/validation/booking-advance.rules.ts`'s own
 * day-count semantics — MANTENER EN SINCRONÍA, see `lib/public-advance.ts`,
 * which reproduces that rule's day arithmetic to compute the selectable
 * range). For any `daysAhead > 0` the 5-minute clock tolerance that trims
 * "already passed" slots on TODAY does not apply (a future day has no slot
 * that has "already passed" relative to `now`) — this mirrors
 * `business-hours.rules.ts`'s own start/end check, which is clock-tolerance
 * ONLY for same-day requests.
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

/** A plain Gregorian calendar date, deliberately zone-less: once year/month/day are fixed, neither the
 * weekday nor "how many whole days from another date" depend on any timezone (Hito 13 M6). */
export interface CalendarDate {
  year: number;
  /** `1..12`. */
  month: number;
  /** `1..31`. */
  day: number;
}

const MS_PER_DAY = 86_400_000;

/**
 * `year`/`month`/`day` as a day count since the epoch (UTC-midnight based) — the SAME technique
 * `apps/api/src/validation/booking-advance.rules.ts#localDayNumber` uses server-side (MANTENER EN
 * SINCRONÍA). Used only as a neutral integer to add/subtract whole days; never compared to a real instant.
 */
export function calendarDayNumber(date: CalendarDate): number {
  return Math.floor(Date.UTC(date.year, date.month - 1, date.day) / MS_PER_DAY);
}

/** Inverse of {@link calendarDayNumber}. */
export function dayNumberToCalendarDate(dayNumber: number): CalendarDate {
  const asUtcMidnight = new Date(dayNumber * MS_PER_DAY);
  return { year: asUtcMidnight.getUTCFullYear(), month: asUtcMidnight.getUTCMonth() + 1, day: asUtcMidnight.getUTCDate() };
}

/** `YYYY-MM-DD`, the exact format `<input type="date">` reads/writes. */
export function formatCalendarDate(date: CalendarDate): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

const WEEKDAY_BY_UTC_DAY: readonly Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** The weekday of a plain calendar date — independent of timezone (a Gregorian date has exactly one weekday). */
function weekdayOfCalendarDate(date: CalendarDate): Weekday {
  return WEEKDAY_BY_UTC_DAY[new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()];
}

/**
 * The calendar date `daysAhead` TENANT-calendar days from `now` (`0` = "today" on the tenant's clock),
 * plus its weekday. `daysAhead` may be negative (unused today, kept general).
 */
function resolveTargetDate(now: Date, timeZone: string, daysAhead: number): CalendarDate & { weekday: Weekday } {
  const local = getZonedParts(now, timeZone);
  const todayNumber = calendarDayNumber({ year: local.year, month: local.month, day: local.day });
  const target = dayNumberToCalendarDate(todayNumber + daysAhead);
  return { ...target, weekday: weekdayOfCalendarDate(target) };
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
 * @param daysAhead - Hito 13 M6. Whole TENANT-calendar days from `now`; `0` (default) = today, keeping
 *   every pre-M6 caller unchanged. For `daysAhead > 0` the 5-minute clock tolerance for "already passed"
 *   slots does not apply (a future day has nothing that has "already passed").
 */
export function generateTimeSlots(
  businessHours: PublicBusinessHours,
  durationMin: number,
  timeZone: string,
  now: Date = new Date(),
  daysAhead = 0,
): string[] {
  if (!isValidTimeZone(timeZone)) {
    return [];
  }
  const target = resolveTargetDate(now, timeZone, daysAhead);
  const window = businessHours[target.weekday];
  if (!window) {
    return [];
  }

  const openMin = parseHHmm(window.open);
  const closeMin = parseHHmm(window.close);
  if (!(closeMin > openMin) || durationMin <= 0) {
    return [];
  }

  let earliestStart = openMin;
  if (daysAhead === 0) {
    const nowMin = getZonedParts(now, timeZone).minuteOfDay;
    const CLOCK_TOLERANCE_MIN = 5;
    earliestStart = Math.max(openMin, nowMin - CLOCK_TOLERANCE_MIN);
  }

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
 * Duration-independent status of a TARGET day on the tenant's clock: is the business closed, is
 * everything already past (only possible for `daysAhead === 0`, i.e. today), or can a start still
 * happen? (`open` does NOT promise a given service fits - see {@link diagnoseSlots}). Uses the same
 * 30-minute cadence and 5-minute clock tolerance as {@link generateTimeSlots}.
 *
 * @param now - Injectable for tests.
 * @param daysAhead - Hito 13 M6, see {@link generateTimeSlots}. Default `0` = today.
 */
export function getTodayStatus(businessHours: PublicBusinessHours, timeZone: string, now: Date = new Date(), daysAhead = 0): TodayStatus {
  if (!isValidTimeZone(timeZone)) {
    return "closed";
  }
  const target = resolveTargetDate(now, timeZone, daysAhead);
  const window = businessHours[target.weekday];
  if (!window) {
    return "closed";
  }
  const openMin = parseHHmm(window.open);
  const closeMin = parseHHmm(window.close);
  if (!(closeMin > openMin)) {
    return "closed";
  }
  // A future day cannot be "pastLast" relative to `now` - only today's own clock can push the first
  // possible start to/after closing.
  if (daysAhead !== 0) {
    return "open";
  }
  const nowMinuteOfDay = getZonedParts(now, timeZone).minuteOfDay;
  const CLOCK_TOLERANCE_MIN = 5;
  const earliestStart = nowMinuteOfDay - CLOCK_TOLERANCE_MIN;
  const firstSlot = Math.ceil(Math.max(openMin, earliestStart) / SLOT_STEP_MIN) * SLOT_STEP_MIN;
  // "Past" only when the CLOCK is what pushed the first start to/after closing;
  // a window that is merely too short for any 30-minute-aligned start (e.g.
  // 23:45-23:59) is not "the last hour already passed".
  return firstSlot >= closeMin && earliestStart > openMin ? "pastLast" : "open";
}

/**
 * Slots for `durationMin` on a target day, or WHY there are none ({@link SlotDiagnosis}).
 * `kind: "ok"` always carries a non-empty `slots` list.
 *
 * @param daysAhead - Hito 13 M6, see {@link generateTimeSlots}. Default `0` = today.
 */
export function diagnoseSlots(
  businessHours: PublicBusinessHours,
  durationMin: number,
  timeZone: string,
  now: Date = new Date(),
  daysAhead = 0,
): SlotDiagnosis {
  const status = getTodayStatus(businessHours, timeZone, now, daysAhead);
  if (status !== "open") {
    return { kind: status };
  }
  const slots = generateTimeSlots(businessHours, durationMin, timeZone, now, daysAhead);
  return slots.length > 0 ? { kind: "ok", slots } : { kind: "noFit" };
}

/**
 * Combines a tenant-wall-clock `"HH:mm"` slot with the TARGET day's date on that same clock into the
 * ISO 8601 `startTime` for `POST .../bookings`. DST-aware (see `lib/zoned-time.ts#zonedWallTimeToInstant`).
 *
 * @param timeZone - `Tenant.timezone`; must be valid (a slot can only exist for a valid one, see {@link generateTimeSlots}).
 * @param daysAhead - Hito 13 M6, see {@link generateTimeSlots}. Default `0` = today.
 * @throws RangeError if `timeZone` is not a valid IANA name.
 */
export function slotToIsoStartTime(slot: string, timeZone: string, now: Date = new Date(), daysAhead = 0): string {
  const target = resolveTargetDate(now, timeZone, daysAhead);
  return zonedWallTimeToInstant(target.year, target.month, target.day, parseHHmm(slot), timeZone).toISOString();
}

/**
 * Hito 22a. The TARGET day (`daysAhead` tenant-calendar days from `now`) as `YYYY-MM-DD` on the tenant's clock:
 * the `date` the availability endpoint expects. Same day arithmetic as the slot grid.
 */
export function targetDateString(now: Date, timeZone: string, daysAhead: number): string {
  return formatCalendarDate(resolveTargetDate(now, timeZone, daysAhead));
}

/** Re-exported for callers that need the raw weekday order (e.g. tests). */
export { WEEKDAYS };
