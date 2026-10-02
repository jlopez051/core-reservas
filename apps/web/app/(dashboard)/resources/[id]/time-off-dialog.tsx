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
import { apiPost, isApiRequestError } from "@/lib/api-client";
import { timeOffRangeFromForm, type TimeOffFormValues } from "@/lib/time-off";
import type { CreatedTimeOffDto } from "@/types/resource";

/** Mirrors `TIME_OFF_REASON_MAX_LENGTH` in `apps/api/src/validation/resource-availability.rules.ts`. */
const REASON_MAX_LENGTH = 120;

/**
 * Adds a time-off period to a resource (Hito 21c,
 * `POST /api/resources/:id/time-off`). Whole days by default (holidays,
 * leave); untick to give hours. Dates and times are on the business's clock.
 * Bookings already inside the period are not touched: `onSaved` gets how
 * many there are so the sheet can say so.
 */
export function TimeOffDialog({
  open,
  onOpenChange,
  resourceId,
  timeZone,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resourceId: string;
  timeZone: string;
  onSaved: (overlappingBookingCount: number) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <TimeOffForm
            resourceId={resourceId}
            timeZone={timeZone}
            onCancel={() => onOpenChange(false)}
            onSaved={(count) => {
              onSaved(count);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TimeOffForm({
  resourceId,
  timeZone,
  onCancel,
  onSaved,
}: {
  resourceId: string;
  timeZone: string;
  onCancel: () => void;
  onSaved: (overlappingBookingCount: number) => void;
}) {
  const [values, setValues] = useState<TimeOffFormValues>({
    allDay: true,
    fromDate: "",
    toDate: "",
    fromTime: "09:00",
    toTime: "14:00",
  });
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function update(patch: Partial<TimeOffFormValues>) {
    setValues((current) => {
      const next = { ...current, ...patch };
      // Picking the first day fills an empty last day with the same date.
      if (patch.fromDate !== undefined && current.toDate === "") next.toDate = patch.fromDate;
      return next;
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const range = timeOffRangeFromForm(values, timeZone);
    if (!range.ok) {
      setError(range.message);
      return;
    }
    setSaving(true);
    try {
      const created = await apiPost<CreatedTimeOffDto>(`/api/resources/${resourceId}/time-off`, {
        startTime: range.startTime,
        endTime: range.endTime,
        ...(reason.trim().length > 0 ? { reason: reason.trim() } : {}),
      });
      onSaved(created.overlappingBookingCount);
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo guardar la ausencia.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Añadir ausencia</DialogTitle>
        <DialogDescription>
          Vacaciones, bajas o mantenimiento. No se podrá reservar en ese periodo; las reservas que ya existan se mantienen.
        </DialogDescription>
      </DialogHeader>

      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={values.allDay} onChange={(event) => update({ allDay: event.target.checked })} />
        Días completos
      </label>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="time-off-from" className="text-sm font-medium text-ink">
            Desde
          </label>
          <input
            id="time-off-from"
            type="date"
            className={inputClassName}
            value={values.fromDate}
            onChange={(event) => update({ fromDate: event.target.value })}
          />
          {!values.allDay && (
            <input
              type="time"
              aria-label="Hora de inicio"
              className={inputClassName}
              value={values.fromTime}
              onChange={(event) => update({ fromTime: event.target.value })}
            />
          )}
        </div>
        <div className="space-y-1">
          <label htmlFor="time-off-to" className="text-sm font-medium text-ink">
            {values.allDay ? "Hasta (incluido)" : "Hasta"}
          </label>
          <input
            id="time-off-to"
            type="date"
            className={inputClassName}
            value={values.toDate}
            onChange={(event) => update({ toDate: event.target.value })}
          />
          {!values.allDay && (
            <input
              type="time"
              aria-label="Hora de fin"
              className={inputClassName}
              value={values.toTime}
              onChange={(event) => update({ toTime: event.target.value })}
            />
          )}
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="time-off-reason" className="text-sm font-medium text-ink">
          Motivo <span className="font-normal text-ink-muted">(opcional, solo lo ve tu equipo; sin datos de salud)</span>
        </label>
        <input
          id="time-off-reason"
          type="text"
          maxLength={REASON_MAX_LENGTH}
          className={inputClassName}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>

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

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
