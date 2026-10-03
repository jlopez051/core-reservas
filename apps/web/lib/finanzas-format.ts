import type {
  FinanceChurnLevel,
  FinanceGoalPace,
  FinanceMatrixTier,
  FinanceRevenueTrend,
  FinanceWeekday,
} from "@/types/finance";

/**
 * Pure formatting helpers for the `/finanzas` panel (Hito 17b). Kept
 * separate from the page/components so they're testable without React
 * (`node:test`, same convention as `lib/public-format.ts`).
 *
 * `Service.price` always existed (`price Decimal` non-nullable, per
 * `docs/hitos/16d_finanzas_analytics_spec.md` §0/§1) — what did NOT exist
 * until Hito 17's `Tenant.currencyCode` migration (gate 4.1, approved) was
 * a REAL currency to format that number with. Before this, the dashboard's
 * only monetary KPI ("Ingresos proyectados hoy",
 * `app/(dashboard)/page.tsx`) rendered a bare `toFixed(2)` number with no
 * symbol at all — `formatCurrencyAmount` below is the first place in this
 * codebase that turns a price into a REAL, locale-correct currency string.
 */

/** `es-ES` matches every other locale-sensitive format already in this
 * dashboard (`app/(dashboard)/page.tsx`'s `toLocaleDateString("es-ES", ...)`). */
const CURRENCY_LOCALE = "es-ES";

/**
 * Formats a monetary amount with `currencyCode` (`Tenant.currencyCode`,
 * ISO 4217, e.g. `"EUR"`/`"USD"`) via `Intl.NumberFormat` — never a
 * hardcoded `"$"`/`"€"` prefix. `apps/api`'s
 * `validation/tenant.rules.ts#isValidCurrencyCode` only checks the SHAPE
 * (3 uppercase letters), not that the code is a real currency
 * `Intl.NumberFormat` recognizes — an unrecognized-but-well-formed code
 * falls back to `"<amount> <code>"` rather than throwing and breaking the
 * whole panel.
 */
export function formatCurrencyAmount(amount: number, currencyCode: string): string {
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALE, { style: "currency", currency: currencyCode }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currencyCode}`;
  }
}

/** Formats an already-in-percent number (e.g. `-32.5` -> `"-32.5%"`), with
 * an explicit `+` for positive values so a variation card never reads
 * ambiguously (`"12%"` looks like it could be either direction; `"+12%"`
 * cannot). */
export function formatSignedPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

/** Formats a `0..1` fraction (e.g. `recurrenceRate`) as a percent string
 * with no sign (a rate is never negative). */
export function formatRatePercent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

export const MATRIX_TIER_LABELS: Record<FinanceMatrixTier, string> = {
  alto: "Alto",
  bajo: "Bajo",
  sin_datos: "Datos insuficientes",
};

export const CHURN_LEVEL_LABELS: Record<FinanceChurnLevel, string> = {
  yellow: "Atención",
  red: "Riesgo alto",
};

/** `daysInactive` -> "hace N días" / "hace 1 día", singular-aware. */
export function formatDaysInactive(daysInactive: number): string {
  return daysInactive === 1 ? "hace 1 día" : `hace ${daysInactive} días`;
}

// --- Hito 20b ------------------------------------------------------------------

export const WEEKDAY_SHORT_LABELS: Record<FinanceWeekday, string> = {
  mon: "Lun",
  tue: "Mar",
  wed: "Mié",
  thu: "Jue",
  fri: "Vie",
  sat: "Sáb",
  sun: "Dom",
};

export const WEEKDAY_LONG_LABELS: Record<FinanceWeekday, string> = {
  mon: "lunes",
  tue: "martes",
  wed: "miércoles",
  thu: "jueves",
  fri: "viernes",
  sat: "sábado",
  sun: "domingo",
};

export const GOAL_PACE_LABELS: Record<FinanceGoalPace, string> = {
  ahead: "Por delante del ritmo",
  on_track: "En ritmo",
  behind: "Por detrás del ritmo",
};

const MONTH_SHORT_LABELS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTH_LONG_LABELS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** `"2026-10"` -> `"oct"`. Built from a fixed table, not `Intl`, so server
 * and client render the same string (no hydration mismatch). */
export function formatMonthShort(month: string): string {
  return MONTH_SHORT_LABELS[Number(month.slice(5, 7)) - 1] ?? month;
}

/** `"2026-10"` -> `"octubre 2026"`. */
export function formatMonthLong(month: string): string {
  const label = MONTH_LONG_LABELS[Number(month.slice(5, 7)) - 1];
  return label ? `${label} ${month.slice(0, 4)}` : month;
}

/** `"2026-10-12"` -> `"12 oct"`. */
export function formatDayMonth(isoDate: string): string {
  const month = MONTH_SHORT_LABELS[Number(isoDate.slice(5, 7)) - 1] ?? "";
  return `${Number(isoDate.slice(8, 10))} ${month}`;
}

/** Hours with one decimal only when needed: `12` -> `"12 h"`, `1.5` -> `"1,5 h"`. */
export function formatHours(hours: number): string {
  return `${hours.toLocaleString("es-ES", { maximumFractionDigits: 1 })} h`;
}

/** A `0..1` share as a whole percent (`0.4677` -> `"47 %"`), for occupancy
 * and goal progress where a decimal adds noise. */
export function formatWholePercent(fraction: number): string {
  return `${Math.round(fraction * 100)} %`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Default range offered for the accountant export: the previous calendar
 * month, as `YYYY-MM-DD` strings. Pure: the caller passes today's local
 * year/month (1-12), so tests do not depend on the clock.
 */
export function previousMonthRange(year: number, month: number): { from: string; to: string } {
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  return {
    from: `${prevYear}-${pad2(prevMonth)}-01`,
    to: `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`,
  };
}

/**
 * Parses the goal the Operator typed. Accepts Spanish decimal comma and
 * thousands dots (`"3.500,50"`, `"12.000"`), or a plain number. Returns `null` for an
 * empty field (clears the goal) and `undefined` for anything invalid.
 */
export function parseGoalInput(raw: string): number | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  // With a comma, dots are thousands separators. Without one, dots are
  // thousands separators only in exact groups of 3 ("12.000"); otherwise a
  // single dot is a decimal point ("12.5").
  const normalized = trimmed.includes(",")
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(trimmed)
      ? trimmed.replace(/\./g, "")
      : trimmed;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return value > 0 ? value : undefined;
}

// --- Hito 23a: products ---------------------------------------------------------

/**
 * Bookings plus products, bucket by bucket. Both series come from the same
 * F3 buckets (same months and weeks, same order), so they add up by index.
 * The previous-year comparison is only kept when both sides have it.
 */
export function combineRevenueTrends(
  bookings: FinanceRevenueTrend,
  products: FinanceRevenueTrend,
): FinanceRevenueTrend {
  return {
    months: bookings.months.map((point, index) => {
      const other = products.months[index];
      return {
        ...point,
        amount: Math.round((point.amount + (other?.amount ?? 0)) * 100) / 100,
        bookingCount: point.bookingCount + (other?.bookingCount ?? 0),
        previousYearAmount:
          point.previousYearAmount !== null && other?.previousYearAmount != null
            ? Math.round((point.previousYearAmount + other.previousYearAmount) * 100) / 100
            : point.previousYearAmount,
      };
    }),
    weeks: bookings.weeks.map((point, index) => {
      const other = products.weeks[index];
      return {
        ...point,
        amount: Math.round((point.amount + (other?.amount ?? 0)) * 100) / 100,
        bookingCount: point.bookingCount + (other?.bookingCount ?? 0),
      };
    }),
  };
}

/** Share of products in the total income, `null` when there is no income at all. */
export function productsShare(productIncome: number, bookingIncome: number): number | null {
  const total = productIncome + bookingIncome;
  return total > 0 ? productIncome / total : null;
}
