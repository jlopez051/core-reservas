import { parseBusinessHours } from "@/lib/calendar-range";
import type { BookingDto, BookingStatus } from "@/types/booking";
import type { TenantWeekday } from "@/types/tenant";

/**
 * Pure helpers behind the per-Mood "day overview" of the dashboard home (Hito 20a). Same time model as the
 * rest of the dashboard (Agenda, Calendario, `lib/calendar-range.ts`): dates are read in the BROWSER's zone.
 */

const JS_DAY_TO_WEEKDAY: readonly TenantWeekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Bookings of one day grouped by their CURRENT status, each list sorted by start time. */
export type BookingsByStatus = Record<BookingStatus, BookingDto[]>;

/**
 * @param bookings bookings of ONE day (already filtered by date)
 * @returns one list per status, each in chronological order
 */
export function groupBookingsByStatus(bookings: readonly BookingDto[]): BookingsByStatus {
  const groups: BookingsByStatus = { PENDING: [], CONFIRMED: [], COMPLETED: [], CANCELLED: [], NO_SHOW: [] };
  for (const booking of [...bookings].sort(byStart)) {
    groups[booking.status].push(booking);
  }
  return groups;
}

/**
 * Opening window of `date` from the untrusted `Tenant.businessHours`.
 *
 * @returns `{ open, close }` as `"HH:mm"`, or `null` when the day is closed or the hours are unknown
 */
export function getOpeningWindow(businessHours: unknown, date: Date): { open: string; close: string } | null {
  const window = parseBusinessHours(businessHours)[JS_DAY_TO_WEEKDAY[date.getDay()]];
  return window ?? null;
}

/** One booking placed on the horizontal day timeline, as percentages of the visible range. */
export interface TimelineBlock {
  booking: BookingDto;
  leftPct: number;
  widthPct: number;
}

/**
 * Places the day's bookings (cancelled ones excluded: they no longer occupy time) on a timeline that spans
 * `[startHour, endHour)` of `date`, clipping anything that runs past either edge.
 *
 * @param bookings bookings of the day
 * @param date the day shown (its local midnight is the reference)
 * @param startHour first visible hour (from `computeCalendarRange`)
 * @param endHour exclusive last hour (from `computeCalendarRange`)
 * @returns blocks keyed by `resourceId`
 */
export function layoutTimeline(
  bookings: readonly BookingDto[],
  date: Date,
  startHour: number,
  endHour: number,
): Map<string, TimelineBlock[]> {
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const rangeStart = dayStart + startHour * 3_600_000;
  const rangeEnd = dayStart + endHour * 3_600_000;
  const span = rangeEnd - rangeStart;
  const lanes = new Map<string, TimelineBlock[]>();
  for (const booking of [...bookings].sort(byStart)) {
    if (booking.status === "CANCELLED") continue;
    const start = Math.max(new Date(booking.startTime).getTime(), rangeStart);
    const end = Math.min(new Date(booking.endTime).getTime(), rangeEnd);
    if (end <= start) continue;
    const block: TimelineBlock = {
      booking,
      leftPct: ((start - rangeStart) / span) * 100,
      widthPct: ((end - start) / span) * 100,
    };
    const lane = lanes.get(booking.resourceId) ?? [];
    lane.push(block);
    lanes.set(booking.resourceId, lane);
  }
  return lanes;
}

/** Inputs of {@link buildDayLede}. */
export interface DayLedeInput {
  /** Non-cancelled bookings of the day. */
  bookingsCount: number;
  pendingCount: number;
  /** `"HH:mm"` of the next booking still to start (today) or the first one (another day); `null` if none. */
  nextStart: string | null;
  isToday: boolean;
}

/**
 * The Editorial Mood's one-sentence summary of the day (Hito 20a). Operator-facing copy, written by Design,
 * pending Marketing sign-off like the rest of the dashboard's Hito 20a strings.
 *
 * @returns e.g. "Tienes 6 reservas hoy y 2 esperan tu respuesta. La siguiente empieza a las 10:30."
 */
export function buildDayLede({ bookingsCount, pendingCount, nextStart, isToday }: DayLedeInput): string {
  const when = isToday ? "hoy" : "este día";
  if (bookingsCount === 0) {
    return isToday ? "Todavía no hay reservas hoy." : "No hay reservas este día.";
  }
  const count = bookingsCount === 1 ? "1 reserva" : `${bookingsCount} reservas`;
  let sentence = `Tienes ${count} ${when}`;
  if (pendingCount === 1) {
    sentence += " y 1 espera tu respuesta.";
  } else if (pendingCount > 1) {
    sentence += ` y ${pendingCount} esperan tu respuesta.`;
  } else {
    sentence += ".";
  }
  if (nextStart) {
    sentence += isToday ? ` La siguiente empieza a las ${nextStart}.` : ` La primera empieza a las ${nextStart}.`;
  }
  return sentence;
}

/**
 * Start (`"HH:mm"`, browser zone) of the booking the lede should point at: for today the first
 * non-cancelled one that has not started yet, for any other day the first one.
 */
export function getNextStart(bookings: readonly BookingDto[], isToday: boolean, now: Date = new Date()): string | null {
  const candidates = [...bookings]
    .filter((booking) => booking.status !== "CANCELLED")
    .sort(byStart)
    .filter((booking) => !isToday || new Date(booking.startTime).getTime() >= now.getTime());
  const first = candidates[0];
  return first ? formatHHmm(new Date(first.startTime)) : null;
}

/** `"HH:mm"` in the browser zone, `es-ES`. */
export function formatHHmm(date: Date): string {
  return date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

function byStart(a: BookingDto, b: BookingDto): number {
  return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
}
