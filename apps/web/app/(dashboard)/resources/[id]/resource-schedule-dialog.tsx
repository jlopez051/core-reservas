"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { apiPatch, isApiRequestError } from "@/lib/api-client";
import { WEEKDAY_LONG, hoursFromRows, rowsFromHours, type WeeklyHoursRow } from "@/lib/weekly-hours";
import type { ResourceDto, WeeklyHoursDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";

/**
 * Edits the own hours and the offered services of a resource (Hito 21c) in
 * one `PATCH /api/resources/:id { workingHours, serviceIds }`. "Horario del
 * negocio" sends `workingHours: null`; "Todos los servicios" sends
 * `serviceIds: []`. The API re-validates both
 * (`apps/api/src/schemas/resource.schema.ts`).
 */
export function ResourceScheduleDialog({
  open,
  onOpenChange,
  resource,
  services,
  businessHours,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: ResourceDto;
  services: ServiceDto[] | null;
  businessHours: WeeklyHoursDto | null;
  onSaved: (resource: ResourceDto) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {/* Mounted only while open, so every opening starts from the saved values. */}
        {open && (
          <ScheduleForm
            resource={resource}
            services={services}
            businessHours={businessHours}
            onCancel={() => onOpenChange(false)}
            onSaved={(saved) => {
              onSaved(saved);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ScheduleForm({
  resource,
  services,
  businessHours,
  onCancel,
  onSaved,
}: {
  resource: ResourceDto;
  services: ServiceDto[] | null;
  businessHours: WeeklyHoursDto | null;
  onCancel: () => void;
  onSaved: (resource: ResourceDto) => void;
}) {
  const [ownHours, setOwnHours] = useState(resource.workingHours !== null);
  const [rows, setRows] = useState<WeeklyHoursRow[]>(() => rowsFromHours(resource.workingHours, businessHours));
  const [allServices, setAllServices] = useState(resource.serviceIds.length === 0);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(resource.serviceIds));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateRow(index: number, patch: Partial<WeeklyHoursRow>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function toggleService(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    let workingHours: WeeklyHoursDto | null = null;
    if (ownHours) {
      const result = hoursFromRows(rows);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      workingHours = result.hours;
    }
    if (!allServices && selected.size === 0) {
      setError("Marca al menos un servicio, o elige «Todos los servicios».");
      return;
    }
    setSaving(true);
    try {
      const saved = await apiPatch<ResourceDto>(`/api/resources/${resource.id}`, {
        workingHours,
        serviceIds: allServices ? [] : [...selected],
      });
      onSaved(saved);
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Horario y servicios</DialogTitle>
        <DialogDescription>
          Las reservas fuera de este horario o de un servicio que no presta se rechazan, en el panel y en la web.
        </DialogDescription>
      </DialogHeader>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Horario</legend>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="radio" name="hours-mode" checked={!ownHours} onChange={() => setOwnHours(false)} />
          El del negocio
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="radio" name="hours-mode" checked={ownHours} onChange={() => setOwnHours(true)} />
          Horario propio
        </label>
        {ownHours && (
          <div className="space-y-1.5 rounded-md border border-border p-3">
            {rows.map((row, index) => (
              <div key={row.weekday} className="grid grid-cols-[7rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(event) => updateRow(index, { enabled: event.target.checked })}
                  />
                  {WEEKDAY_LONG[row.weekday]}
                </label>
                <input
                  type="time"
                  aria-label={`${WEEKDAY_LONG[row.weekday]}, inicio`}
                  className={timeInputClassName}
                  value={row.open}
                  disabled={!row.enabled}
                  onChange={(event) => updateRow(index, { open: event.target.value })}
                />
                <span className="text-sm text-ink-muted">a</span>
                <input
                  type="time"
                  aria-label={`${WEEKDAY_LONG[row.weekday]}, fin`}
                  className={timeInputClassName}
                  value={row.close}
                  disabled={!row.enabled}
                  onChange={(event) => updateRow(index, { close: event.target.value })}
                />
              </div>
            ))}
            <p className="text-xs text-ink-muted">Solo cuenta la parte que cae dentro del horario del negocio.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Servicios</legend>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="radio" name="services-mode" checked={allServices} onChange={() => setAllServices(true)} />
          Todos los servicios
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="radio" name="services-mode" checked={!allServices} onChange={() => setAllServices(false)} />
          Solo algunos
        </label>
        {!allServices && (
          <div className="space-y-1 rounded-md border border-border p-3">
            {services === null ? (
              <p className="text-sm text-ink-muted">No se pudo cargar la lista de servicios.</p>
            ) : (
              services.map((service) => (
                <label key={service.id} className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" checked={selected.has(service.id)} onChange={() => toggleService(service.id)} />
                  {service.name}
                  {!service.isActive && <span className="text-xs text-ink-muted">(desactivado)</span>}
                </label>
              ))
            )}
          </div>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-status-cancelled">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

const timeInputClassName =
  "w-full min-w-0 rounded-md border border-input bg-background px-2 py-1 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
