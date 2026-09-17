"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiPatch, isApiRequestError } from "@/lib/api-client";
import {
  BOOKING_STATUS_BADGE_CLASSNAMES,
  BOOKING_STATUS_LABELS,
  getResourceName,
  getServiceLabel,
  getUserName,
  getValidNextStatuses,
  groupBookingsByHour,
} from "@/lib/booking-lookups";
import type { BookingDto, BookingStatus } from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";

/**
 * Agenda view (Hito 7, Tanda 2, Fase 4) — the DEFAULT view of the "centro
 * de mando" dashboard, per the founder's explicit rejection of a classic
 * filterable table for bookings. Cards grouped by hour, a color badge per
 * `status`, inline status-transition buttons. Deliberately does NOT use
 * `components/ui/data-table.tsx` (`DataTable`) — this is a new
 * cards-by-hour layout, not a table (task brief).
 */
const STATUS_ACTION_LABELS: Record<BookingStatus, string> = {
  CONFIRMED: "Confirmar",
  CANCELLED: "Cancelar",
  COMPLETED: "Completar",
  PENDING: "Marcar pendiente", // unreachable via getValidNextStatuses; kept for exhaustiveness.
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

export function BookingAgendaView({
  bookings,
  userMap,
  resourceMap,
  serviceMap,
  onStatusChanged,
}: {
  /** Already filtered to the selected day by the caller (`page.tsx`,
   * via `lib/booking-lookups.ts#filterBookingsByDate`). */
  bookings: BookingDto[];
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  onStatusChanged: (booking: BookingDto) => void;
}) {
  if (bookings.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-ink-muted">
        No hay reservas para este día.
      </div>
    );
  }

  const groups = groupBookingsByHour(bookings);

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <div key={group.hour} className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-muted tabular-nums">
            {String(group.hour).padStart(2, "0")}:00
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.bookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                userMap={userMap}
                resourceMap={resourceMap}
                serviceMap={serviceMap}
                onStatusChanged={onStatusChanged}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BookingCard({
  booking,
  userMap,
  resourceMap,
  serviceMap,
  onStatusChanged,
}: {
  booking: BookingDto;
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  onStatusChanged: (booking: BookingDto) => void;
}) {
  const [pendingStatus, setPendingStatus] = useState<BookingStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const service = getServiceLabel(serviceMap, booking.serviceId);
  const nextStatuses = getValidNextStatuses(booking.status);

  async function handleTransition(nextStatus: BookingStatus) {
    setActionError(null);
    setPendingStatus(nextStatus);
    try {
      const saved = await apiPatch<BookingDto>(`/api/bookings/${booking.id}`, { status: nextStatus });
      onStatusChanged(saved);
    } catch (err) {
      // Inline per-card error (never a generic toast) — covers the 409 the
      // backend's `isValidStatusTransition` returns if a stale/invalid
      // transition slips through (task brief).
      setActionError(isApiRequestError(err) ? err.message : "No se pudo actualizar el estado.");
    } finally {
      setPendingStatus(null);
    }
  }

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium tabular-nums text-ink">
          {formatTime(booking.startTime)} – {formatTime(booking.endTime)}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${BOOKING_STATUS_BADGE_CLASSNAMES[booking.status]}`}
        >
          {BOOKING_STATUS_LABELS[booking.status]}
        </span>
      </div>

      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-ink">{getUserName(userMap, booking.userId)}</p>
        <p className="text-xs text-ink-muted">{getResourceName(resourceMap, booking.resourceId)}</p>
        <p className="text-xs text-ink-muted">
          {service.name}
          {service.price !== null && <span> · {service.price.toFixed(2)}</span>}
        </p>
      </div>

      {actionError && (
        <p role="alert" className="text-xs text-status-cancelled">
          {actionError}
        </p>
      )}

      {nextStatuses.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {nextStatuses.map((status) => (
            <Button
              key={status}
              type="button"
              variant={status === "CANCELLED" ? "destructive" : "outline"}
              size="sm"
              disabled={pendingStatus !== null}
              onClick={() => void handleTransition(status)}
            >
              {pendingStatus === status ? "…" : STATUS_ACTION_LABELS[status]}
            </Button>
          ))}
        </div>
      )}
    </article>
  );
}
