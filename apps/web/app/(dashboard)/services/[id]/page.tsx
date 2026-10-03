"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { EntityHeader, StatRow, StatTile } from "@/components/dashboard/primitives";
import { apiGet } from "@/lib/api-client";
import { formatCrmDate } from "@/lib/crm-format";
import { formatCurrencyAmount, formatWholePercent } from "@/lib/finanzas-format";
import { amountDelta, rateDelta } from "@/lib/resource-format";
import { fetchServiceInsights } from "@/lib/service-insights-api";
import type { ServiceAgendaEntry, ServiceDto, ServiceInsightsDto } from "@/types/service";
import { ResourceHistory, ResourceTopCustomers, ResourceUpcoming } from "../../resources/[id]/resource-sheet-sections";
import { ServiceFormDialog } from "../service-form-dialog";
import { RevenueTrendSection } from "@/components/dashboard/charts/revenue-trend-section";
import { ServiceResourceMixList } from "./service-sheet-sections";

/** The agenda's second line on this sheet is who delivers the booking. */
const resourceDetail = (entry: ServiceAgendaEntry) => entry.resourceName;

/**
 * `/services/[id]` — sheet of one `Service` (Hito 23a,
 * `docs/hitos/23a_servicios_productos_propuesta.md`): KPIs of the last 4
 * weeks against the 4 before, income trend, who delivers it, top customers
 * (linked to the CRM sheet), upcoming bookings and the history. Everything
 * comes from `GET /api/services/:id/insights`; a service of another tenant
 * is a `404`, shown as "no encontrado". Same layout as the resource sheet.
 */
export default function ServiceSheetPage() {
  const { id } = useParams<{ id: string }>();
  const [insights, setInsights] = useState<ServiceInsightsDto | null>(null);
  const [service, setService] = useState<ServiceDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [data, row] = await Promise.all([fetchServiceInsights(id), apiGet<ServiceDto>(`/api/services/${id}`)]);
        if (!cancelled) {
          setInsights(data);
          setService(row);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("No se encontró el servicio o no se pudo cargar su ficha.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (isLoading && !insights) {
    return <p className="text-sm text-ink-muted">Cargando…</p>;
  }

  if (!insights) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      </div>
    );
  }

  const { kpis, currencyCode, timeZone } = insights;
  const { current, previous } = kpis;
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const weeks = Math.round(kpis.windowDays / 7);
  const versus = `frente a las ${weeks} anteriores`;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackLink />
        <EntityHeader
          name={insights.service.name}
          initials={getInitials(insights.service.name)}
          imageUrl={insights.service.imageUrl}
          meta={[
            `${insights.service.durationMin} min`,
            money(insights.service.price),
            `Alta ${formatCrmDate(insights.service.createdAt)}`,
            `Cifras de las últimas ${weeks} semanas`,
          ]}
          status={
            insights.service.isActive ? undefined : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Desactivado</span>
            )
          }
          actions={
            service && (
              <RoleGate allow={["TENANT_ADMIN"]}>
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  Editar
                </Button>
              </RoleGate>
            )
          }
        >
          {insights.service.description && (
            <p className="max-w-prose whitespace-pre-line pt-1 text-sm text-ink">{insights.service.description}</p>
          )}
        </EntityHeader>
      </div>

      <div className="space-y-4">
        <StatRow label="Ventas del servicio">
          <StatTile label="Ingresos" value={money(current.income)} delta={amountDelta(current.income, previous.income)} hint={versus} />
          <StatTile
            label="Completadas"
            value={String(current.completedCount)}
            delta={amountDelta(current.completedCount, previous.completedCount)}
            hint="reservas"
          />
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
            label="Peso en tus ingresos"
            value={current.incomeShare === null ? "—" : formatWholePercent(current.incomeShare)}
            delta={rateDelta(current.incomeShare, previous.incomeShare)}
            hint="de lo cobrado en reservas"
          />
        </StatRow>
        <StatRow label="Clientes del servicio">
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
            hint="ya lo habían reservado"
          />
          <StatTile
            label="No presentados"
            value={current.noShowRate === null ? "—" : formatWholePercent(current.noShowRate)}
            delta={rateDelta(current.noShowRate, previous.noShowRate)}
          />
          <StatTile
            label="Cancelaciones"
            value={current.cancellationRate === null ? "—" : formatWholePercent(current.cancellationRate)}
            delta={rateDelta(current.cancellationRate, previous.cancellationRate)}
          />
        </StatRow>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <RevenueTrendSection trend={insights.revenueTrend} currencyCode={currencyCode} caption="Ingresos del servicio" />
        </div>
        <div className="xl:col-span-2">
          <ResourceUpcoming
            entries={insights.upcoming}
            timeZone={timeZone}
            currencyCode={currencyCode}
            days={14}
            detail={resourceDetail}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <ServiceResourceMixList mix={insights.resourceMix} currencyCode={currencyCode} />
        <ResourceTopCustomers customers={insights.topCustomers} currencyCode={currencyCode} />
      </div>

      <ResourceHistory
        history={insights.history}
        timeZone={timeZone}
        currencyCode={currencyCode}
        detail={resourceDetail}
        detailHeader="Recurso"
        caption="Historial de reservas del servicio"
      />

      <ServiceFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        service={service}
        onSaved={(saved) => {
          setService(saved);
          setReloadKey((k) => k + 1);
        }}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/services" className="text-sm text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">
      ← Servicios
    </Link>
  );
}
