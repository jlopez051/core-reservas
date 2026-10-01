"use client";

import { useMemo } from "react";
import { PortalLink } from "@/components/dashboard/portal-link";
import { computeCalendarRange } from "@/lib/calendar-range";
import { layoutTimeline, formatHHmm } from "@/lib/day-overview";
import { BOOKING_STATUS_CSS_VARS, BOOKING_STATUS_LABELS, getBookingClientName } from "@/lib/booking-lookups";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import type { DashboardMoodComponents, DayOverviewProps } from "@/types/mood-components";

/**
 * Contemporáneo ("herramienta", Hito 20a): the day as a dense instrument. One row of figures, then a
 * timeline with one lane per `Resource` (who is busy when, at a glance), then the Agenda with the actions.
 * The timeline is a visual summary of the same bookings the Agenda lists below it, so it is `aria-hidden`
 * and hidden under 768px, where a lane would be too narrow to read.
 */
function DayOverview(props: DayOverviewProps) {
  const { kpis, isToday, setup, portalSlug, agenda } = props;
  if (!setup.hasAnyBooking) {
    return <FirstDay portalSlug={portalSlug} />;
  }
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-card">
        <Figure label={isToday ? "Pendientes de hoy" : "Pendientes de este día"} value={String(kpis.pendingConfirmationCount)} pending={kpis.pendingConfirmationCount > 0} />
        <Figure label={isToday ? "Reservas de hoy" : "Reservas del día"} value={String(kpis.todayBookingsCount)} />
        <Figure label={isToday ? "Ingresos proyectados hoy" : "Ingresos proyectados del día"} value={kpis.projectedRevenueToday.toFixed(2)} />
      </dl>
      <Timeline {...props} />
      {agenda}
    </div>
  );
}

function Figure({ label, value, pending = false }: { label: string; value: string; pending?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-3 py-3 sm:px-4">
      <dt className="flex items-start gap-1.5 text-[11px] leading-tight font-medium text-ink-muted sm:text-xs">
        {pending ? <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full bg-status-pending" /> : null}
        <span>{label}</span>
      </dt>
      <dd className="mood-figure text-2xl text-ink">{value}</dd>
    </div>
  );
}

function Timeline({ bookings, selectedDate, resources, resourceMap, userMap }: DayOverviewProps) {
  const schedule = useTenantSchedule();
  const range = useMemo(
    () => computeCalendarRange({ days: [selectedDate], businessHours: schedule?.businessHours, bookings }),
    [selectedDate, schedule, bookings],
  );
  const lanes = useMemo(
    () => layoutTimeline(bookings, selectedDate, range.startHour, range.endHour),
    [bookings, selectedDate, range],
  );
  // Active resources first, plus any inactive one that still has a booking that day.
  const laneIds = [...resources.filter((r) => r.isActive).map((r) => r.id), ...[...lanes.keys()].filter((id) => !resources.some((r) => r.isActive && r.id === id))];
  if (laneIds.length === 0) return null;
  const hours = Array.from({ length: range.endHour - range.startHour + 1 }, (_, i) => range.startHour + i);
  const span = range.endHour - range.startHour;

  return (
    <div aria-hidden="true" className="hidden rounded-lg border border-border bg-card p-4 md:block">
      <div className="grid grid-cols-[8rem_1fr] gap-x-3">
        <div />
        <div className="relative h-5 text-[11px] text-ink-muted tabular-nums">
          {hours.map((hour) => (
            <span key={hour} className="absolute -translate-x-1/2" style={{ left: `${((hour - range.startHour) / span) * 100}%` }}>
              {String(hour).padStart(2, "0")}
            </span>
          ))}
        </div>
        {laneIds.map((id) => (
          <div key={id} className="contents">
            <p className="truncate py-1.5 text-sm text-ink" title={resourceMap.get(id)?.name}>
              {resourceMap.get(id)?.name ?? "Recurso no disponible"}
            </p>
            <div className="relative my-1 h-7 rounded-sm bg-muted">
              {(lanes.get(id) ?? []).map(({ booking, leftPct, widthPct }) => {
                const colors = BOOKING_STATUS_CSS_VARS[booking.status];
                return (
                  <div
                    key={booking.id}
                    title={`${formatHHmm(new Date(booking.startTime))} · ${getBookingClientName(booking, userMap)} · ${BOOKING_STATUS_LABELS[booking.status]}`}
                    className="absolute inset-y-0.5 overflow-hidden rounded-sm px-1.5 text-[11px] leading-6 whitespace-nowrap"
                    style={{ left: `${leftPct}%`, width: `${widthPct}%`, background: colors.background, color: colors.foreground }}
                  >
                    {formatHHmm(new Date(booking.startTime))}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Day 1: nothing has been booked yet, so the only useful thing is the link that brings the first booking. */
function FirstDay({ portalSlug }: { portalSlug: string | null }) {
  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <h2 className="mood-heading text-lg text-ink">Aún no ha llegado ninguna reserva</h2>
      <p className="mt-1 max-w-prose text-sm text-ink-muted">
        Comparte el enlace de tu página de reservas. Cada solicitud aparecerá aquí, en la línea del día de quien la atienda.
      </p>
      {portalSlug ? (
        <div className="mt-4 max-w-md">
          <PortalLink slug={portalSlug} />
        </div>
      ) : null}
    </section>
  );
}

export const contemporaneoDashboard: DashboardMoodComponents = { DayOverview };
