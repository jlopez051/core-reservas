import type { FinanceWeekday } from "@/types/finance";

/**
 * Inputs of the shared dashboard charts (`components/dashboard/charts/`),
 * used by Finanzas and the CRM profile (Hito 20g).
 */

/** One bar of {@link TrendBars}: a period with its amount and count. */
export interface TrendBarDatum {
  key: string;
  /** Short axis label ("ene"). */
  label: string;
  /** Tooltip / table label ("enero de 2026"). */
  fullLabel: string;
  amount: number;
  bookingCount: number;
  /** Comparison series (same period a year earlier); `null` = no data. */
  previous: number | null;
  /** Period still in progress: drawn lighter. */
  isCurrent: boolean;
}

/** Weekday × local hour counts, Monday first (same shape the API returns
 * for Finanzas' demand map and the customer's habits). */
export interface WeekHourGrid {
  windowDays: number;
  fromHour: number;
  /** Exclusive. */
  toHour: number;
  totalBookings: number;
  maxCount: number;
  rows: { weekday: FinanceWeekday; counts: number[] }[];
}
