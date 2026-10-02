"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { useCan } from "@/hooks/use-can";
import { isApiRequestError } from "@/lib/api-client";
import { financeExportUrl, saveMonthlyRevenueGoal } from "@/lib/finanzas-api";
import {
  GOAL_PACE_LABELS,
  WEEKDAY_LONG_LABELS,
  WEEKDAY_SHORT_LABELS,
  formatCurrencyAmount,
  formatDayMonth,
  formatHours,
  formatMonthLong,
  formatMonthShort,
  formatWholePercent,
  parseGoalInput,
  previousMonthRange,
} from "@/lib/finanzas-format";
import type {
  FinanceDemandHeatmap,
  FinanceMonthForecast,
  FinanceOccupancy,
  FinanceRevenueTrend,
} from "@/types/finance";

/**
 * Cells added to `/finanzas` in Hito 20b (`docs/hitos/20b_finanzas_mercado_propuesta.md`,
 * F1, F2, F3, F6, F7, F10). Same Bento rules as `finanzas-cards.tsx` (cell
 * size is hierarchy, `border-border bg-card`, tabular figures).
 *
 * Charts are plain HTML/CSS, no chart library (no new dependency): one hue
 * (`--brand-primary`) for magnitude, a neutral for the comparison series,
 * text always in ink tokens, a native tooltip (`title`) on every mark and a
 * screen-reader table behind every chart. Corner radius of marks is fixed at
 * 4px (data-ends), everything else follows the Mood's base `--radius`.
 */

function Cell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-lg border border-border bg-card p-5", className)}>{children}</div>;
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{children}</p>;
}

function Muted({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-xs text-ink-muted", className)}>{children}</p>;
}

// --- F6 + F7: month forecast and goal ------------------------------------------

export function MonthForecastCell({
  forecast,
  currencyCode,
  onGoalSaved,
}: {
  forecast: FinanceMonthForecast;
  currencyCode: string;
  onGoalSaved: (goal: number | null) => void;
}) {
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const { goal } = forecast;

  return (
    <Cell className="md:col-span-2">
      <CellLabel>Previsión de {formatMonthLong(forecast.month)}</CellLabel>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{money(forecast.forecast)}</p>
      <Muted>Cierre estimado del mes si se mantiene el ritmo habitual de reservas.</Muted>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-ink-muted">Ya facturado</dt>
          <dd className="font-semibold tabular-nums text-ink">{money(forecast.realized.amount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Confirmado por venir</dt>
          <dd className="font-semibold tabular-nums text-ink">{money(forecast.onBooks.amount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Reservas aún por entrar</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {forecast.pickup.amount !== null ? money(forecast.pickup.amount) : "—"}
          </dd>
        </div>
      </dl>
      {forecast.pickup.status === "insufficient_data" && (
        <Muted className="mt-2">
          Hacen falta al menos 2 meses con reservas completadas para estimar las reservas que aún faltan por entrar.
        </Muted>
      )}

      <GoalProgress forecast={forecast} currencyCode={currencyCode} />
      <GoalEditor currentGoal={goal.monthlyRevenueGoal} onSaved={onGoalSaved} />
    </Cell>
  );
}

function GoalProgress({ forecast, currencyCode }: { forecast: FinanceMonthForecast; currencyCode: string }) {
  const { goal } = forecast;
  if (goal.monthlyRevenueGoal === null || goal.progressRate === null || goal.pace === null) {
    return null;
  }
  const progress = Math.min(goal.progressRate, 1);
  const forecastShare = Math.min(goal.forecastRate ?? 0, 1);
  const elapsed = Math.min(forecast.elapsedFraction, 1);

  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-ink">
          <span className="font-semibold tabular-nums">{formatWholePercent(goal.progressRate)}</span> del objetivo de{" "}
          {formatCurrencyAmount(goal.monthlyRevenueGoal, currencyCode)}
        </span>
        <span className={cn("text-xs font-medium", goal.pace === "behind" ? "text-status-cancelled" : "text-ink-muted")}>
          {GOAL_PACE_LABELS[goal.pace]}
        </span>
      </div>
      <div
        className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`Facturado ${formatWholePercent(goal.progressRate)} del objetivo, previsión ${formatWholePercent(goal.forecastRate ?? 0)}, mes transcurrido ${formatWholePercent(forecast.elapsedFraction)}`}
      >
        <div
          className="absolute inset-y-0 left-0 bg-[color-mix(in_oklab,var(--brand-primary)_30%,var(--surface))]"
          style={{ width: `${forecastShare * 100}%` }}
        />
        <div className="absolute inset-y-0 left-0 bg-brand-primary" style={{ width: `${progress * 100}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `calc(${elapsed * 100}% - 1px)` }} />
      </div>
      <Muted className="mt-1.5">
        Barra oscura: facturado. Clara: previsión. Línea: día {forecast.dayOfMonth} de {forecast.daysInMonth}. Solo
        cuentan las reservas marcadas como completadas.
      </Muted>
    </div>
  );
}

function GoalEditor({ currentGoal, onSaved }: { currentGoal: number | null; onSaved: (goal: number | null) => void }) {
  const isAdmin = useCan("TENANT_ADMIN");
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState(currentGoal !== null ? String(currentGoal).replace(".", ",") : "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!isAdmin) {
    return currentGoal === null ? <Muted className="mt-4">Sin objetivo mensual definido.</Muted> : null;
  }

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={() => setIsEditing(true)}
        className="mt-4 text-sm font-medium text-ink underline underline-offset-4 hover:text-ink-muted"
      >
        {currentGoal === null ? "Definir objetivo mensual" : "Cambiar objetivo mensual"}
      </button>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseGoalInput(value);
    if (parsed === undefined) {
      setError("Escribe un importe mayor que 0, por ejemplo 3500 o 3.500,50.");
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const saved = await saveMonthlyRevenueGoal(parsed);
      onSaved(saved.monthlyRevenueGoal);
      setIsEditing(false);
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo guardar el objetivo.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-ink-muted">
        Objetivo mensual de ingresos
        <input
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Vacío para quitarlo"
          className="h-9 w-44 rounded-md border border-border bg-surface px-3 text-sm text-ink tabular-nums"
        />
      </label>
      <button
        type="submit"
        disabled={isSaving}
        className="h-9 rounded-md bg-brand-primary px-3 text-sm font-medium text-brand-on-primary disabled:opacity-60"
      >
        {isSaving ? "Guardando…" : "Guardar"}
      </button>
      <button type="button" onClick={() => setIsEditing(false)} className="h-9 px-2 text-sm text-ink-muted">
        Cancelar
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-status-cancelled">
          {error}
        </p>
      )}
    </form>
  );
}

// --- F1: occupancy ------------------------------------------------------------------

const OCCUPANCY_STATUS_COPY: Record<Exclude<FinanceOccupancy["status"], "ok">, string> = {
  no_business_hours: "Configura tu horario de apertura en Ajustes para calcular la ocupación.",
  no_resources: "No hay recursos activos: añade uno para calcular la ocupación.",
};

export function OccupancyCell({ occupancy, currencyCode }: { occupancy: FinanceOccupancy; currencyCode: string }) {
  if (occupancy.status !== "ok") {
    return (
      <Cell className="md:col-span-2">
        <CellLabel>Ocupación (últimos {occupancy.windowDays} días)</CellLabel>
        <p className="mt-2 text-sm text-ink-muted">{OCCUPANCY_STATUS_COPY[occupancy.status]}</p>
      </Cell>
    );
  }

  const openDays = occupancy.byWeekday.filter((row) => row.availableHours > 0);

  return (
    <Cell className="md:col-span-2">
      <CellLabel>Ocupación (últimos {occupancy.windowDays} días)</CellLabel>
      <div className="mt-2 flex flex-wrap items-end gap-x-8 gap-y-2">
        <div>
          <p className="text-3xl font-semibold tabular-nums text-ink">{formatWholePercent(occupancy.occupancyRate ?? 0)}</p>
          <Muted>
            {formatHours(occupancy.bookedHours)} vendidas de {formatHours(occupancy.availableHours)} abiertas
          </Muted>
        </div>
        <div>
          <p className="text-xl font-semibold tabular-nums text-ink">
            {occupancy.incomePerAvailableHour !== null
              ? formatCurrencyAmount(occupancy.incomePerAvailableHour, currencyCode)
              : "—"}
          </p>
          <Muted>ingreso por hora abierta</Muted>
        </div>
      </div>

      <ul className="mt-4 space-y-1.5" aria-label="Ocupación por día de la semana">
        {openDays.map((row) => {
          const rate = row.occupancyRate ?? 0;
          return (
            <li
              key={row.weekday}
              className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-2 text-xs"
              title={`${WEEKDAY_LONG_LABELS[row.weekday]}: ${formatHours(row.bookedHours)} de ${formatHours(row.availableHours)}`}
            >
              <span className="text-ink-muted">{WEEKDAY_SHORT_LABELS[row.weekday]}</span>
              <span className="h-2 rounded-full bg-muted">
                <span
                  className="block h-2 rounded-full bg-brand-primary"
                  style={{ width: `${Math.min(rate, 1) * 100}%` }}
                />
              </span>
              <span className="text-right tabular-nums text-ink">{formatWholePercent(rate)}</span>
            </li>
          );
        })}
      </ul>

      {occupancy.byResource.length > 1 && (
        <div className="mt-4 border-t border-border pt-3">
          <Muted>Por recurso</Muted>
          <ul className="mt-1.5 space-y-1">
            {occupancy.byResource.map((resource) => (
              <li key={resource.resourceId} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-ink">{resource.resourceName}</span>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {formatWholePercent(resource.occupancyRate ?? 0)} ·{" "}
                  {formatCurrencyAmount(resource.incomeGenerated, currencyCode)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Muted className="mt-3">
        Horas de reservas confirmadas, completadas o no presentadas sobre el horario de apertura de cada recurso activo.
      </Muted>
    </Cell>
  );
}

// --- F3: revenue trend -----------------------------------------------------------------

type TrendGranularity = "months" | "weeks";

interface TrendBar {
  key: string;
  label: string;
  fullLabel: string;
  amount: number;
  bookingCount: number;
  previous: number | null;
  isCurrent: boolean;
}

export function RevenueTrendCell({ trend, currencyCode }: { trend: FinanceRevenueTrend; currencyCode: string }) {
  const [granularity, setGranularity] = useState<TrendGranularity>("months");
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);

  const bars: TrendBar[] =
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

  const hasPrevious = bars.some((bar) => bar.previous !== null);
  const max = Math.max(1, ...bars.map((bar) => Math.max(bar.amount, bar.previous ?? 0)));
  const peak = bars.reduce<TrendBar | null>((best, bar) => (best === null || bar.amount > best.amount ? bar : best), null);
  const total = bars.reduce((sum, bar) => sum + bar.amount, 0);

  return (
    <Cell className="md:col-span-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CellLabel>Evolución de ingresos</CellLabel>
          <p className="mt-1 text-sm text-ink">
            <span className="font-semibold tabular-nums">{money(total)}</span>{" "}
            <span className="text-ink-muted">
              en {granularity === "months" ? "los últimos 12 meses" : "las últimas 12 semanas"}
            </span>
          </p>
        </div>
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
      </div>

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
          const tooltip = `${bar.fullLabel}: ${money(bar.amount)} (${bar.bookingCount} reservas)${
            bar.previous !== null ? ` · año anterior ${money(bar.previous)}` : ""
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
                    {money(bar.amount)}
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
            {granularity === "weeks" && index % 2 === 1 ? "" : bar.label}
          </span>
        ))}
      </div>

      <table className="sr-only">
        <caption>Ingresos de reservas completadas por {granularity === "months" ? "mes" : "semana"}</caption>
        <thead>
          <tr>
            <th scope="col">Periodo</th>
            <th scope="col">Ingresos</th>
            <th scope="col">Reservas</th>
            {hasPrevious && <th scope="col">Año anterior</th>}
          </tr>
        </thead>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <th scope="row">{bar.fullLabel}</th>
              <td>{money(bar.amount)}</td>
              <td>{bar.bookingCount}</td>
              {hasPrevious && <td>{bar.previous !== null ? money(bar.previous) : "sin datos"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <Muted className="mt-3">
        Reservas completadas, al precio actual de cada servicio. El periodo en curso aparece más claro porque aún no
        ha terminado.
      </Muted>
    </Cell>
  );
}

// --- F2: demand heat map ----------------------------------------------------------------

/** Sequential steps of the brand hue, light to dark, for the heat map. */
const HEAT_STEPS = [0, 18, 36, 58, 82] as const;

function heatStep(count: number, max: number): number {
  if (count === 0 || max === 0) return 0;
  return Math.min(HEAT_STEPS.length - 1, Math.ceil((count / max) * (HEAT_STEPS.length - 1)));
}

export function DemandHeatmapCell({ heatmap }: { heatmap: FinanceDemandHeatmap }) {
  const hours = Array.from({ length: heatmap.toHour - heatmap.fromHour }, (_, index) => heatmap.fromHour + index);

  return (
    <Cell className="md:col-span-2">
      <CellLabel>Demanda por día y hora (últimos {heatmap.windowDays} días)</CellLabel>
      {heatmap.totalBookings === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Todavía no hay reservas en este periodo.</p>
      ) : (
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
              {heatmap.rows.map((row) => (
                <HeatRow key={row.weekday} row={row} hours={hours} max={heatmap.maxCount} />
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
          <table className="sr-only">
            <caption>Reservas solicitadas por día de la semana y hora de inicio</caption>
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
              {heatmap.rows.map((row) => (
                <tr key={row.weekday}>
                  <th scope="row">{WEEKDAY_LONG_LABELS[row.weekday]}</th>
                  {row.counts.map((count, index) => (
                    <td key={hours[index]}>{count}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <Muted className="mt-3">Celdas claras en horario abierto son huecos candidatos para promociones.</Muted>
    </Cell>
  );
}

function HeatRow({ row, hours, max }: { row: FinanceDemandHeatmap["rows"][number]; hours: number[]; max: number }) {
  return (
    <>
      <span className="self-center text-ink-muted">{WEEKDAY_SHORT_LABELS[row.weekday]}</span>
      {row.counts.map((count, index) => (
        <span
          key={hours[index]}
          title={`${WEEKDAY_LONG_LABELS[row.weekday]} ${hours[index]}:00: ${count === 1 ? "1 reserva" : `${count} reservas`}`}
          className="h-5 rounded-[2px] hover:ring-2 hover:ring-ink"
          style={{ background: `color-mix(in oklab, var(--brand-primary) ${HEAT_STEPS[heatStep(count, max)]}%, var(--surface))` }}
        />
      ))}
    </>
  );
}

// --- F10: export ------------------------------------------------------------------------

export function ExportCell({ generatedAt }: { generatedAt: string }) {
  const today = new Date(generatedAt);
  const initial = previousMonthRange(today.getFullYear(), today.getMonth() + 1);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const isValid = from !== "" && to !== "" && from <= to;

  return (
    <Cell className="md:col-span-2">
      <CellLabel>Exportar para la gestoría</CellLabel>
      <p className="mt-2 text-sm text-ink-muted">
        Descarga las reservas del periodo en CSV (fecha, servicio, recurso, estado e importe). No incluye datos de
        clientes.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          Desde
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="h-9 rounded-md border border-border bg-surface px-2 text-sm text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          Hasta
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="h-9 rounded-md border border-border bg-surface px-2 text-sm text-ink"
          />
        </label>
        {isValid ? (
          <a
            href={financeExportUrl(from, to)}
            download
            className="inline-flex h-9 items-center rounded-md bg-brand-primary px-3 text-sm font-medium text-brand-on-primary"
          >
            Descargar CSV
          </a>
        ) : (
          <span className="inline-flex h-9 items-center text-xs text-status-cancelled" role="alert">
            La fecha final no puede ser anterior a la inicial.
          </span>
        )}
      </div>
    </Cell>
  );
}
