"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { BookingContactInfo } from "@/components/dashboard/booking-contact";
import { BookingTransitionActions } from "@/components/dashboard/booking-transition-actions";
import { PortalLink } from "@/components/dashboard/portal-link";
import { useBookingTransition } from "@/hooks/use-booking-transition";
import {
  getBookingClientName,
  getBookingContact,
  getResourceName,
  getServiceLabel,
  getValidNextStatuses,
} from "@/lib/booking-lookups";
import { formatHHmm, groupBookingsByStatus } from "@/lib/day-overview";
import type { BookingDto, BookingStatus } from "@/types/booking";
import type { DashboardMoodComponents, DayOverviewProps } from "@/types/mood-components";

/**
 * Artesanal ("fichas", Hito 20a): the day as a board of cards by status (por responder / confirmadas /
 * hechas). Each card carries the same `BookingTransitionActions` as the Agenda and the page's single
 * `handleTransition`, so confirming a card moves it to the next column through the same optimistic path.
 * Cancelled bookings leave the board and are only counted under it. Same 2px ink edge, offset shadow and
 * asymmetric corner as the portal's tiles.
 */
const ASYM = "rounded-[var(--radius-corner-accent)_var(--radius)_var(--radius)_var(--radius)]";
const OBJECT_SHADOW = "shadow-[3px_3px_0_var(--ink)]";
/** Micro-confirmation lifetime, same as the Agenda card. */
const BOARD_FEEDBACK_MS = 1500;
/** Static class names (Tailwind only sees literal strings). */
const COL_START = ["md:col-start-1", "md:col-start-2", "md:col-start-3"] as const;

const COLUMNS: readonly { status: Exclude<BookingStatus, "CANCELLED" | "NO_SHOW">; title: string; empty: string }[] = [
  { status: "PENDING", title: "Por responder", empty: "Nada esperando respuesta." },
  { status: "CONFIRMED", title: "Confirmadas", empty: "Ninguna confirmada todavía." },
  { status: "COMPLETED", title: "Hechas", empty: "Ninguna marcada como hecha." },
];

function DayOverview(props: DayOverviewProps) {
  const { bookings, kpis, isToday, setup, portalSlug } = props;
  if (!setup.hasAnyBooking) {
    return <FirstDay portalSlug={portalSlug} />;
  }
  const groups = groupBookingsByStatus(bookings);
  const cancelled = groups.CANCELLED.length;
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        {isToday ? "Ingresos proyectados hoy" : "Ingresos proyectados del día"}:{" "}
        <span className="mood-figure text-ink">{kpis.projectedRevenueToday.toFixed(2)}</span>
      </p>
      {/* ONE flat grid, not three lists: a card that changes status keeps its React identity (same parent,
          same key) and only moves column, so its in-flight / error / "✓ Solicitud confirmada" state survives
          the optimistic repaint and a revert. DOM order = column by column (what a phone and a screen reader
          get); from 768px each item is pinned to its column and `dense` stacks them from the top. */}
      <div className="grid items-start gap-x-4 gap-y-3 md:grid-cols-3 md:[grid-auto-flow:row_dense]">
        {COLUMNS.flatMap((column, index) => [
          <h2 key={`h-${column.status}`} className={cn("mt-2 flex items-center justify-between gap-2 md:mt-0", COL_START[index])}>
            <span className="mood-heading text-sm text-ink">{column.title}</span>
            <span className="mood-figure rounded-full border-2 border-ink px-2 text-sm text-ink">{groups[column.status].length}</span>
          </h2>,
          ...(groups[column.status].length === 0
            ? [
                <p key={`e-${column.status}`} className={cn("border-[1.5px] border-dashed border-border-strong p-4 text-sm text-ink-muted", ASYM, COL_START[index])}>
                  {column.empty}
                </p>,
              ]
            : groups[column.status].map((booking) => (
                <BoardCard
                  key={booking.id}
                  booking={booking}
                  className={COL_START[index]}
                  {...props}
                  isHighlighted={booking.id === props.highlightedBookingId}
                />
              ))),
        ])}
      </div>
      {cancelled > 0 ? (
        <p className="text-[13px] text-ink-muted">{cancelled === 1 ? "1 reserva cancelada este día." : `${cancelled} reservas canceladas este día.`}</p>
      ) : null}
    </div>
  );
}

function BoardCard({
  booking,
  userMap,
  resourceMap,
  serviceMap,
  onTransition,
  isHighlighted,
  className,
}: DayOverviewProps & { booking: BookingDto; isHighlighted: boolean; className: string }) {
  const transition = useBookingTransition(booking, onTransition, BOARD_FEEDBACK_MS);
  const ref = useRef<HTMLElement>(null);
  const service = getServiceLabel(serviceMap, booking.serviceId);

  // Same landing behaviour as the Agenda card for the sidebar badge's `?booking=` deep link.
  useEffect(() => {
    if (!isHighlighted) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    ref.current?.focus({ preventScroll: true });
  }, [isHighlighted]);

  return (
    <article
      ref={ref}
      tabIndex={isHighlighted ? -1 : undefined}
      className={cn(
        "flex flex-col gap-2 border-2 border-ink bg-surface p-3 text-ink outline-none",
        ASYM,
        OBJECT_SHADOW,
        isHighlighted && "ring-2 ring-status-pending-foreground ring-offset-2",
        className,
      )}
    >
      <p className="mood-figure text-base">
        {formatHHmm(new Date(booking.startTime))} – {formatHHmm(new Date(booking.endTime))}
      </p>
      <div className="space-y-0.5">
        <p className="text-sm font-semibold">{getBookingClientName(booking, userMap)}</p>
        <BookingContactInfo contact={getBookingContact(booking, userMap)} />
        <p className="text-xs text-ink-muted">
          {service.name} · {getResourceName(resourceMap, booking.resourceId)}
        </p>
      </div>
      <BookingTransitionActions bookingStatus={booking.status} nextStatuses={getValidNextStatuses(booking.status, booking.startTime)} transition={transition} />
    </article>
  );
}

/** Day 1: a brand-coloured card with the portal link over the (still empty) board it will fill. */
function FirstDay({ portalSlug }: { portalSlug: string | null }) {
  return (
    <div className="space-y-6">
      <section className={cn("border-2 border-ink bg-brand-primary p-6 text-brand-on-primary", ASYM, OBJECT_SHADOW)}>
        <h2 className="mood-heading text-xl">Tu tablero está esperando la primera reserva</h2>
        <p className="mt-2 max-w-prose text-sm opacity-90">
          Comparte tu página de reservas. Cada solicitud llegará a «Por responder» y la moverás con un clic.
        </p>
        {portalSlug ? (
          <div className={cn("mt-4 max-w-md bg-surface p-3 text-ink", ASYM)}>
            <PortalLink slug={portalSlug} />
          </div>
        ) : null}
      </section>
      <div aria-hidden="true" className="hidden gap-4 md:grid md:grid-cols-3">
        {COLUMNS.map((column) => (
          <div key={column.status} className={cn("h-32 border-[1.5px] border-dashed border-border-strong p-3", ASYM)}>
            <p className="mood-heading text-sm text-ink-muted">{column.title}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export const artesanalDashboard: DashboardMoodComponents = { DayOverview };
