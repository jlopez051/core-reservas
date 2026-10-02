import Link from "next/link";
import { StatRow, StatTile } from "@/components/dashboard/primitives";
import { formatCurrencyAmount, formatHours, formatWholePercent } from "@/lib/finanzas-format";
import { amountDelta, rateDelta } from "@/lib/resource-format";
import type { ResourceInsightsDto } from "@/types/resource";
import {
  ResourceFreeSlots,
  ResourceHistory,
  ResourceServiceMixList,
  ResourceTopCustomers,
  ResourceUpcoming,
  ResourceWeekdayOccupancy,
} from "./resource-sheet-sections";

/**
 * Metrics and agenda of one resource (Hito 21b), shared by the resource
 * sheet and the staff sheet `/team/[id]` (Hito 21c: "un componente, dos
 * sitios"). Purely presentational: everything comes from
 * `GET /api/resources/:id/insights`.
 */
export function ResourceMetrics({ insights }: { insights: ResourceInsightsDto }) {
  const { kpis, currencyCode, timeZone } = insights;
  const { current, previous } = kpis;
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const weeks = Math.round(kpis.windowDays / 7);
  const versus = `frente a las ${weeks} anteriores`;

  return (
    <div className="space-y-8">
      {kpis.occupancyStatus === "no_business_hours" && (
        <p className="text-sm text-ink-muted">
          La ocupación y los huecos necesitan un horario de apertura que coincida con el del recurso. Revísalo en{" "}
          <Link href="/settings" className="underline underline-offset-2 hover:text-ink">
            Ajustes
          </Link>
          .
        </p>
      )}

      <div className="space-y-4">
        <StatRow label="Actividad del recurso">
          <StatTile
            label="Ocupación"
            value={current.occupancyRate === null ? "—" : formatWholePercent(current.occupancyRate)}
            delta={rateDelta(current.occupancyRate, previous.occupancyRate)}
            hint={`${formatHours(current.bookedHours)} vendidas`}
          />
          <StatTile label="Ingresos" value={money(current.income)} delta={amountDelta(current.income, previous.income)} hint={versus} />
          <StatTile
            label="Ticket medio"
            value={current.averageTicket === null ? "—" : money(current.averageTicket)}
            delta={
              current.averageTicket !== null && previous.averageTicket !== null
                ? amountDelta(current.averageTicket, previous.averageTicket)
                : undefined
            }
          />
          <StatTile
            label="Completadas"
            value={String(current.completedCount)}
            delta={amountDelta(current.completedCount, previous.completedCount)}
            hint="reservas"
          />
        </StatRow>
        <StatRow label="Clientes del recurso">
          <StatTile
            label="No presentados"
            value={current.noShowRate === null ? "—" : formatWholePercent(current.noShowRate)}
            delta={rateDelta(current.noShowRate, previous.noShowRate)}
          />
          <StatTile
            label="Clientes"
            value={String(current.uniqueCustomers)}
            delta={amountDelta(current.uniqueCustomers, previous.uniqueCustomers)}
            hint="distintos"
          />
          <StatTile
            label="Repiten"
            value={current.returningCustomerRate === null ? "—" : formatWholePercent(current.returningCustomerRate)}
            delta={rateDelta(current.returningCustomerRate, previous.returningCustomerRate)}
            hint="ya habían venido"
          />
          <StatTile
            label="Próximos 7 días"
            value={String(insights.upcoming.length)}
            hint={insights.upcoming.length === 1 ? "reserva" : "reservas"}
          />
        </StatRow>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <ResourceUpcoming entries={insights.upcoming} timeZone={timeZone} currencyCode={currencyCode} />
        </div>
        <div className="xl:col-span-2">
          <ResourceFreeSlots days={insights.freeSlots} timeZone={timeZone} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <ResourceWeekdayOccupancy rows={kpis.byWeekday} windowDays={kpis.windowDays} />
        <ResourceServiceMixList mix={insights.serviceMix} currencyCode={currencyCode} />
        <ResourceTopCustomers customers={insights.topCustomers} currencyCode={currencyCode} />
      </div>

      <ResourceHistory history={insights.history} timeZone={timeZone} currencyCode={currencyCode} />
    </div>
  );
}
