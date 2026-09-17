"use client";

import { useEffect } from "react";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useZodForm } from "@/hooks/use-zod-form";
import { apiPost, isApiRequestError } from "@/lib/api-client";
import type { BookingDto } from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";

/**
 * Client-side form-state schema for `POST /api/bookings`. Re-read
 * `apps/api/src/schemas/booking.schema.ts#createBookingSchema` directly
 * before writing this (root CLAUDE.md section 5, "no invented APIs"):
 * `{ userId, resourceId, serviceId, startTime, endTime }`, `userId`/
 * `resourceId`/`serviceId` are UUIDs, `endTime` must be strictly after
 * `startTime`.
 *
 * IMPORTANT deviation from a literal `z.coerce.date()` mirror (documented,
 * not silent — see task brief's instruction to flag anything that doesn't
 * fit as described): the shared `hooks/use-zod-form.ts#useZodForm` types
 * `useForm` with `z.infer<TSchema>` (the schema's OUTPUT type). If
 * `startTime`/`endTime` used `z.coerce.date()` here, the form's typed
 * values would be `Date`, but `<input type="datetime-local">` always
 * reports a STRING via the DOM — a real type/runtime mismatch for RHF's
 * uncontrolled `register()`, which `/resources`/`/services` never hit
 * because their fields have no input/output type gap. Keeping this
 * schema's `startTime`/`endTime` as validated STRINGS (output === input)
 * avoids that mismatch entirely; the conversion to a `Date`-shaped ISO
 * value happens once, in `onValid`, right before the request — the
 * validation RULE (valid date, end strictly after start) is identical to
 * the backend's `isEndAfterStart`, just expressed without `z.coerce`.
 */
const bookingFormSchema = z
  .object({
    userId: z.string().min(1, "Selecciona un cliente."),
    resourceId: z.string().min(1, "Selecciona un recurso."),
    serviceId: z.string().min(1, "Selecciona un servicio."),
    startTime: z
      .string()
      .min(1, "La hora de inicio es obligatoria.")
      .refine((value) => !Number.isNaN(new Date(value).getTime()), { message: "Fecha/hora de inicio no válida." }),
    endTime: z
      .string()
      .min(1, "La hora de fin es obligatoria.")
      .refine((value) => !Number.isNaN(new Date(value).getTime()), { message: "Fecha/hora de fin no válida." }),
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: "La hora de fin debe ser estrictamente posterior a la hora de inicio.",
    path: ["endTime"],
  });

type BookingFormValues = z.infer<typeof bookingFormSchema>;

/** `yyyy-MM-ddTHH:mm` — the exact string shape `<input type="datetime-local">`
 * reads/writes, in local time (never UTC/`toISOString()`, which would shift
 * the displayed hour). */
function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function BookingFormDialog({
  open,
  onOpenChange,
  users,
  resources,
  services,
  /** The dashboard's currently-selected date (`app/(dashboard)/page.tsx`) —
   * used only to prefill a sensible default start/end time, so "Nueva
   * reserva" from a given day doesn't default to "now" on an unrelated day. */
  defaultDate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Full `User[]` for the client select — `/api/users` has no
   * `isActive` filter (no such field on `User`), so every client is a
   * valid option. */
  users: UserDto[];
  /** `Resource[]` for the resource select — `GET /api/resources` already
   * only ever returns `isActive: true` rows (verified in Hito 7 Tanda 1),
   * so this list needs no further filtering here. */
  resources: ResourceDto[];
  /** Same as `resources`: `GET /api/services` already only returns active
   * services. */
  services: ServiceDto[];
  defaultDate: Date;
  onSaved: (booking: BookingDto) => void;
}) {
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(bookingFormSchema, {
    defaultValues: { userId: "", resourceId: "", serviceId: "", startTime: "", endTime: "" },
  });

  // Same shape as `/resources`/`/services`/`/clients`' form dialogs: `reset()`
  // is a react-hook-form method, not this component's own `useState` setter,
  // so it doesn't trip `react-hooks/set-state-in-effect` — a local `useState`
  // for a form-banner error WOULD (verified while lint-cleaning this tanda),
  // so server errors are surfaced through RHF's own `setError` channel
  // instead (see `onValid` below), same pattern `client-form-dialog.tsx` uses.
  useEffect(() => {
    if (open) {
      const start = new Date(defaultDate);
      start.setHours(9, 0, 0, 0);
      const end = new Date(start);
      end.setMinutes(end.getMinutes() + 30);
      reset({
        userId: "",
        resourceId: "",
        serviceId: "",
        startTime: toDateTimeLocalValue(start),
        endTime: toDateTimeLocalValue(end),
      });
    }
  }, [open, defaultDate, reset]);

  async function onValid(values: BookingFormValues) {
    try {
      // Sent as-is (a `yyyy-MM-ddTHH:mm` local string, no explicit
      // timezone) — `createBookingSchema#startTime`/`endTime` use
      // `z.coerce.date()`, which parses this exactly the way the browser
      // itself interprets it (local time), so the two sides agree.
      const saved = await apiPost<BookingDto>("/api/bookings", {
        userId: values.userId,
        resourceId: values.resourceId,
        serviceId: values.serviceId,
        startTime: values.startTime,
        endTime: values.endTime,
      });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      // Covers the 409 anti-overlap conflict (`bookingRepository.findOverlapping`)
      // inline, in the dialog itself — never a generic toast (task brief).
      // Also covers a 404 (user/resource/service belongs to another tenant
      // or doesn't exist) and a 409 for an inactive resource/service, with
      // the same inline treatment. Attached to `endTime` (the field closest
      // to what an overlap conflict is actually about), same "pick one
      // representative field" precedent `resource-form-dialog.tsx` set for
      // its own server errors.
      setError("endTime", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudo crear la reserva.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nueva reserva</DialogTitle>
            <DialogDescription>
              Un Booking une a un Cliente, un Recurso y un Servicio en un rango horario.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="booking-user" className="text-sm font-medium text-ink">
              Cliente
            </label>
            <select id="booking-user" className={inputClassName} {...register("userId")}>
              <option value="">Selecciona un cliente…</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} — {user.phoneNumber}
                </option>
              ))}
            </select>
            {errors.userId && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.userId.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="booking-resource" className="text-sm font-medium text-ink">
              Recurso
            </label>
            <select id="booking-resource" className={inputClassName} {...register("resourceId")}>
              <option value="">Selecciona un recurso…</option>
              {resources.map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resource.name}
                </option>
              ))}
            </select>
            {errors.resourceId && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.resourceId.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="booking-service" className="text-sm font-medium text-ink">
              Servicio
            </label>
            <select id="booking-service" className={inputClassName} {...register("serviceId")}>
              <option value="">Selecciona un servicio…</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} ({service.durationMin} min, {Number(service.price).toFixed(2)})
                </option>
              ))}
            </select>
            {errors.serviceId && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.serviceId.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="booking-start" className="text-sm font-medium text-ink">
                Inicio
              </label>
              <input id="booking-start" type="datetime-local" className={inputClassName} {...register("startTime")} />
              {errors.startTime && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.startTime.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="booking-end" className="text-sm font-medium text-ink">
                Fin
              </label>
              <input id="booking-end" type="datetime-local" className={inputClassName} {...register("endTime")} />
              {errors.endTime && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.endTime.message}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Crear reserva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
