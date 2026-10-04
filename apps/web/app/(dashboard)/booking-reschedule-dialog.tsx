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
import { assessBusinessHours, describeOutsideHours } from "@/lib/business-hours-check";
import { bookingDurationMinutes, rescheduledEnd, rescheduleErrorMessage } from "@/lib/booking-reschedule";
import { closureAtInstant } from "@/lib/closures";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import type { BookingDto } from "@/types/booking";

/** `yyyy-MM-ddTHH:mm` in the browser's clock, the shape `<input type="datetime-local">` reads and writes. */
function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * "Cambiar hora" for one booking (Hito 26d). Same resource, service and duration; only the start changes.
 * Sends `PATCH /api/bookings/:id/time` with `expectedStartTime` = the start this card showed, so a booking
 * moved meanwhile by someone else (or by the customer) gets a `409` instead of being overwritten.
 *
 * Like "Nueva reserva", the panel never blocks a time outside opening hours or on a closed day: it says so
 * under the field and lets the operator go ahead. A confirmed booking emails the customer the new time.
 *
 * Mounted only while open, so its state starts from the booking every time.
 *
 * @param booking - The row as rendered.
 * @param onClose - Close without changes.
 * @param onSaved - The server's copy of the moved booking.
 */
export function BookingRescheduleDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: BookingDto;
  onClose: () => void;
  onSaved: (booking: BookingDto) => void;
}) {
  const schedule = useTenantSchedule();
  const [value, setValue] = useState(() => toDateTimeLocalValue(new Date(booking.startTime)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const newStart = new Date(value);
  const validStart = value !== "" && !Number.isNaN(newStart.getTime());
  const unchanged = validStart && newStart.getTime() === Date.parse(booking.startTime);
  const durationMin = bookingDurationMinutes(booking.startTime, booking.endTime);

  let warning: string | null = null;
  if (validStart && !unchanged && schedule) {
    const closure = closureAtInstant(schedule.closures, schedule.timezone, newStart);
    if (closure) {
      warning = "Ese día el negocio está cerrado.";
    } else {
      const assessment = assessBusinessHours(
        schedule.businessHours,
        schedule.timezone,
        newStart,
        rescheduledEnd(booking.startTime, booking.endTime, newStart),
      );
      if (assessment.status === "outside") {
        warning = describeOutsideHours(assessment);
      }
    }
  }

  async function save() {
    if (!validStart || unchanged) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await apiPatch<BookingDto>(`/api/bookings/${booking.id}/time`, {
        startTime: newStart.toISOString(),
        expectedStartTime: booking.startTime,
      });
      onSaved(saved);
    } catch (err) {
      setError(
        isApiRequestError(err) ? rescheduleErrorMessage(err.code, err.status) : rescheduleErrorMessage(null, null),
      );
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <DialogHeader>
            <DialogTitle>Cambiar hora</DialogTitle>
            <DialogDescription>
              Mismo recurso y servicio. La reserva mantiene su duración ({durationMin} min)
              {booking.status === "CONFIRMED" ? " y el cliente recibe un email con la nueva hora." : "."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="reschedule-start" className="text-sm font-medium text-ink">
              Nueva hora de inicio
            </label>
            <input
              id="reschedule-start"
              type="datetime-local"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            {warning ? <p className="text-xs text-ink-muted">{warning} Puedes cambiarla igualmente.</p> : null}
            {error ? (
              <p role="alert" className="text-xs text-status-cancelled">
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Volver
            </Button>
            <Button type="submit" disabled={saving || !validStart || unchanged}>
              {saving ? "Guardando…" : "Guardar nueva hora"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
