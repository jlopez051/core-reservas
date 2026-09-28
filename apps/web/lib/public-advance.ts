import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";
import { calendarDayNumber, dayNumberToCalendarDate, formatCalendarDate } from "@/lib/business-hours";

/**
 * Client-side mirror of the server's public-booking advance limit (Hito 13 M6;
 * `apps/api/src/validation/booking-advance.rules.ts` +
 * `apps/api/src/config/security-config.ts#parseMaxAdvanceDays`/`DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS`).
 * MANTENER EN SINCRONÍA — `apps/web` and `apps/api` share no runtime code (same convention as
 * `lib/zoned-time.ts` mirroring `business-hours.rules.ts`). Used ONLY to disable, in the portal's own
 * date picker, the same day range the server would reject with `400 BOOKING_TOO_FAR_AHEAD` — never to
 * decide whether a submission is allowed (the server is the sole source of truth for that; a client that
 * drifted from the server's real limit could only ever offer a day the server then rejects, or hide one
 * it would have accepted — a product/UX bug, not a security one, since the server re-validates every
 * request independently).
 *
 * DECLARED LIMITATION (do not silently assume this is exact): the real limit lives in `apps/api`'s
 * `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` env var, which the API does NOT send to any client
 * (`docs/hitos/13a_appsec_review_consolidada.md`, "Verificación específica pedida": confirmed by reading
 * `public-booking.service.ts` — the value never leaves the server). Building a new endpoint or DTO field
 * to expose it was explicitly ruled out for this milestone (appsec finding M6-1: a new public read
 * endpoint needs founder approval, gate 4.4 — CEO/CTO decided NOT to build one; `apps/api` gets ZERO
 * changes in M6). So `apps/web` reads its OWN env var, `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` — a
 * deployer MUST set it to the exact same number as the API's `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`. Both
 * default to the same value (14), so an unconfigured deployment of both apps is correct by construction;
 * only a deployment that overrides ONE of the two env vars without the other can drift. This is declared
 * here, in `docs/hitos/13c_m6_future_dates.md`, and in `apps/web/CLAUDE.md` — not silently assumed.
 */

/** Mirrors `apps/api/src/config/security-config.ts#DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS`. */
export const DEFAULT_MAX_ADVANCE_DAYS = 14;

/**
 * Mirrors `security-config.ts#parseMaxAdvanceDays`'s accepted range (whole days, `0..365`) but NEVER
 * throws: an unusable client env value must not crash the funnel (same failure-mode philosophy as
 * `lib/public-copy.ts#copy`'s missing-variable handling) — it silently falls back to the default instead
 * of the server's "fail the deploy" behaviour, because this is a UI affordance, not a security gate.
 */
export function parseMaxAdvanceDays(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") {
    return DEFAULT_MAX_ADVANCE_DAYS;
  }
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 365 ? parsed : DEFAULT_MAX_ADVANCE_DAYS;
}

/** Resolved once at module load from `NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (inlined at build time by Next.js). */
export const MAX_ADVANCE_DAYS = parseMaxAdvanceDays(process.env.NEXT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS);

export interface SelectableDateRange {
  /** `<input type="date">`'s `min`, `YYYY-MM-DD`, today on the tenant's clock. */
  min: string;
  /** `<input type="date">`'s `max`, `YYYY-MM-DD` — the LAST day the server actually accepts (verified:
   * `booking-advance.rules.ts` accepts `daysAhead <= maxDays`, i.e. today + `maxDays` inclusive; see the
   * "ni un día más ni uno menos" requirement this range exists to satisfy). */
  max: string;
  /** Day-number (see `lib/business-hours.ts#calendarDayNumber`) of "today" on the tenant's clock — pass
   * this straight to {@link parseSelectedDateToDaysAhead} so both sides use the exact same "today". */
  todayDayNumber: number;
}

/**
 * `min`/`max` for the portal's day `<input type="date">`, in `timeZone`'s calendar — the SAME whole-day
 * arithmetic `booking-advance.rules.ts#daysAheadInTimeZone` uses server-side (DST-proof, Y/M/D based).
 * `null` for an invalid `timeZone` (the grid offers nothing for one anyway, see `business-hours.ts`).
 */
export function getSelectableDateRange(
  timeZone: string,
  now: Date = new Date(),
  maxDays: number = MAX_ADVANCE_DAYS,
): SelectableDateRange | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const local = getZonedParts(now, timeZone);
  const todayDayNumber = calendarDayNumber({ year: local.year, month: local.month, day: local.day });
  return {
    min: formatCalendarDate({ year: local.year, month: local.month, day: local.day }),
    max: formatCalendarDate(dayNumberToCalendarDate(todayDayNumber + maxDays)),
    todayDayNumber,
  };
}

/**
 * Converts an `<input type="date">` value (`YYYY-MM-DD`) into the `daysAhead` integer
 * `generateTimeSlots`/`diagnoseSlots`/`slotToIsoStartTime` expect. `null` for a malformed string (a
 * native date input can still be cleared or, in some browsers, typed into an invalid intermediate state).
 *
 * @param todayDayNumber - From the SAME {@link getSelectableDateRange} call that produced the `min`/`max`
 *   the picker is using, so "today" cannot silently disagree between the two.
 */
export function parseSelectedDateToDaysAhead(value: string, todayDayNumber: number): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const [, year, month, day] = match;
  return calendarDayNumber({ year: Number(year), month: Number(month), day: Number(day) }) - todayDayNumber;
}

/**
 * H5 (`docs/hitos/09h_fix_business_hours.md` §6 / task ALCANCE 5): `true` only when the word "hoy" could
 * mislead the customer — i.e. `daysAhead === 0` (the copy says "hoy") AND the TENANT's today is not the
 * calendar day the customer's own DEVICE currently shows (can happen near midnight if the device is in a
 * different zone than `Tenant.timezone`). For any OTHER `daysAhead`, the copy already names an explicit
 * date ("el {{weekday}} {{day}} de {{month}}", never "hoy") - there is nothing ambiguous to warn about
 * there, whatever the device's own zone reads, so this deliberately returns `false` for every
 * `daysAhead !== 0` (verified in the browser: selecting a day 6 days ahead must NOT show this note - only
 * "today" can be silently wrong).
 *
 * Reads the DEVICE's own calendar date via plain (non-UTC) `Date` getters — safe only from a component
 * that never renders during the initial server pass (same precondition already relied on by
 * `step2-schedule.tsx`'s pre-existing `new Date()` call for `dayParts`; both `Step2Schedule` and
 * `Step4Confirmation` only mount after a client-side step transition, never during the funnel's initial
 * SSR/hydration, so there is no server/client mismatch to guard against here).
 *
 * `false` (nothing to warn about) for an invalid `timeZone` — the grid is empty in that case anyway.
 */
export function dayLooksDifferentOnDevice(timeZone: string, daysAhead: number, now: Date = new Date()): boolean {
  if (daysAhead !== 0 || !isValidTimeZone(timeZone)) {
    return false;
  }
  const local = getZonedParts(now, timeZone);
  const tenantTodayNumber = calendarDayNumber({ year: local.year, month: local.month, day: local.day });
  const deviceTodayNumber = calendarDayNumber({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
  return tenantTodayNumber !== deviceTodayNumber;
}
