import { cn } from "@/lib/utils";
import type { TrendBarDatum } from "@/types/charts";

/**
 * Vertical bar series (moved out of Finanzas' "Evolución de ingresos" in
 * Hito 20g so the CRM profile reuses it). Plain HTML/CSS, no chart library:
 * one hue (`--brand-primary`) for magnitude, a neutral for the comparison
 * series, the current period lighter, a native tooltip on every bar and a
 * screen-reader table with the same data.
 */
export function TrendBars({
  bars,
  formatAmount,
  caption,
  amountHeader = "Ingresos",
  countHeader = "Reservas",
  thinLabels = false,
}: {
  bars: TrendBarDatum[];
  formatAmount: (amount: number) => string;
  /** Caption of the screen-reader table. */
  caption: string;
  amountHeader?: string;
  countHeader?: string;
  /** Show every other axis label (dense series such as weeks). */
  thinLabels?: boolean;
}) {
  const hasPrevious = bars.some((bar) => bar.previous !== null);
  const max = Math.max(1, ...bars.map((bar) => Math.max(bar.amount, bar.previous ?? 0)));
  const peak = bars.reduce<TrendBarDatum | null>((best, bar) => (best === null || bar.amount > best.amount ? bar : best), null);

  return (
    <>
      {hasPrevious && (
        <div className="mt-3 flex gap-4 text-xs text-ink-muted" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-brand-primary" /> Este año
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-border-strong" /> Año anterior
          </span>
        </div>
      )}

      <div className="mt-4 flex h-44 items-end gap-1 border-b border-border sm:gap-2" aria-hidden="true">
        {bars.map((bar) => {
          const tooltip = `${bar.fullLabel}: ${formatAmount(bar.amount)} (${bar.bookingCount} ${countHeader.toLowerCase()})${
            bar.previous !== null ? ` · año anterior ${formatAmount(bar.previous)}` : ""
          }${bar.isCurrent ? " · en curso" : ""}`;
          const showValue = bar.amount > 0 && bar.key === peak?.key;
          return (
            <div key={bar.key} title={tooltip} className="group flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]">
              {hasPrevious && (
                <div
                  className="w-full max-w-4 rounded-t-[4px] bg-border-strong"
                  style={{ height: `${((bar.previous ?? 0) / max) * 100}%` }}
                />
              )}
              <div className="relative flex w-full max-w-6 flex-col items-center justify-end" style={{ height: `${(bar.amount / max) * 100}%` }}>
                {showValue && (
                  <span className="absolute -top-5 text-[10px] whitespace-nowrap tabular-nums text-ink">
                    {formatAmount(bar.amount)}
                  </span>
                )}
                <div
                  className={cn(
                    "h-full w-full rounded-t-[4px] bg-brand-primary group-hover:opacity-80",
                    bar.isCurrent && "opacity-60",
                  )}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden="true">
        {bars.map((bar, index) => (
          <span key={bar.key} className="min-w-0 flex-1 truncate text-center text-[10px] text-ink-muted">
            {thinLabels && index % 2 === 1 ? "" : bar.label}
          </span>
        ))}
      </div>

      {/* `sr-only` on a wrapper: on the <table> itself its caption can widen the page on mobile. */}
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Periodo</th>
              <th scope="col">{amountHeader}</th>
              <th scope="col">{countHeader}</th>
              {hasPrevious && <th scope="col">Año anterior</th>}
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.key}>
                <th scope="row">{bar.fullLabel}</th>
                <td>{formatAmount(bar.amount)}</td>
                <td>{bar.bookingCount}</td>
                {hasPrevious && <td>{bar.previous !== null ? formatAmount(bar.previous) : "sin datos"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
