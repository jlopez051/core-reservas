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
import { formatCurrencyAmount, formatHours, formatWholePercent } from "@/lib/finanzas-format";
import { amountDelta, rateDelta } from "@/lib/resource-format";
import { fetchResourceInsights } from "@/lib/resource-insights-api";
import type { ResourceDto, ResourceInsightsDto } from "@/types/resource";
import { ResourceFormDialog } from "../resource-form-dialog";
import {
  ResourceFreeSlots,
  ResourceHistory,
  ResourceServiceMixList,
  ResourceTopCustomers,
  ResourceUpcoming,
  ResourceWeekdayOccupancy,
} from "./resource-sheet-sections";

/**
 * `/resources/[id]` — sheet of one `Resource` (Hito 21b,
 * `docs/hitos/21b_ficha_recursos.md`): KPIs of the last 4 weeks against the
 * 4 before, agenda for 7 days (upcoming bookings and free slots), occupancy
 * by weekday, services it delivered, top customers (linked to the CRM sheet)
 * and the booking history. All figures come from
 * `GET /api/resources/:id/insights`; a resource of another tenant is a `404`,
 * shown as "no encontrado". Layout uses the shared pieces of Hito 21a §6.
 */
export default function ResourceSheetPage() {
  const { id } = useParams<{ id: string }>();
  const [insights, setInsights] = useState<ResourceInsightsDto | null>(null);
  const [resource, setResource] = useState<ResourceDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [data, row] = await Promise.all([fetchResourceInsights(id), apiGet<ResourceDto>(`/api/resources/${id}`)]);
        if (!cancelled) {
          setInsights(data);
          setResource(row);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("No se encontró el recurso o no se pudo cargar su ficha.");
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
          name={insights.resource.name}
          initials={getInitials(insights.resource.name)}
          meta={[`Alta ${formatCrmDate(insights.resource.createdAt)}`, `Cifras de las últimas ${weeks} semanas`]}
          status={
            insights.resource.isActive ? undefined : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Desactivado</span>
            )
          }
          actions={
            resource && (
              <RoleGate allow={["TENANT_ADMIN"]}>
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  Editar
                </Button>
              </RoleGate>
            )
          }
        />
      </div>

      {kpis.occupancyStatus === "no_business_hours" && (
        <p className="text-sm text-ink-muted">
          La ocupación y los huecos necesitan el horario de apertura del negocio. Configúralo en{" "}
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

      <ResourceFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        resource={resource}
        onSaved={(saved) => {
          setResource(saved);
          setReloadKey((k) => k + 1);
        }}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/resources" className="text-sm text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">
      ← Recursos
    </Link>
  );
}
