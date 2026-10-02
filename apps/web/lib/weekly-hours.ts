import type { FinanceWeekday } from "@/types/finance";
import type { WeeklyHoursDto, WeeklyHoursWindow } from "@/types/resource";

/**
 * Helpers for weekly hours in the shape of `Tenant.businessHours` and
 * `Resource.workingHours` (Hito 21c): a short summary for the resource sheet
 * and the rows of the hours editor. Pure, no React.
 */

export const WEEKDAY_ORDER: readonly FinanceWeekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const WEEKDAY_SHORT: Record<FinanceWeekday, string> = {
  mon: "Lun",
  tue: "Mar",
  wed: "Mié",
  thu: "Jue",
  fri: "Vie",
  sat: "Sáb",
  sun: "Dom",
};

export const WEEKDAY_LONG: Record<FinanceWeekday, string> = {
  mon: "Lunes",
  tue: "Martes",
  wed: "Miércoles",
  thu: "Jueves",
  fri: "Viernes",
  sat: "Sábado",
  sun: "Domingo",
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toMinutes(value: string): number | null {
  const match = HHMM.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** A usable window of `hours` for `weekday`, or `null` (closed or malformed). */
export function windowOf(hours: WeeklyHoursDto | null | undefined, weekday: FinanceWeekday): WeeklyHoursWindow | null {
  const window = hours?.[weekday];
  if (!window) return null;
  const open = toMinutes(window.open);
  const close = toMinutes(window.close);
  return open !== null && close !== null && close > open ? window : null;
}

/**
 * Groups consecutive days with the same window: `["Lun–Vie 09:00–14:00",
 * "Sáb 10:00–13:00"]`. Closed days are left out; `[]` = closed all week.
 */
export function summarizeWeeklyHours(hours: WeeklyHoursDto | null | undefined): string[] {
  const lines: string[] = [];
  let index = 0;
  while (index < WEEKDAY_ORDER.length) {
    const window = windowOf(hours, WEEKDAY_ORDER[index]);
    if (!window) {
      index += 1;
      continue;
    }
    let end = index;
    while (end + 1 < WEEKDAY_ORDER.length) {
      const next = windowOf(hours, WEEKDAY_ORDER[end + 1]);
      if (!next || next.open !== window.open || next.close !== window.close) break;
      end += 1;
    }
    const days = end === index ? WEEKDAY_SHORT[WEEKDAY_ORDER[index]] : `${WEEKDAY_SHORT[WEEKDAY_ORDER[index]]}–${WEEKDAY_SHORT[WEEKDAY_ORDER[end]]}`;
    lines.push(`${days} ${window.open}–${window.close}`);
    index = end + 1;
  }
  return lines;
}

/** One row of the hours editor. */
export interface WeeklyHoursRow {
  weekday: FinanceWeekday;
  enabled: boolean;
  open: string;
  close: string;
}

const DEFAULT_WINDOW: WeeklyHoursWindow = { open: "09:00", close: "17:00" };

/**
 * Editor rows from the resource's own hours, or, when it has none, from the
 * business hours (so "personalizar" starts from what applies today).
 */
export function rowsFromHours(own: WeeklyHoursDto | null, business: WeeklyHoursDto | null | undefined): WeeklyHoursRow[] {
  const source = own ?? business ?? null;
  return WEEKDAY_ORDER.map((weekday) => {
    const window = windowOf(source, weekday);
    return { weekday, enabled: window !== null, open: window?.open ?? DEFAULT_WINDOW.open, close: window?.close ?? DEFAULT_WINDOW.close };
  });
}

/** Result of {@link hoursFromRows}. */
export type RowsToHours = { ok: true; hours: WeeklyHoursDto } | { ok: false; message: string };

/**
 * Editor rows to the JSON the API accepts. Mirrors
 * `apps/api/src/validation/resource-availability.rules.ts#isValidWorkingHours`:
 * every open day needs `close > open` and at least one day must be open.
 */
export function hoursFromRows(rows: readonly WeeklyHoursRow[]): RowsToHours {
  const hours: WeeklyHoursDto = {};
  for (const row of rows) {
    if (!row.enabled) {
      hours[row.weekday] = null;
      continue;
    }
    const open = toMinutes(row.open);
    const close = toMinutes(row.close);
    if (open === null || close === null || close <= open) {
      return { ok: false, message: `${WEEKDAY_LONG[row.weekday]}: la hora de fin debe ser posterior a la de inicio.` };
    }
    hours[row.weekday] = { open: row.open, close: row.close };
  }
  if (!rows.some((row) => row.enabled)) {
    return { ok: false, message: "Marca al menos un día, o usa el horario del negocio." };
  }
  return { ok: true, hours };
}
