"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { EntityHeader } from "@/components/dashboard/primitives";
import { apiGet } from "@/lib/api-client";
import { formatCrmDate } from "@/lib/crm-format";
import { fetchResourceInsights } from "@/lib/resource-insights-api";
import type { ResourceDto, ResourceInsightsDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import { RESOURCE_KIND_LABELS, ResourceFormDialog } from "../resource-form-dialog";
import { ResourceAvailability } from "./resource-availability";
import { ResourceMetrics } from "./resource-metrics";

/**
 * `/resources/[id]` — sheet of one `Resource` (Hito 21b,
 * `docs/hitos/21b_ficha_recursos.md`): KPIs of the last 4 weeks against the
 * 4 before, agenda for 7 days (upcoming bookings and free slots), occupancy
 * by weekday, services it delivered, top customers (linked to the CRM sheet)
 * and the booking history. All figures come from
 * `GET /api/resources/:id/insights`; a resource of another tenant is a `404`,
 * shown as "no encontrado". Layout uses the shared pieces of Hito 21a §6.
 * Hito 21c adds the "Disponibilidad" block (own hours, services, time off)
 * and moves the metrics into `ResourceMetrics`, shared with `/team/[id]`.
 */
export default function ResourceSheetPage() {
  const { id } = useParams<{ id: string }>();
  const [insights, setInsights] = useState<ResourceInsightsDto | null>(null);
  const [resource, setResource] = useState<ResourceDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [services, setServices] = useState<ServiceDto[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [data, row, serviceList] = await Promise.all([
          fetchResourceInsights(id),
          apiGet<ResourceDto>(`/api/resources/${id}`),
          apiGet<ServiceDto[]>("/api/services").catch(() => null),
        ]);
        if (!cancelled) {
          setInsights(data);
          setResource(row);
          setServices(serviceList);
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

  const weeks = Math.round(insights.kpis.windowDays / 7);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackLink />
        <EntityHeader
          name={insights.resource.name}
          initials={getInitials(insights.resource.name)}
          meta={[
            RESOURCE_KIND_LABELS[insights.resource.kind],
            `Alta ${formatCrmDate(insights.resource.createdAt)}`,
            `Cifras de las últimas ${weeks} semanas`,
          ]}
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

      {resource && (
        <ResourceAvailability
          resource={resource}
          services={services}
          timeOff={insights.upcomingTimeOff}
          timeZone={insights.timeZone}
          onChanged={() => setReloadKey((k) => k + 1)}
        />
      )}

      <ResourceMetrics insights={insights} />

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
