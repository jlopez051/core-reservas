import { Section, StatRow, StatTile } from "@/components/dashboard/primitives";
import {
  describeExpectedVisit,
  describeSpendPercentile,
  describeTicketDifference,
  formatCrmDate,
  formatDecimal,
  formatVisitFrequency,
} from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import type { CrmUserProfileDto } from "@/types/crm";

/**
 * "Resumen" tab of the customer profile (Hito 20g §2): value, relationship,
 * expected next visit and the comparison with the rest of the customers.
 */
export function ClientSummaryTab({ profile }: { profile: CrmUserProfileDto }) {
  const { stats, insights, currencyCode, user } = profile;
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const expected = describeExpectedVisit(insights.expectedVisit);
  const percentile = describeSpendPercentile(insights.comparison.spendPercentile);
  const ticketDifference = describeTicketDifference(insights.comparison.ticketDifferenceRate);

  return (
    <div className="space-y-8">
      <Section title="Valor">
        <StatRow label="Valor del cliente">
          <StatTile
            label="Gasto total"
            value={money(stats.totalSpent)}
            hint={`${stats.visitCount} ${stats.visitCount === 1 ? "visita" : "visitas"}`}
          />
          <StatTile label="Gasto 12 meses" value={money(insights.spentLast12Months)} />
          <StatTile
            label="Ticket medio"
            value={stats.averageTicket === null ? "—" : money(stats.averageTicket)}
            hint={ticketDifference ?? undefined}
          />
          <StatTile
            label="Valor estimado 12 meses"
            value={insights.estimatedAnnualValue === null ? "—" : money(insights.estimatedAnnualValue)}
            hint={
              insights.estimatedAnnualValue === null
                ? "se calcula a partir de 3 visitas"
                : `estimación: ${formatDecimal(insights.estimatedVisitsPerYear ?? 0)} visitas al año a su ritmo`
            }
          />
        </StatRow>
      </Section>

      <Section title="Relación">
        <StatRow label="Relación con el negocio">
          <StatTile
            label="Cliente desde"
            value={formatCrmDate(user.createdAt)}
            hint={stats.firstVisitAt ? `primera visita ${formatCrmDate(stats.firstVisitAt)}` : "sin visitas aún"}
          />
          <StatTile
            label="Última visita"
            value={formatCrmDate(stats.lastVisitAt)}
            hint={stats.lastVisitAt ? `hace ${stats.daysInactive} ${stats.daysInactive === 1 ? "día" : "días"}` : undefined}
          />
          <StatTile label="Frecuencia" value={formatVisitFrequency(stats.averageDaysBetweenVisits)} />
          <StatTile label="Próxima visita esperada" value={expected.value} hint={expected.hint} />
        </StatRow>
      </Section>

      <Section title="Comparado con tus clientes">
        {percentile === null && ticketDifference === null ? (
          <p className="text-sm text-ink-muted">
            {stats.visitCount === 0
              ? "Aparecerá cuando tenga su primera visita completada."
              : "Hace falta un mínimo de 5 clientes con visitas para comparar."}
          </p>
        ) : (
          <ul className="space-y-1.5 text-sm text-ink">
            {percentile && <li>{percentile}.</li>}
            {ticketDifference && insights.comparison.businessAverageTicket !== null && stats.averageTicket !== null && (
              <li>
                Ticket medio de {money(stats.averageTicket)}, {ticketDifference} ({money(insights.comparison.businessAverageTicket)}).
              </li>
            )}
            <li className="text-xs text-ink-muted">
              Sobre {insights.comparison.customersCompared} clientes con al menos una visita completada.
            </li>
          </ul>
        )}
      </Section>
    </div>
  );
}
