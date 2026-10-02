import { WEEKDAY_LONG_LABELS, WEEKDAY_SHORT_LABELS } from "@/lib/finanzas-format";
import type { WeekHourGrid } from "@/types/charts";

/**
 * Weekday × hour heat map (moved out of Finanzas' demand cell in Hito 20g so
 * the CRM profile's habits reuse it). Sequential steps of the brand hue over
 * `--surface`, a native tooltip per cell and a screen-reader table. The
 * caller renders the empty state (`totalBookings === 0`).
 */

/** Sequential steps of the brand hue, light to dark. */
const HEAT_STEPS = [0, 18, 36, 58, 82] as const;

function heatStep(count: number, max: number): number {
  if (count === 0 || max === 0) return 0;
  return Math.min(HEAT_STEPS.length - 1, Math.ceil((count / max) * (HEAT_STEPS.length - 1)));
}

function heatBackground(count: number, max: number): string {
  return `color-mix(in oklab, var(--brand-primary) ${HEAT_STEPS[heatStep(count, max)]}%, var(--surface))`;
}

export function WeekHourHeatmap({ grid, caption }: { grid: WeekHourGrid; caption: string }) {
  const hours = Array.from({ length: grid.toHour - grid.fromHour }, (_, index) => grid.fromHour + index);

  return (
    <>
      <div className="mt-3 overflow-x-auto">
        <div
          className="grid min-w-max gap-[2px] text-[10px]"
          style={{ gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(1.25rem, 1fr))` }}
          aria-hidden="true"
        >
          <span />
          {hours.map((hour) => (
            <span key={hour} className="text-center text-ink-muted tabular-nums">
              {hour % 2 === 0 ? hour : ""}
            </span>
          ))}
          {grid.rows.map((row) => (
            <HeatRow key={row.weekday} row={row} hours={hours} max={grid.maxCount} />
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[10px] text-ink-muted" aria-hidden="true">
        <span>Menos</span>
        {HEAT_STEPS.map((step) => (
          <span
            key={step}
            className="size-3 rounded-[2px] border border-border/60"
            style={{ background: `color-mix(in oklab, var(--brand-primary) ${step}%, var(--surface))` }}
          />
        ))}
        <span>Más</span>
      </div>
      {/* `sr-only` on a wrapper: on the <table> itself its caption can widen the page on mobile. */}
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Día</th>
              {hours.map((hour) => (
                <th key={hour} scope="col">
                  {hour}:00
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row) => (
              <tr key={row.weekday}>
                <th scope="row">{WEEKDAY_LONG_LABELS[row.weekday]}</th>
                {row.counts.map((count, index) => (
                  <td key={hours[index]}>{count}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function HeatRow({ row, hours, max }: { row: WeekHourGrid["rows"][number]; hours: number[]; max: number }) {
  return (
    <>
      <span className="self-center text-ink-muted">{WEEKDAY_SHORT_LABELS[row.weekday]}</span>
      {row.counts.map((count, index) => (
        <span
          key={hours[index]}
          title={`${WEEKDAY_LONG_LABELS[row.weekday]} ${hours[index]}:00: ${count === 1 ? "1 reserva" : `${count} reservas`}`}
          className="h-5 rounded-[2px] hover:ring-2 hover:ring-ink"
          style={{ background: heatBackground(count, max) }}
        />
      ))}
    </>
  );
}
