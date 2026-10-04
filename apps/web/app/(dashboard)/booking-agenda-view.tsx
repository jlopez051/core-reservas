"use client";

import { useEffect, useRef } from "react";
import { BookingContactInfo } from "@/components/dashboard/booking-contact";
import { BookingTransitionActions } from "@/components/dashboard/booking-transition-actions";
import { Button } from "@/components/ui/button";
import { useBookingTransition } from "@/hooks/use-booking-transition";
import { canRescheduleBooking } from "@/lib/booking-reschedule";
import {
  BOOKING_STATUS_BADGE_CLASSNAMES,
  BOOKING_STATUS_LABELS,
  getResourceName,
  getServiceLabel,
  getBookingClientName,
  getBookingContact,
  getValidNextStatuses,
  groupBookingsByHour,
} from "@/lib/booking-lookups";
import type { BookingDto, BookingTransitionHandler } from "@/types/booking";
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
 *
 * Hito 9, Fase B (`docs/hitos/09a_blueprint_design.md` sections 4-5): the
 * transition buttons now come from `BookingTransitionActions` (shared with
 * the Calendario HoverCard) — "Rechazar" (a `PENDING` request, two-click
 * inline armed confirmation) is distinct from "Cancelar" (an already
 * `CONFIRMED` appointment, one click); repaints are OPTIMISTIC with an
 * honest revert on failure (incl. `409`), decided by the single
 * `onTransition` handler `page.tsx` owns; no toast anywhere (section 8).
 * Hito 12, M3 (B5): each card also shows the customer's phone and, when there is
 * one, email, as `tel:`/`mailto:` links (`BookingContactInfo`, data from `userMap`).
 * `highlightedBookingId` is the sidebar badge's "go to the oldest" target:
 * the card scrolls into view, takes focus and shows a STATIC ring until the
 * page hands the id back as `null` (first manual interaction).
 * Hito 26d: "Cambiar hora" on active bookings asks `page.tsx` (`onReschedule`) to open
 * `BookingRescheduleDialog`; the Calendario has no such button (its HoverCard is mouse-only).
 */
/** Micro-confirmation lifetime in the Agenda card (`09a` section 5.3). */
const AGENDA_FEEDBACK_MS = 1500;

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

export function BookingAgendaView({
  bookings,
  userMap,
  resourceMap,
  serviceMap,
  onTransition,
  onReschedule,
  highlightedBookingId,
}: {
  /** Already filtered to the selected day by the caller (`page.tsx`,
   * via `lib/booking-lookups.ts#filterBookingsByDate`). */
  bookings: BookingDto[];
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  /** Shared optimistic transition handler (`page.tsx#handleTransition`). */
  onTransition: BookingTransitionHandler;
  /** Opens the "Cambiar hora" dialog for this booking (Hito 26d). */
  onReschedule: (booking: BookingDto) => void;
  highlightedBookingId: string | null;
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
                onTransition={onTransition}
                onReschedule={onReschedule}
                isHighlighted={booking.id === highlightedBookingId}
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
  onTransition,
  onReschedule,
  isHighlighted,
}: {
  booking: BookingDto;
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  onTransition: BookingTransitionHandler;
  onReschedule: (booking: BookingDto) => void;
  isHighlighted: boolean;
}) {
  const transition = useBookingTransition(booking, onTransition, AGENDA_FEEDBACK_MS);
  const articleRef = useRef<HTMLElement>(null);

  const service = getServiceLabel(serviceMap, booking.serviceId);
  const nextStatuses = getValidNextStatuses(booking.status, booking.startTime);

  // Landing from the sidebar badge (`09a` sections 4 and 10): centre the card,
  // move keyboard/screen-reader focus to it (`tabIndex={-1}` is only set while
  // highlighted), instant scroll under `prefers-reduced-motion: reduce`.
  useEffect(() => {
    if (!isHighlighted) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    articleRef.current?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    articleRef.current?.focus({ preventScroll: true });
  }, [isHighlighted]);

  return (
    <article
      ref={articleRef}
      tabIndex={isHighlighted ? -1 : undefined}
      className={`flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-sm outline-none ${
        isHighlighted ? "ring-2 ring-status-pending-foreground" : ""
      }`}
    >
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
        <p className="text-sm font-semibold text-ink">{getBookingClientName(booking, userMap)}</p>
        {/* Hito 12, M3 / B5: how to reach the customer (phone always, email only if given). */}
        <BookingContactInfo contact={getBookingContact(booking, userMap)} />
        <p className="text-xs text-ink-muted">{getResourceName(resourceMap, booking.resourceId)}</p>
        <p className="text-xs text-ink-muted">
          {service.name}
          {service.price !== null && <span> · {service.price.toFixed(2)}</span>}
        </p>
      </div>

      <BookingTransitionActions bookingStatus={booking.status} nextStatuses={nextStatuses} transition={transition} />

      {canRescheduleBooking(booking.status) && !transition.inFlight ? (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Cambiar la hora de la reserva de las ${formatTime(booking.startTime)}`}
            onClick={() => onReschedule(booking)}
          >
            Cambiar hora
          </Button>
        </div>
      ) : null}
    </article>
  );
}
