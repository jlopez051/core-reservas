import type { CalendarView } from "react-big-calendar";
import type { TenantBusinessHours, TenantBusinessHoursWindow, TenantWeekday } from "@/types/tenant";

/**
 * Pure functions that size the dashboard Calendario's Day/Week time grid
 * (Hito 9, `docs/hitos/09f_fix_calendar_range.md`). Before this, the grid was
 * hardcoded to 07:00-21:00, so any booking outside that window was painted
 * overlapping outside the grid.
 *
 * Contract: the visible hour range is (a) the tenant's opening hours over the
 * visible days, or a named default when there are none, and (b) ALWAYS widened
 * to contain every booking (any status) that overlaps a visible day, rounded
 * outward to whole hours. So no booking can ever fall outside the grid.
 *
 * Time zone: every wall-clock computation here uses the browser's local time
 * zone — the same one `react-big-calendar` uses to place events. That is also
 * the zone `Tenant.businessHours` is interpreted in; if the operator's browser
 * is in a different zone than `Tenant.timezone`, only the opening-hours part of
 * the range can be off, and the booking part still holds because bookings are
 * measured in the same zone the grid draws them in.
 */

/**
 * Hour range shown when the tenant has no usable `businessHours` for the
 * visible days (missing, malformed, or closed on every visible day). 07:00-21:00
 * is the range the calendar always used before Hito 9, kept as the neutral
 * fallback. It is only a starting point: bookings outside it still widen it.
 */
export const DEFAULT_CALENDAR_HOURS: Readonly<{ startHour: number; endHour: number }> = {
  startHour: 7,
  endHour: 21,
};

/**
 * Shortest span an event chip is ever DRAWN with in the Day/Week grid. The
 * library's own stylesheet gives `.rbc-day-slot .rbc-event` `min-height: 20px`
 * (verified in `react-big-calendar/lib/css/react-big-calendar.css`), and the
 * calendar renders `step = 30` min per 20px slot at minimum (one 40px hour row),
 * so a chip is never shorter than 30 minutes of grid. A booking shorter than
 * that (or zero-length) is therefore treated as 30 minutes long when sizing the
 * range: otherwise its chip would stick out below the last row of the grid.
 * Keep in sync with `step` in `app/(dashboard)/booking-calendar-view.tsx`.
 */
const MIN_EVENT_VISUAL_MINUTES = 30;

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** JS `Date#getDay()` (0=Sunday..6=Saturday) to `Tenant.businessHours` keys. */
const JS_DAY_TO_WEEKDAY: readonly TenantWeekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** The minimal booking shape this module needs (a structural subset of `BookingDto`). */
export interface CalendarRangeBooking {
  /** ISO 8601 start. */
  startTime: string;
  /** ISO 8601 end. */
  endTime: string;
}

/** Result of {@link computeCalendarRange}. All values are whole hours or minutes-of-day. */
export interface CalendarHourRange {
  /** First visible hour, integer `0..23`. */
  startHour: number;
  /** End of the grid, exclusive, integer `1..24` (`24` = midnight at day end); always `> startHour`. */
  endHour: number;
  /**
   * Minute-of-day (`0..1439`, a multiple of 60) the grid should be scrolled to
   * on first paint: the first booking START of the visible days (else the
   * first overnight tail, else the opening hour). Always within `[startHour * 60, endHour * 60)`.
   */
  scrollToMinutes: number;
}

/**
 * Validates the untrusted `Tenant.businessHours` value (Prisma `Json`, so
 * `unknown` at runtime) and keeps only well-formed days: a weekday key mapped
 * to `{ open: "HH:mm", close: "HH:mm" }`. Malformed days are dropped rather
 * than thrown, so a bad row can never break the dashboard.
 *
 * @param value - The raw `businessHours` value from `GET /api/tenants/:id`.
 * @returns The well-formed subset (possibly empty). `{}` for any non-object input.
 */
export function parseBusinessHours(value: unknown): TenantBusinessHours {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const source = value as Record<string, unknown>;
  const result: TenantBusinessHours = {};
  for (const day of JS_DAY_TO_WEEKDAY) {
    const entry = source[day];
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }
    const { open, close } = entry as Record<string, unknown>;
    if (typeof open === "string" && typeof close === "string" && HHMM_PATTERN.test(open) && HHMM_PATTERN.test(close)) {
      result[day] = { open, close };
    }
  }
  return result;
}

/** `"HH:mm"` to minutes since midnight. Caller guarantees the format. */
function hhmmToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

/**
 * The day(s) whose time grid is visible, as local-midnight `Date`s.
 *
 * @param view - Current calendar view. `"day"` gives one day; `"week"` /
 *   `"work_week"` give the 7 days of the week containing `date` (a superset
 *   of the work week, which is safe: a wider input can only widen the range);
 *   any other view (Month has no time grid) gives `[]`.
 * @param date - The calendar's focused date.
 * @param weekStartsOn - `0` (Sunday) .. `6`, the locale's first weekday
 *   (`es` = 1, Monday), matching `react-big-calendar`'s own week range.
 */
export function getVisibleDays(view: CalendarView, date: Date, weekStartsOn: number): Date[] {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  if (view === "day") {
    return [new Date(y, m, d)];
  }
  if (view === "week" || view === "work_week") {
    const offset = (date.getDay() - weekStartsOn + 7) % 7;
    return Array.from({ length: 7 }, (_, index) => new Date(y, m, d - offset + index));
  }
  return [];
}

/** Local minute-of-day (`0..1439`) of an instant, read from wall-clock fields (DST-safe). */
function minuteOfDay(date: Date): number {
  return date.getHours() * MINUTES_PER_HOUR + date.getMinutes();
}

/**
 * Computes the hour range of the Day/Week grid. Never throws; ignores
 * bookings with unparseable timestamps.
 *
 * Rules:
 * 1. Base range = min opening / max closing over the visible days (rounded
 *    outward to whole hours). A window with `close <= open` (e.g. an overnight
 *    "22:00-02:00") is ignored, same as `lib/business-hours.ts`. No usable
 *    window at all => {@link DEFAULT_CALENDAR_HOURS}.
 * 2. Every booking of ANY status that overlaps a visible day widens the range
 *    to the whole hours containing it.
 * 3. Midnight crossing: a booking is clamped, per visible day, to that day's
 *    `[00:00, 24:00]` — the same split `react-big-calendar` draws when
 *    `showMultiDayTimes` is on (one segment per day). A booking 23:30 -> 00:30
 *    therefore contributes 23:30-24:00 to its first day and 00:00-00:30 to the
 *    next, and a booking ending exactly at 00:00 does not touch the next day.
 *    A segment is always sized as at least {@link MIN_EVENT_VISUAL_MINUTES}
 *    long (the chip's minimum drawn height), so a very short or zero-length
 *    booking cannot poke out below the last row. The one place that rule
 *    cannot help is a segment ending at 24:00 (the grid cannot grow past
 *    midnight): `booking-calendar-view.css` anchors those chips to the
 *    bottom edge instead.
 *
 * @param input.days - Visible days from {@link getVisibleDays}; `[]` (Month) yields the default range.
 * @param input.businessHours - Raw `Tenant.businessHours` (validated by {@link parseBusinessHours}); `null`/`undefined` if unknown.
 * @param input.bookings - EVERY loaded booking (the caller must not pre-filter by status).
 * @returns Integer hour bounds and the initial scroll position.
 */
export function computeCalendarRange(input: {
  days: readonly Date[];
  businessHours: unknown;
  bookings: readonly CalendarRangeBooking[];
}): CalendarHourRange {
  const { days, bookings } = input;
  const hours = parseBusinessHours(input.businessHours);

  // 1. Base range from opening hours over the visible days.
  let openMin = Number.POSITIVE_INFINITY;
  let closeMin = Number.NEGATIVE_INFINITY;
  for (const day of days) {
    const window: TenantBusinessHoursWindow | null | undefined = hours[JS_DAY_TO_WEEKDAY[day.getDay()]];
    if (!window) continue;
    const open = hhmmToMinutes(window.open);
    const close = hhmmToMinutes(window.close);
    if (close <= open) continue;
    openMin = Math.min(openMin, open);
    closeMin = Math.max(closeMin, close);
  }
  let startMin: number;
  let endMin: number;
  if (Number.isFinite(openMin) && Number.isFinite(closeMin)) {
    startMin = Math.floor(openMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
    endMin = Math.ceil(closeMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
  } else {
    startMin = DEFAULT_CALENDAR_HOURS.startHour * MINUTES_PER_HOUR;
    endMin = DEFAULT_CALENDAR_HOURS.endHour * MINUTES_PER_HOUR;
  }
  const openingMin = startMin;

  // 2 + 3. Widen for every booking segment that falls on a visible day.
  // Earliest segment START (booking really begins that day) and, separately,
  // earliest segment of any kind (includes the tail of a booking that began the
  // previous day). Scroll prefers the former; see the scroll rule below.
  let firstStartMin = Number.POSITIVE_INFINITY;
  let firstSegmentMin = Number.POSITIVE_INFINITY;
  const dayBounds = days.map((day) => {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    return { start: start.getTime(), end: end.getTime() };
  });

  for (const booking of bookings) {
    const startMs = new Date(booking.startTime).getTime();
    const rawEndMs = new Date(booking.endTime).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(rawEndMs)) continue;
    const endMs = Math.max(rawEndMs, startMs);

    for (const bound of dayBounds) {
      const overlaps = startMs < bound.end && (endMs > bound.start || startMs >= bound.start);
      if (!overlaps) continue;

      const segmentStartMin = startMs <= bound.start ? 0 : minuteOfDay(new Date(startMs));
      const realEndMin = endMs >= bound.end ? MINUTES_PER_DAY : minuteOfDay(new Date(endMs));
      const segmentEndMin = Math.min(MINUTES_PER_DAY, Math.max(realEndMin, segmentStartMin + MIN_EVENT_VISUAL_MINUTES));

      const lo = Math.floor(segmentStartMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
      const hi = Math.ceil(segmentEndMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
      startMin = Math.min(startMin, lo);
      endMin = Math.max(endMin, Math.min(hi, MINUTES_PER_DAY));
      firstSegmentMin = Math.min(firstSegmentMin, lo);
      if (startMs >= bound.start) firstStartMin = Math.min(firstStartMin, lo);
    }
  }

  // Initial scroll: the first booking that STARTS on a visible day (an overnight
  // tail at 00:00 must not drag a 09-18 business to the top of the grid); if the
  // visible days only hold such tails, the first tail (else it would be scrolled
  // out of view); if there are no bookings at all, the opening hour.
  const preferredMin = Number.isFinite(firstStartMin)
    ? firstStartMin
    : Number.isFinite(firstSegmentMin)
      ? firstSegmentMin
      : openingMin;
  const scrollMin = Math.min(Math.max(preferredMin, startMin), endMin - MINUTES_PER_HOUR);

  return {
    startHour: startMin / MINUTES_PER_HOUR,
    endHour: endMin / MINUTES_PER_HOUR,
    scrollToMinutes: scrollMin,
  };
}

/**
 * Converts a {@link CalendarHourRange} into the `min`/`max`/`scrollToTime`
 * `Date`s `react-big-calendar` expects (only their time-of-day is used; the
 * date part is a fixed placeholder). `endHour === 24` maps to `23:59:59.999`,
 * the library's own default `max` ("end of day") — a `Date` cannot express
 * 24:00 within the same day.
 */
export function toGridBounds(range: CalendarHourRange): { min: Date; max: Date; scrollToTime: Date } {
  return {
    min: new Date(1970, 0, 1, range.startHour, 0, 0, 0),
    max:
      range.endHour >= 24 ? new Date(1970, 0, 1, 23, 59, 59, 999) : new Date(1970, 0, 1, range.endHour, 0, 0, 0),
    scrollToTime: new Date(1970, 0, 1, Math.floor(range.scrollToMinutes / MINUTES_PER_HOUR), 0, 0, 0),
  };
}
