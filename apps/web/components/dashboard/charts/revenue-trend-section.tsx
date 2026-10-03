"use client";

import { useState } from "react";
import { TrendBars } from "@/components/dashboard/charts/trend-bars";
import { Section } from "@/components/dashboard/primitives";
import { formatCurrencyAmount, formatDayMonth, formatMonthLong, formatMonthShort } from "@/lib/finanzas-format";
import { cn } from "@/lib/utils";
import type { TrendBarDatum } from "@/types/charts";
import type { FinanceRevenueTrend } from "@/types/finance";

type TrendGranularity = "months" | "weeks";

/**
 * Income by month or week (same series and look as Finanzas F3), shared by
 * the service and product sheets (Hito 23a).
 */
export function RevenueTrendSection({
  trend,
  currencyCode,
  caption,
  countHeader = "Reservas",
}: {
  trend: FinanceRevenueTrend;
  currencyCode: string;
  /** Screen-reader caption, without the "por mes/semana" ending. */
  caption: string;
  /** What `bookingCount` counts ("Reservas", "Ventas"). */
  countHeader?: string;
}) {
  const [granularity, setGranularity] = useState<TrendGranularity>("months");
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const bars: TrendBarDatum[] =
    granularity === "months"
      ? trend.months.map((point) => ({
          key: point.month,
          label: formatMonthShort(point.month),
          fullLabel: formatMonthLong(point.month),
          amount: point.amount,
          bookingCount: point.bookingCount,
          previous: point.previousYearAmount,
          isCurrent: point.isCurrent,
        }))
      : trend.weeks.map((point) => ({
          key: point.weekStart,
          label: formatDayMonth(point.weekStart),
          fullLabel: `semana del ${formatDayMonth(point.weekStart)}`,
          amount: point.amount,
          bookingCount: point.bookingCount,
          previous: null,
          isCurrent: point.isCurrent,
        }));
  const total = bars.reduce((sum, bar) => sum + bar.amount, 0);

  return (
    <Section
      title="Evolución de ingresos"
      action={
        <div role="group" aria-label="Agrupar por" className="flex rounded-md border border-border p-0.5 text-xs">
          {(["months", "weeks"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={granularity === option}
              onClick={() => setGranularity(option)}
              className={cn(
                "rounded-[calc(var(--radius)*0.6)] px-2.5 py-1",
                granularity === option ? "bg-muted font-medium text-ink" : "text-ink-muted",
              )}
            >
              {option === "months" ? "Meses" : "Semanas"}
            </button>
          ))}
        </div>
      }
    >
      <p className="text-sm text-ink">
        <span className="font-semibold tabular-nums">{money(total)}</span>{" "}
        <span className="text-ink-muted">en {granularity === "months" ? "los últimos 12 meses" : "las últimas 12 semanas"}</span>
      </p>
      <TrendBars
        bars={bars}
        formatAmount={money}
        caption={`${caption} por ${granularity === "months" ? "mes" : "semana"}`}
        countHeader={countHeader}
        thinLabels={granularity === "weeks"}
      />
    </Section>
  );
}
