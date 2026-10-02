import type { DayOption } from "@/types/mood-components";

/** Days per page of the week-style day pickers (Hito 21e, Contemporáneo and Artesanal). */
export const DAYS_PER_PAGE = 7;

/**
 * Splits the selectable days into pages of {@link DAYS_PER_PAGE}, so a picker shows one whole page and arrows
 * move between pages, instead of a strip that cuts the last visible day in half.
 *
 * @param days every selectable day, today first (`lib/portal-days.ts#getDayOptions`)
 * @param size days per page
 * @returns the pages, in order; the last one may be shorter
 */
export function pageDays(days: readonly DayOption[], size: number = DAYS_PER_PAGE): DayOption[][] {
  const pages: DayOption[][] = [];
  for (let i = 0; i < days.length; i += size) {
    pages.push(days.slice(i, i + size));
  }
  return pages;
}

/**
 * @param days every selectable day
 * @param selectedDaysAhead the selected day
 * @param size days per page
 * @returns index of the page that holds the selected day (0 when it is not in the list)
 */
export function pageOfDay(days: readonly DayOption[], selectedDaysAhead: number, size: number = DAYS_PER_PAGE): number {
  const index = days.findIndex((day) => day.daysAhead === selectedDaysAhead);
  return index < 0 ? 0 : Math.floor(index / size);
}

/**
 * Month heading of one page: "Octubre", or "Octubre y noviembre" when the page crosses into the next month.
 *
 * @param page one page of {@link pageDays}
 * @returns the heading, empty for an empty page
 */
export function pageMonthLabel(page: readonly DayOption[]): string {
  if (page.length === 0) return "";
  const first = page[0].month;
  const last = page[page.length - 1].month;
  const label = first === last ? first : `${first} y ${last}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
