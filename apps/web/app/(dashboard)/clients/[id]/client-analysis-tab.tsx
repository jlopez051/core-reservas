import { TrendBars } from "@/components/dashboard/charts/trend-bars";
import { WeekHourHeatmap } from "@/components/dashboard/charts/week-hour-heatmap";
import { Section, StatRow, StatTile } from "@/components/dashboard/primitives";
import { describePreferredSlot, formatCrmDate, formatLeadDays, formatNoticeHours } from "@/lib/crm-format";
import {
  formatCurrencyAmount,
  formatMonthLong,
  formatMonthShort,
  formatWholePercent,
} from "@/lib/finanzas-format";
import type { CrmShare, CrmUserProfileDto } from "@/types/crm";

/**
 * "Análisis" tab of the customer profile (Hito 20g §2): monthly evolution,
 * habits, service/resource mix and reliability. Charts are the shared ones
 * Finanzas uses (`components/dashboard/charts/`).
 */
export function ClientAnalysisTab({ profile }: { profile: CrmUserProfileDto }) {
  const { stats, insights, currencyCode } = profile;
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const { habits, mix, reliability } = insights;
  const yearTotal = insights.months.reduce((sum, m) => sum + m.amount, 0);
  const yearVisits = insights.months.reduce((sum, m) => sum + m.visits, 0);

  const preferred = describePreferredSlot(habits.preferredWeekday, habits.preferredDayBand);

  return (
    <div className="space-y-8">
      <Section title="Evolución en los últimos 12 meses">
        {yearVisits === 0 ? (
          <p className="text-sm text-ink-muted">Sin visitas completadas en los últimos 12 meses.</p>
        ) : (
          <>
            <p className="text-sm text-ink">
              <span className="mood-figure">{money(yearTotal)}</span>{" "}
              <span className="text-ink-muted">
                en {yearVisits} {yearVisits === 1 ? "visita" : "visitas"}
              </span>
            </p>
            <TrendBars
              bars={insights.months.map((m) => ({
                key: m.month,
                label: formatMonthShort(m.month),
                fullLabel: formatMonthLong(m.month),
                amount: m.amount,
                bookingCount: m.visits,
                previous: null,
                isCurrent: m.isCurrent,
              }))}
              formatAmount={money}
              caption="Gasto y visitas completadas por mes"
              amountHeader="Gasto"
              countHeader="Visitas"
            />
            <p className="text-xs text-ink-muted">Visitas completadas. El mes en curso aparece más claro.</p>
          </>
        )}
      </Section>

      <Section title="Hábitos">
        <ul className="space-y-1.5 text-sm text-ink">
          <li>{preferred ?? <span className="text-ink-muted">Aún no hay reservas suficientes para ver un patrón.</span>}</li>
          <li>
            Antelación media al reservar: <span className="mood-figure">{formatLeadDays(habits.averageLeadDays)}</span>
          </li>
        </ul>
        {habits.heatmap.totalBookings > 0 && (
          // Inside a card like in Finanzas: empty cells are `--surface`, which
          // would vanish on the page background.
          <div className="max-w-3xl rounded-lg border border-border bg-card p-4">
            <WeekHourHeatmap grid={habits.heatmap} caption="Reservas del cliente por día de la semana y hora de inicio" />
          </div>
        )}
        <p className="text-xs text-ink-muted">
          Reservas de los últimos {habits.heatmap.windowDays} días, sin contar las canceladas.
        </p>
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Servicios">
          <ShareList items={mix.services} empty="Sin reservas todavía." />
          {mix.latestNewService && (
            <p className="text-xs text-ink-muted">
              Último servicio nuevo: {mix.latestNewService.name}, probado el {formatCrmDate(mix.latestNewService.firstVisitAt)}.
            </p>
          )}
        </Section>
        <Section title="Recursos">
          <ShareList items={mix.resources} empty="Sin reservas todavía." />
        </Section>
      </div>

      <Section title="Fiabilidad">
        <StatRow label="Fiabilidad">
          <StatTile
            label="Cancelaciones"
            value={stats.cancellationRate === null ? "—" : formatWholePercent(stats.cancellationRate)}
            hint={`${stats.bookingCounts.CANCELLED} de ${stats.bookingCounts.total} reservas`}
          />
          <StatTile
            label="No presentado"
            value={stats.noShowRate === null ? "—" : formatWholePercent(stats.noShowRate)}
            hint={`${stats.bookingCounts.NO_SHOW} en total`}
          />
          <StatTile label="Ausencias 12 meses" value={String(stats.noShowCountLast12Months)} hint="2 o más: poco fiable" />
          <StatTile
            label="Aviso medio al cancelar"
            value={formatNoticeHours(reliability.averageCancellationLeadHours)}
            hint={
              reliability.cancellationsMeasured > 0
                ? `aprox., sobre ${reliability.cancellationsMeasured} ${reliability.cancellationsMeasured === 1 ? "cancelación" : "cancelaciones"}`
                : undefined
            }
          />
        </StatRow>
      </Section>
    </div>
  );
}

/** Share of each service/resource as a labelled bar in the brand hue. */
function ShareList({ items, empty }: { items: CrmShare[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-ink-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.id} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-ink">{item.name}</span>
            <span className="shrink-0 text-xs text-ink-muted tabular-nums">
              {formatWholePercent(item.share)} · {item.count}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-brand-primary" style={{ width: `${Math.max(2, item.share * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
