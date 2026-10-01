/**
 * Pure, framework-agnostic rule: does a booking interval `[start, end)` fall
 * INSIDE a tenant's opening hours (`Tenant.businessHours`), evaluated on the
 * wall clock of `Tenant.timezone` (Hito 9, `docs/hitos/09h_fix_business_hours.md`).
 *
 * Used ONLY by the PUBLIC portal write path
 * (`services/public-booking.service.ts`). The internal Operator-facing
 * `POST /api/bookings` deliberately never calls it: Operators may book outside
 * opening hours (the dashboard only warns before creating). Same "public trust
 * boundary is stricter than the internal one" split as
 * `validation/public-booking.rules.ts`.
 *
 * Uses `Intl` only (no dependencies). Semantics are a deliberate, exact mirror
 * of `apps/web/lib/business-hours.ts` (the portal's slot grid), so the server
 * rejects precisely what the portal no longer offers:
 *
 * - `businessHours` absent / `null` / not an object / with NO usable window on
 *   any day  ->  {@link OutsideHoursReason} `NO_BUSINESS_HOURS`: nothing is ever
 *   "inside". (The portal grid is empty for such a tenant, so this is coherent:
 *   a tenant with no schedule configured cannot receive public bookings.)
 * - A weekday that is absent, `null`, malformed, or whose window has
 *   `close <= open` (e.g. an overnight `"22:00"-"02:00"`, which the portal also
 *   ignores)  ->  `CLOSED_DAY`.
 * - Otherwise the booking is inside iff `start >= open` AND `end <= close`
 *   (closing time is INCLUSIVE for the END, exactly like the portal's
 *   `start + duration <= close`; opening time is inclusive for the START), both
 *   read on the tenant's local wall clock, and both on the SAME local date.
 *   A booking that ends on a different local date than it starts (crosses local
 *   midnight) is rejected (`CROSSES_MIDNIGHT`), even if a window could in theory
 *   contain it: windows are single-day (`"HH:mm"`, max `23:59`).
 * - Days are chosen by the local weekday of `start` in `Tenant.timezone`.
 *
 * DST: each instant is converted to its wall-clock reading in the zone by
 * `Intl`, so a 09:00-18:00 window means 09:00-18:00 local on both sides of a
 * clock change, and the day of the change is handled correctly (verified in
 * `business-hours.rules.test.ts`). In a repeated (fall-back) hour the two
 * instants that show the same wall time are both judged by what the wall
 * clock shows, which is what the customer and the business see; in a skipped
 * (spring-forward) hour no instant exists, so nothing can fall in it.
 */

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** Weekday keys of `Tenant.businessHours` (`mon`..`sun`). */
export type Weekday = (typeof WEEKDAYS)[number];

/** One day's opening window, `"HH:mm"` 24h strings in the tenant's wall clock. */
export interface BusinessHoursWindow {
  open: string;
  close: string;
}

/** Why an interval is not inside the opening hours. */
export type OutsideHoursReason =
  | "NO_BUSINESS_HOURS"
  | "CLOSED_DAY"
  | "CROSSES_MIDNIGHT"
  | "BEFORE_OPENING"
  | "AFTER_CLOSING"
  | "INVALID_INTERVAL"
  | "INVALID_TIMEZONE";

/** Result of {@link checkWithinBusinessHours}. */
export type BusinessHoursCheck =
  | { within: true }
  | {
      within: false;
      reason: OutsideHoursReason;
      /** Local weekday of `start` in the tenant zone (when it could be computed). */
      weekday?: Weekday;
      /** That day's window (only for `BEFORE_OPENING` / `AFTER_CLOSING` / `CROSSES_MIDNIGHT`). */
      window?: BusinessHoursWindow;
    };

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const MINUTES_PER_HOUR = 60;

/** `"HH:mm"` to minutes since local midnight, or `null` if malformed. */
function parseHHmm(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }
  const match = HHMM_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
}

/** A validated window with its minute-of-day bounds. */
export interface ParsedWindow {
  window: BusinessHoursWindow;
  openMin: number;
  closeMin: number;
}

/**
 * Reads one weekday of the untrusted `Tenant.businessHours` JSON. Returns
 * `null` when the day is absent/`null`/malformed or is not a forward window
 * (`close <= open`) — all of which the portal treats as "closed".
 */
export function readWindow(businessHours: unknown, weekday: Weekday): ParsedWindow | null {
  if (typeof businessHours !== "object" || businessHours === null || Array.isArray(businessHours)) {
    return null;
  }
  const entry = (businessHours as Record<string, unknown>)[weekday];
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return null;
  }
  const { open, close } = entry as Record<string, unknown>;
  const openMin = parseHHmm(open);
  const closeMin = parseHHmm(close);
  if (openMin === null || closeMin === null || closeMin <= openMin) {
    return null;
  }
  return { window: { open: open as string, close: close as string }, openMin, closeMin };
}

/** What the wall clock of a zone shows for one instant. */
export interface LocalParts {
  /** `yyyymmdd` as a number: equal iff same local calendar date. */
  dateKey: number;
  weekday: Weekday;
  /** Minutes since local midnight, `0..1439`. */
  minuteOfDay: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Cached `Intl.DateTimeFormat` for a zone; throws `RangeError` for an unknown IANA name. */
function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/** Wall-clock reading of `instant` in `timeZone`. Throws `RangeError` for an invalid zone. */
export function getLocalParts(instant: Date, timeZone: string): LocalParts {
  const values: Record<string, string> = {};
  for (const part of getFormatter(timeZone).formatToParts(instant)) {
    values[part.type] = part.value;
  }
  const weekday = values.weekday.slice(0, 3).toLowerCase() as Weekday;
  // `h23` yields 0..23; `% 24` only guards engines that still emit "24" at midnight.
  const hour = Number(values.hour) % 24;
  return {
    dateKey: Number(values.year) * 10_000 + Number(values.month) * 100 + Number(values.day),
    weekday,
    minuteOfDay: hour * MINUTES_PER_HOUR + Number(values.minute),
  };
}

/**
 * Decides whether `[start, end)` lies inside the tenant's opening hours.
 * Never throws: every unusable input maps to a `within: false` result
 * (fail closed) so the caller can reject without a try/catch.
 *
 * @param businessHours - Raw `Tenant.businessHours` (Prisma `Json`, so untrusted `unknown`).
 * @param timeZone - `Tenant.timezone`, an IANA name (free text in the DB, so it may be invalid).
 * @param start - Booking start instant.
 * @param end - Booking end instant (exclusive); must be after `start`.
 * @returns `{ within: true }`, or `{ within: false, reason, ... }`.
 */
export function checkWithinBusinessHours(
  businessHours: unknown,
  timeZone: string,
  start: Date,
  end: Date,
): BusinessHoursCheck {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return { within: false, reason: "INVALID_INTERVAL" };
  }

  let startParts: LocalParts;
  let endParts: LocalParts;
  try {
    startParts = getLocalParts(start, timeZone);
    endParts = getLocalParts(end, timeZone);
  } catch (error) {
    if (error instanceof RangeError) {
      return { within: false, reason: "INVALID_TIMEZONE" };
    }
    throw error;
  }

  if (!WEEKDAYS.some((day) => readWindow(businessHours, day) !== null)) {
    return { within: false, reason: "NO_BUSINESS_HOURS", weekday: startParts.weekday };
  }

  const parsed = readWindow(businessHours, startParts.weekday);
  if (!parsed) {
    return { within: false, reason: "CLOSED_DAY", weekday: startParts.weekday };
  }

  if (endParts.dateKey !== startParts.dateKey) {
    return { within: false, reason: "CROSSES_MIDNIGHT", weekday: startParts.weekday, window: parsed.window };
  }
  if (startParts.minuteOfDay < parsed.openMin) {
    return { within: false, reason: "BEFORE_OPENING", weekday: startParts.weekday, window: parsed.window };
  }
  if (endParts.minuteOfDay > parsed.closeMin) {
    return { within: false, reason: "AFTER_CLOSING", weekday: startParts.weekday, window: parsed.window };
  }
  return { within: true };
}
