"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { EntityHeader, Section, StatRow, StatTile } from "@/components/dashboard/primitives";
import { useCan } from "@/hooks/use-can";
import { apiGet } from "@/lib/api-client";
import { formatCrmDate } from "@/lib/crm-format";
import { fetchResourceInsights } from "@/lib/resource-insights-api";
import type { OperatorActivityDto, OperatorDto } from "@/types/operator";
import type { ResourceDto, ResourceInsightsDto } from "@/types/resource";
import { ResourceMetrics } from "../../resources/[id]/resource-metrics";
import { StaffProfileForm } from "./staff-profile-form";

const ROLE_LABELS: Record<OperatorDto["role"], string> = {
  TENANT_ADMIN: "Administrador",
  TENANT_STAFF: "Personal",
};

interface StaffSheetData {
  operator: OperatorDto;
  operators: OperatorDto[];
  activity: OperatorActivityDto;
  resources: ResourceDto[];
  insights: ResourceInsightsDto | null;
}

/**
 * `/team/[id]` — sheet of one member of the team (Hito 21c,
 * `docs/hitos/21c_recursos_fase2.md`): account data, visible name and the
 * agenda (`Resource`) the account works as, CRM notes written, and, when an
 * agenda is linked, the same metrics block as the resource sheet
 * (`ResourceMetrics`). Admin only, like every `/api/operators` endpoint; a
 * `TENANT_STAFF` gets the same "sin permiso" message as `/team`.
 */
export default function StaffSheetPage() {
  const { id } = useParams<{ id: string }>();
  const isAdmin = useCan("TENANT_ADMIN");
  const [data, setData] = useState<StaffSheetData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(isAdmin);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function load() {
      try {
        const [operator, operators, activity, resources] = await Promise.all([
          apiGet<OperatorDto>(`/api/operators/${id}`),
          apiGet<OperatorDto[]>("/api/operators"),
          apiGet<OperatorActivityDto>(`/api/operators/${id}/activity`),
          apiGet<ResourceDto[]>("/api/resources"),
        ]);
        const insights = operator.resourceId ? await fetchResourceInsights(operator.resourceId).catch(() => null) : null;
        if (!cancelled) {
          setData({ operator, operators, activity, resources, insights });
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("No se encontró esta persona o no se pudo cargar su ficha.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, isAdmin, reloadKey]);

  if (!isAdmin) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-ink-muted">
          No tienes permiso para ver esta sección. Solo un Administrador puede gestionar el equipo.
        </p>
      </div>
    );
  }

  if (isLoading && !data) {
    return <p className="text-sm text-ink-muted">Cargando…</p>;
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      </div>
    );
  }

  const { operator, operators, activity, resources, insights } = data;
  const name = operator.displayName ?? operator.email;
  const linkedResource = resources.find((resource) => resource.id === operator.resourceId) ?? null;
  // Resources another account already works as cannot be picked again (`Operator.resourceId` is unique).
  const takenByOthers = new Set(
    operators.filter((other) => other.id !== operator.id && other.resourceId !== null).map((other) => other.resourceId as string),
  );
  const linkableResources = resources.filter((resource) => !takenByOthers.has(resource.id));

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackLink />
        <EntityHeader
          name={name}
          initials={getInitials(name)}
          meta={[
            ROLE_LABELS[operator.role],
            ...(operator.displayName ? [operator.email] : []),
            `Alta ${formatCrmDate(operator.createdAt)}`,
          ]}
          status={
            operator.isActive ? undefined : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Desactivado</span>
            )
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Section title="Ficha">
          <StaffProfileForm
            operator={operator}
            resources={linkableResources}
            onSaved={() => setReloadKey((key) => key + 1)}
          />
        </Section>

        <Section title="Actividad en el panel">
          <StatRow>
            <StatTile label="Notas de CRM" value={String(activity.notesWritten)} hint="escritas en total" />
            <StatTile
              label={`Últimos ${activity.windowDays} días`}
              value={String(activity.notesInWindow)}
              hint={activity.lastNoteAt ? `última el ${formatCrmDate(activity.lastNoteAt)}` : "sin notas"}
            />
          </StatRow>
          <p className="text-xs text-ink-muted">
            Las reservas no guardan quién las creó o confirmó, así que por ahora las notas son la única actividad por
            persona.
          </p>
        </Section>
      </div>

      {linkedResource && insights ? (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
            <h2 className="mood-heading text-base text-ink">Agenda: {linkedResource.name}</h2>
            <Link href={`/resources/${linkedResource.id}`} className="text-sm text-ink-muted underline-offset-2 hover:underline">
              Horario, servicios y ausencias
            </Link>
          </div>
          <ResourceMetrics insights={insights} />
        </div>
      ) : (
        <p className="text-sm text-ink-muted">
          Sin agenda vinculada. Si esta persona recibe reservas, vincúlala a su recurso en la ficha de arriba para ver
          aquí su ocupación, ingresos y clientes.
        </p>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/team" className="text-sm text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">
      ← Equipo
    </Link>
  );
}
