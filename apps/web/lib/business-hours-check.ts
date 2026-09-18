import { getZonedParts, isValidTimeZone, type ZonedWeekday } from "@/lib/zoned-time";
import { parseBusinessHours } from "@/lib/calendar-range";
import type { TenantBusinessHoursWindow } from "@/types/tenant";

/**
 * Dashboard-side twin of `apps/api/src/validation/business-hours.rules.ts`
 * (Hito 9, `docs/hitos/09h_fix_business_hours.md`): decides whether a booking
 * interval `[start, end)` falls inside `Tenant.businessHours` on
 * `Tenant.timezone`, so the create-booking dialog can WARN an Operator BEFORE
 * creating one outside opening hours. The dashboard never blocks (the server
 * only rejects public-portal requests); this only informs.
 *
 * KEEP IN SYNC with the server rule (same semantics, same table of cases in
 * both test suites): day absent / `null` / malformed / `close <= open` = closed;
 * inside iff `start >= open` and `end <= close` on the SAME local date, days
 * chosen by the local weekday of `start`. Differences by design:
 * - The server FAILS CLOSED when it cannot evaluate (no hours configured,
 *   invalid zone); this one returns `unknown` and the dialog shows NO warning,
 *   because a warning that fires on every booking of a tenant that simply has
 *   no schedule configured is noise, not information.
 * - It returns richer data (formatted times) for a concrete message.
 */

/** Why an interval is outside the opening hours. */
export type OutsideHoursReason = "CLOSED_DAY" | "CROSSES_MIDNIGHT" | "BEFORE_OPENING" | "AFTER_CLOSING";

/** Result of {@link assessBusinessHours}. */
export type BusinessHoursAssessment =
  | { status: "within" }
  /** Nothing to compare against: no usable opening hours, invalid zone or invalid interval. No warning. */
  | { status: "unknown" }
  | {
      status: "outside";
      reason: OutsideHoursReason;
      /** Local weekday of `start` in the tenant zone. */
      weekday: ZonedWeekday;
      /** That day's window; absent for `CLOSED_DAY`. */
      window?: TenantBusinessHoursWindow;
      /** `"HH:mm"` of `start` / `end` on the tenant's clock. */
      startLocal: string;
      endLocal: string;
    };

const WEEKDAYS: readonly ZonedWeekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Plural form used in "El negocio no abre los <día>" (`lunes`..`viernes` are invariant). */
const WEEKDAY_LABEL_ES: Record<ZonedWeekday, string> = {
  mon: "lunes",
  tue: "martes",
  wed: "miércoles",
  thu: "jueves",
  fri: "viernes",
  sat: "sábados",
  sun: "domingos",
};

function hhmmToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function minutesToHHmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Compares `[start, end)` against the tenant's opening hours on its own clock.
 * Never throws.
 *
 * @param businessHours - Raw `Tenant.businessHours` (validated internally by `parseBusinessHours`).
 * @param timeZone - `Tenant.timezone` (IANA); `null`/`undefined`/invalid gives `unknown`.
 * @param start - Booking start instant.
 * @param end - Booking end instant (must be after `start`, else `unknown`).
 */
export function assessBusinessHours(
  businessHours: unknown,
  timeZone: string | null | undefined,
  start: Date,
  end: Date,
): BusinessHoursAssessment {
  if (
    !timeZone ||
    !isValidTimeZone(timeZone) ||
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end.getTime() <= start.getTime()
  ) {
    return { status: "unknown" };
  }

  const hours = parseBusinessHours(businessHours);
  // A window with `close <= open` (overnight) counts as closed, like the portal and the server.
  const usable = (weekday: ZonedWeekday): TenantBusinessHoursWindow | null => {
    const window = hours[weekday];
    if (!window || hhmmToMinutes(window.close) <= hhmmToMinutes(window.open)) {
      return null;
    }
    return window;
  };
  if (!WEEKDAYS.some((weekday) => usable(weekday) !== null)) {
    return { status: "unknown" };
  }

  const startParts = getZonedParts(start, timeZone);
  const endParts = getZonedParts(end, timeZone);
  const base = {
    status: "outside" as const,
    weekday: startParts.weekday,
    startLocal: minutesToHHmm(startParts.minuteOfDay),
    endLocal: minutesToHHmm(endParts.minuteOfDay),
  };

  const window = usable(startParts.weekday);
  if (!window) {
    return { ...base, reason: "CLOSED_DAY" };
  }
  const sameDate =
    startParts.year === endParts.year && startParts.month === endParts.month && startParts.day === endParts.day;
  if (!sameDate) {
    return { ...base, reason: "CROSSES_MIDNIGHT", window };
  }
  if (startParts.minuteOfDay < hhmmToMinutes(window.open)) {
    return { ...base, reason: "BEFORE_OPENING", window };
  }
  if (endParts.minuteOfDay > hhmmToMinutes(window.close)) {
    return { ...base, reason: "AFTER_CLOSING", window };
  }
  return { status: "within" };
}

/**
 * Spanish, Operator-facing sentence explaining a concrete `outside` result,
 * e.g. `"La reserva empieza a las 08:00, antes de la apertura (09:00)."`.
 * Times are on the tenant's clock; the caller shows the zone name alongside.
 */
export function describeOutsideHours(assessment: Extract<BusinessHoursAssessment, { status: "outside" }>): string {
  const { reason, weekday, window, startLocal, endLocal } = assessment;
  switch (reason) {
    case "CLOSED_DAY":
      return `El negocio no abre los ${WEEKDAY_LABEL_ES[weekday]}.`;
    case "CROSSES_MIDNIGHT":
      return `La reserva empieza a las ${startLocal} y termina a las ${endLocal} de otro día, así que cruza la medianoche y queda fuera del horario de apertura${window ? ` (${window.open}–${window.close})` : ""}.`;
    case "BEFORE_OPENING":
      return `La reserva empieza a las ${startLocal}, antes de la apertura (${window?.open ?? ""}).`;
    case "AFTER_CLOSING":
      return `La reserva termina a las ${endLocal}, después del cierre (${window?.close ?? ""}).`;
  }
}
