import type { FinanceChurnLevel, FinanceMatrixTier } from "@/types/finance";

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
