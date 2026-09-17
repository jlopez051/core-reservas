"use client";

import { useMemo, useState } from "react";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar, dateFnsLocalizer, type CalendarView, type NavigateAction, type ToolbarProps } from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./booking-calendar-view.css";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  BOOKING_STATUS_BADGE_CLASSNAMES,
  BOOKING_STATUS_CSS_VARS,
  BOOKING_STATUS_LABELS,
  getResourceName,
  getServiceLabel,
  getUserName,
} from "@/lib/booking-lookups";
import type { BookingDto } from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";

/**
 * Calendar view (Hito 7, Tanda 2, Fase 4) — the alternate view behind the
 * Agenda/Calendario toggle on `/`. Wraps `react-big-calendar` with the
 * `date-fns` localizer, both founder-pre-approved (task brief) and
 * installed under explicit approval today (root CLAUDE.md section 4).
 *
 * API usage verified directly against the installed package's JS source
 * before writing this (root CLAUDE.md section 5) — see the long doc
 * comment in `types/react-big-calendar.d.ts` for exactly which files were
 * read and what each confirms.
 *
 * Restyled per the founder's explicit, non-cosmetic acceptance criterion:
 * a custom toolbar (`RestyledToolbar`) replaces rbc's default `.rbc-toolbar`
 * with `components/ui/button.tsx`-flavored controls, a custom event
 * renderer shows the client/service instead of rbc's default plain title,
 * and `booking-calendar-view.css` remaps every rbc surface color/border to
 * this app's design tokens (`app/globals.css`), including the per-tenant
 * `--brand-primary`/`--brand-on-primary` variables
 * `app/(dashboard)/layout.tsx` injects server-side — never a hardcoded hex
 * value.
 *
 * `views` is deliberately restricted to `["month", "week", "day"]` —
 * rbc ships its own `"agenda"` view too, but this app already has a
 * purpose-built one (`booking-agenda-view.tsx`, the founder-mandated
 * default view), so exposing rbc's is redundant/confusing here.
 *
 * Polish pass (post-visual-review): the event chip's client/service text
 * is single-line-truncated (Tailwind `truncate` + `min-w-0` on each flex
 * item — see the long comment inline below for why `min-w-0` is load-bearing
 * here, not decorative) so it never overflows the event block vertically,
 * however short the block (a 15-30 min booking can render only ~20-30px
 * tall). Hovering an event opens a `components/ui/hover-card.tsx`
 * (hand-written over `radix-ui`, same pattern as `dialog.tsx`/`popover.tsx`
 * — no new dependency) showing the client, service, exact start–end time,
 * and the same status badge/label `booking-agenda-view.tsx` uses
 * (`BOOKING_STATUS_LABELS`/`BOOKING_STATUS_BADGE_CLASSNAMES` from
 * `lib/booking-lookups.ts`), restyled on the same design tokens as
 * everything else here.
 */
const locales = { es };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });
const CALENDAR_VIEWS: CalendarView[] = ["month", "week", "day"];

const CALENDAR_MESSAGES = {
  date: "Fecha",
  time: "Hora",
  event: "Reserva",
  allDay: "Todo el día",
  week: "Semana",
  work_week: "Semana laboral",
  day: "Día",
  month: "Mes",
  previous: "Anterior",
  next: "Siguiente",
  yesterday: "Ayer",
  tomorrow: "Mañana",
  today: "Hoy",
  agenda: "Agenda",
  noEventsInRange: "No hay reservas en este rango.",
  showMore: (count: number) => `+${count} más`,
};

interface BookingCalendarEvent {
  booking: BookingDto;
  start: Date;
  end: Date;
  title: string;
}

/** Same `es-ES`, `hour:"2-digit"`/`minute:"2-digit"` shape as
 * `booking-agenda-view.tsx#formatTime` — kept as a separate local copy
 * (not exported/shared) since it's a one-line formatter and this file
 * intentionally stays self-contained, same as the rest of this tanda's
 * view components. */
function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

export function BookingCalendarView({
  bookings,
  userMap,
  resourceMap,
  serviceMap,
  selectedDate,
  onSelectedDateChange,
}: {
  /** The FULL loaded `Booking[]` (not date-filtered) — unlike the Agenda
   * view, the calendar handles its own date range internally (month/week/day)
   * via rbc's own navigation, so it needs every booking to render correctly
   * when the visible range changes. */
  bookings: BookingDto[];
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  /** Kept in sync with the dashboard's shared date selector (`page.tsx`):
   * navigating the calendar updates it too, so switching back to the
   * Agenda view lands on the day the operator was just looking at. */
  selectedDate: Date;
  onSelectedDateChange: (date: Date) => void;
}) {
  const [view, setView] = useState<CalendarView>("week");

  const events = useMemo<BookingCalendarEvent[]>(
    () =>
      bookings.map((booking) => ({
        booking,
        start: new Date(booking.startTime),
        end: new Date(booking.endTime),
        title: getUserName(userMap, booking.userId),
      })),
    [bookings, userMap],
  );

  return (
    <div className="core-reservas-calendar" style={{ height: "70vh" }}>
      <Calendar<BookingCalendarEvent>
        localizer={localizer}
        culture="es"
        messages={CALENDAR_MESSAGES}
        events={events}
        startAccessor="start"
        endAccessor="end"
        titleAccessor="title"
        view={view}
        views={CALENDAR_VIEWS}
        date={selectedDate}
        onNavigate={(newDate) => onSelectedDateChange(newDate)}
        onView={(newView) => setView(newView)}
        min={new Date(1970, 0, 1, 7, 0)}
        max={new Date(1970, 0, 1, 21, 0)}
        step={30}
        timeslots={2}
        style={{ height: "100%" }}
        eventPropGetter={(event) => {
          const colors = BOOKING_STATUS_CSS_VARS[event.booking.status];
          return { style: { backgroundColor: colors.background, color: colors.foreground } };
        }}
        components={{
          toolbar: RestyledToolbar,
          event: ({ event }) => {
            const service = getServiceLabel(serviceMap, event.booking.serviceId);
            const clientName = getUserName(userMap, event.booking.userId);
            const resourceName = getResourceName(resourceMap, event.booking.resourceId);
            return (
              <HoverCard openDelay={150} closeDelay={100}>
                <HoverCardTrigger asChild>
                  {/* `min-w-0` is required here: these are flex ITEMS inside
                      `.crc-event` (`display:flex; flex-direction:column` in
                      booking-calendar-view.css), and flex items default to
                      `min-width:auto` (their own content's intrinsic width) —
                      without `min-w-0` a `truncate` child can never actually
                      shrink below its text's natural width, so the ellipsis
                      never engages. `leading-tight` keeps each line's own
                      height tight, which is what was overflowing the
                      (often very short, 15-30 min) event block vertically. */}
                  <div className="crc-event min-w-0">
                    <span className="crc-event-title min-w-0 truncate leading-tight">{clientName}</span>
                    {/* Founder's second polish round (post-Tanda-3 closeout,
                        `hito7-tanda3-polish-round2`): Día/Semana show ONLY the
                        client name — the resource/service subtitle line must be
                        absent from the DOM entirely in those two views, not just
                        CSS-hidden, since a hidden-but-present flex child still
                        participates in the flex layout `min-height:auto` sizing
                        this same file's Tanda-3-closeout comment (further down,
                        `booking-calendar-view.css`) documents as the root cause
                        of the earlier overflow bug — keeping it mounted-but-hidden
                        here would silently reopen that risk for very short
                        bookings. Month view is untouched (already accepted,
                        no overflow there): both lines still render. The full
                        client/service/resource/time/status detail remains
                        available via the `HoverCard` in all three views. */}
                    {view === "month" && (
                      <span className="crc-event-subtitle min-w-0 truncate leading-tight">
                        {resourceName} · {service.name}
                      </span>
                    )}
                  </div>
                </HoverCardTrigger>
                <HoverCardContent>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{clientName}</p>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${BOOKING_STATUS_BADGE_CLASSNAMES[event.booking.status]}`}
                      >
                        {BOOKING_STATUS_LABELS[event.booking.status]}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      {service.name}
                      {service.price !== null && <span> · {service.price.toFixed(2)}</span>}
                    </p>
                    <p className="text-xs text-ink-muted">{resourceName}</p>
                    <p className="text-sm font-medium tabular-nums text-ink">
                      {formatTime(event.booking.startTime)} – {formatTime(event.booking.endTime)}
                    </p>
                  </div>
                </HoverCardContent>
              </HoverCard>
            );
          },
        }}
      />
    </div>
  );
}

/** Replaces rbc's default `.rbc-toolbar` (three bare `<button>`s + a plain
 * label) with markup styled from this app's design tokens — the founder's
 * "must not look like a generic widget" acceptance criterion. Prop shape
 * verified directly against `node_modules/react-big-calendar/lib/Toolbar.js`
 * before writing this (see `types/react-big-calendar.d.ts`'s doc comment). */
function RestyledToolbar({ label, view, views, onNavigate, onView }: ToolbarProps) {
  const VIEW_LABELS: Record<CalendarView, string> = {
    month: "Mes",
    week: "Semana",
    work_week: "Semana laboral",
    day: "Día",
    agenda: "Agenda",
  };

  function navigate(action: NavigateAction) {
    onNavigate(action);
  }

  return (
    <div className="crc-toolbar">
      <div className="crc-btn-group">
        <button type="button" className="crc-btn" onClick={() => navigate("TODAY")}>
          Hoy
        </button>
        <button type="button" className="crc-btn" onClick={() => navigate("PREV")} aria-label="Anterior">
          ‹
        </button>
        <button type="button" className="crc-btn" onClick={() => navigate("NEXT")} aria-label="Siguiente">
          ›
        </button>
      </div>
      <span className="crc-toolbar-label">{label}</span>
      <div className="crc-btn-group">
        {views.map((name) => (
          <button
            key={name}
            type="button"
            className="crc-btn"
            data-active={view === name}
            onClick={() => onView(name)}
          >
            {VIEW_LABELS[name]}
          </button>
        ))}
      </div>
    </div>
  );
}
