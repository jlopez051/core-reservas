"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { Section } from "@/components/dashboard/primitives";
import { apiDelete, isApiRequestError } from "@/lib/api-client";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import { formatTimeOffRange } from "@/lib/time-off";
import { summarizeWeeklyHours } from "@/lib/weekly-hours";
import type { ResourceDto, WeeklyHoursDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import { ResourceScheduleDialog } from "./resource-schedule-dialog";
import { TimeOffDialog } from "./time-off-dialog";

/** A time-off period as the sheet receives it. */
interface TimeOffEntry {
  id: string;
  startTime: string;
  endTime: string;
  reason: string | null;
}

/**
 * "Disponibilidad" block of the resource sheet (Hito 21c,
 * `docs/hitos/21c_recursos_fase2.md`): own hours (or "the business hours"),
 * services it offers (or "all") and upcoming time off. Admins edit hours and
 * services in one dialog and add or remove time off; staff only read.
 * Every change calls `onChanged` so the page reloads the sheet: occupancy and
 * free slots depend on all three.
 */
export function ResourceAvailability({
  resource,
  services,
  timeOff,
  timeZone,
  onChanged,
}: {
  resource: ResourceDto;
  /** Every service of the tenant (`GET /api/services`), or `null` while loading / on error. */
  services: ServiceDto[] | null;
  timeOff: TimeOffEntry[];
  timeZone: string;
  onChanged: () => void;
}) {
  const schedule = useTenantSchedule();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [timeOffOpen, setTimeOffOpen] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const businessHours = (schedule?.businessHours ?? null) as WeeklyHoursDto | null;
  const hoursLines = summarizeWeeklyHours(resource.workingHours ?? businessHours);
  const serviceNames =
    resource.serviceIds.length === 0 || !services
      ? null
      : services.filter((service) => resource.serviceIds.includes(service.id)).map((service) => service.name);

  async function removeTimeOff(entry: TimeOffEntry) {
    setActionError(null);
    setNotice(null);
    setRemovingId(entry.id);
    try {
      await apiDelete<{ id: string }>(`/api/resources/${resource.id}/time-off/${entry.id}`);
      onChanged();
    } catch (err) {
      setActionError(isApiRequestError(err) ? err.message : "No se pudo quitar la ausencia.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <Section
      title="Disponibilidad"
      action={
        <RoleGate allow={["TENANT_ADMIN"]}>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setScheduleOpen(true)}>
              Horario y servicios
            </Button>
            <Button variant="outline" size="sm" onClick={() => setTimeOffOpen(true)}>
              Añadir ausencia
            </Button>
          </div>
        </RoleGate>
      }
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Horario</p>
          {hoursLines.length === 0 ? (
            <p className="text-sm text-ink-muted">Sin horario configurado.</p>
          ) : (
            <ul className="space-y-0.5 text-sm text-ink">
              {hoursLines.map((line) => (
                <li key={line} className="mood-figure">
                  {line}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-ink-muted">
            {resource.workingHours ? "Horario propio, dentro del horario del negocio." : "El del negocio."}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Servicios</p>
          {serviceNames === null ? (
            <p className="text-sm text-ink">{resource.serviceIds.length === 0 ? "Todos los servicios" : "Cargando…"}</p>
          ) : (
            <ul className="space-y-0.5 text-sm text-ink">
              {serviceNames.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Ausencias</p>
          {timeOff.length === 0 ? (
            <p className="text-sm text-ink-muted">Ninguna prevista.</p>
          ) : (
            <ul className="divide-y divide-border">
              {timeOff.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-1.5">
                  <div className="min-w-0">
                    <p className="text-sm text-ink">{formatTimeOffRange(entry.startTime, entry.endTime, timeZone)}</p>
                    {entry.reason && <p className="truncate text-xs text-ink-muted">{entry.reason}</p>}
                  </div>
                  <RoleGate allow={["TENANT_ADMIN"]}>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={removingId === entry.id}
                      onClick={() => void removeTimeOff(entry)}
                      aria-label={`Quitar la ausencia ${formatTimeOffRange(entry.startTime, entry.endTime, timeZone)}`}
                    >
                      {removingId === entry.id ? "…" : "Quitar"}
                    </Button>
                  </RoleGate>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {notice && <p className="text-sm text-ink-muted">{notice}</p>}
      {actionError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {actionError}
        </p>
      )}

      <ResourceScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        resource={resource}
        services={services}
        businessHours={businessHours}
        onSaved={() => onChanged()}
      />
      <TimeOffDialog
        open={timeOffOpen}
        onOpenChange={setTimeOffOpen}
        resourceId={resource.id}
        timeZone={timeZone}
        onSaved={(overlapping) => {
          setNotice(
            overlapping === 0
              ? null
              : `Hay ${overlapping === 1 ? "1 reserva" : `${overlapping} reservas`} en ese periodo. Siguen en pie: revísalas en la agenda.`,
          );
          onChanged();
        }}
      />
    </Section>
  );
}
