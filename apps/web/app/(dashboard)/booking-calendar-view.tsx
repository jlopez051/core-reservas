"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { es } from "date-fns/locale";
import {
  Calendar,
  dateFnsLocalizer,
  type CalendarComponents,
  type CalendarView,
  type NavigateAction,
  type ToolbarProps,
} from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./booking-calendar-view.css";
import { BookingContactInfo } from "@/components/dashboard/booking-contact";
import { BookingTransitionActions } from "@/components/dashboard/booking-transition-actions";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { useBookingTransition } from "@/hooks/use-booking-transition";
import {
  BOOKING_STATUS_BADGE_CLASSNAMES,
  BOOKING_STATUS_CSS_VARS,
  BOOKING_STATUS_LABELS,
  getResourceName,
  getServiceLabel,
  getBookingClientName,
  getBookingContact,
} from "@/lib/booking-lookups";
import { computeCalendarRange, getVisibleDays, toGridBounds } from "@/lib/calendar-range";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import type { BookingDto, BookingStatus, BookingTransitionHandler } from "@/types/booking";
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
 *
 * Hito 9, Fase B (`docs/hitos/09a_blueprint_design.md` section 6): the
 * `HoverCard` of a `PENDING` booking (and ONLY of a `PENDING` one) gains
 * "Confirmar"/"Rechazar" — the same `BookingTransitionActions` the Agenda
 * card uses (same labels, same two-click armed reject, same optimistic
 * repaint with honest revert). Because a `HoverCard` closes on `mouseleave`,
 * the card is controlled (`open`/`onOpenChange`) and held open while a
 * request is in flight and during the ~1.2s micro-confirmation, so the
 * confirmation text can actually be read.
 *
 * Implementation note (load-bearing): the `event` renderer is a MODULE-LEVEL
 * component fed through `CalendarViewContext`, not an inline arrow inside
 * `components={{ ... }}` as before. An inline arrow gets a new identity on
 * every render of this view, which makes React unmount/remount every event
 * chip (and its HoverCard state) each time `bookings` changes — precisely
 * what the optimistic repaint does, which would have closed the card
 * mid-confirmation.
 *
 * Hito 9 (`docs/hitos/09f_fix_calendar_range.md`): the Day/Week grid no longer
 * has a hardcoded 07:00-21:00 window. Its hour range comes from
 * `lib/calendar-range.ts#computeCalendarRange` — the tenant's
 * `businessHours` over the visible days (named default if none), ALWAYS widened
 * to contain every loaded booking of any status — and the grid opens scrolled
 * to the first booking of the visible days (or the opening hour).
 * `showMultiDayTimes` is on so a booking crossing midnight is drawn inside the
 * grid, split per day, instead of jumping to the all-day row. The initial
 * scroll is applied by `react-big-calendar` only when its time grid mounts, so
 * the `Calendar` is keyed by view + visible range: navigating remounts the
 * grid (re-applying the scroll); a bookings refresh does not.
 *
 * Hito 12, M3 (B5): the HoverCard also lists the customer's phone and (when
 * there is one) email as `tel:`/`mailto:` links (`BookingContactInfo`). The links
 * are clickable inside the card; like the actions, they are reachable by mouse only
 * (see the limitation below) — the Agenda card is the keyboard/touch route.
 *
 * Known limitation: Radix `HoverCard` opens on pointer hover only (it
 * ignores touch, and its trigger here is a non-focusable `div`), so the new
 * actions are mouse-only. The Agenda view is the keyboard/touch route.
 */
const locales = { es };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });
const CALENDAR_VIEWS: CalendarView[] = ["month", "week", "day"];
/** First weekday of the `es` locale (Monday), the same one `react-big-calendar`
 * uses through `dateFnsLocalizer` to lay out the Week view. */
const WEEK_STARTS_ON = es.options?.weekStartsOn ?? 1;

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
  onTransition,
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
  /** Shared optimistic transition handler (`page.tsx#handleTransition`). */
  onTransition: BookingTransitionHandler;
}) {
  const [view, setView] = useState<CalendarView>("week");

  const schedule = useTenantSchedule();
  const businessHours = schedule?.businessHours ?? null;

  // Visible days depend only on (view, focused day), so they are stable across
  // bookings refreshes; only `range` recomputes when bookings change.
  const visibleDays = useMemo(() => getVisibleDays(view, selectedDate, WEEK_STARTS_ON), [view, selectedDate]);
  const range = useMemo(
    () => computeCalendarRange({ days: visibleDays, businessHours, bookings }),
    [visibleDays, businessHours, bookings],
  );
  const gridBounds = useMemo(() => toGridBounds(range), [range]);
  // One key per (view, first visible day): stable while navigating inside the
  // same range, new when the range changes so the grid re-applies its scroll.
  // Month has no time grid (no visible days), so it keeps a single key.
  const gridKey = `${view}-${visibleDays.length > 0 ? visibleDays[0].getTime() : "all"}`;

  const contextValue = useMemo<CalendarViewContextValue>(
    () => ({ view, userMap, resourceMap, serviceMap, onTransition }),
    [view, userMap, resourceMap, serviceMap, onTransition],
  );

  const events = useMemo<BookingCalendarEvent[]>(
    () =>
      bookings.map((booking) => ({
        booking,
        start: new Date(booking.startTime),
        end: new Date(booking.endTime),
        title: getBookingClientName(booking, userMap),
      })),
    [bookings, userMap],
  );

  return (
    <CalendarViewContext.Provider value={contextValue}>
      <div className="core-reservas-calendar" style={{ height: "70vh" }}>
        <Calendar<BookingCalendarEvent>
          key={gridKey}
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
          min={gridBounds.min}
          max={gridBounds.max}
          scrollToTime={gridBounds.scrollToTime}
          showMultiDayTimes
          step={30}
          timeslots={2}
          style={{ height: "100%" }}
          eventPropGetter={(event) => {
            const colors = BOOKING_STATUS_CSS_VARS[event.booking.status];
            return { style: { backgroundColor: colors.background, color: colors.foreground } };
          }}
          components={CALENDAR_COMPONENTS}
        />
      </div>
    </CalendarViewContext.Provider>
  );
}

interface CalendarViewContextValue {
  view: CalendarView;
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  onTransition: BookingTransitionHandler;
}

const CalendarViewContext = createContext<CalendarViewContextValue | null>(null);

/** HoverCard micro-confirmation lifetime (`09a` section 6: ~1.2s). */
const HOVERCARD_FEEDBACK_MS = 1200;

/** A `PENDING` booking offers exactly these two decisions (`09a` section 6);
 * every other status shows the HoverCard read-only, as before Hito 9. */
const PENDING_DECISIONS: readonly BookingStatus[] = ["CONFIRMED", "CANCELLED"];
const NO_DECISIONS: readonly BookingStatus[] = [];

/** One event chip + its controlled HoverCard. See the file-level doc comment
 * for why it is module-level and context-fed, and why `open` is controlled. */
function CalendarEventContent({ event }: { event: BookingCalendarEvent }) {
  const context = useContext(CalendarViewContext);
  if (!context) {
    throw new Error("CalendarEventContent must render inside <BookingCalendarView>.");
  }
  const { view, userMap, resourceMap, serviceMap, onTransition } = context;
  const { booking } = event;

  const [open, setOpen] = useState(false);
  // Counts pointer presence over trigger+content, so when a hold ends we know
  // whether to close (pointer already left) or stay (still hovering).
  const pointerInsideRef = useRef(0);
  const onPointerEnter = useCallback(() => {
    pointerInsideRef.current += 1;
  }, []);
  const onPointerLeave = useCallback(() => {
    pointerInsideRef.current = Math.max(0, pointerInsideRef.current - 1);
  }, []);

  const closeIfPointerOutside = useCallback(() => {
    if (pointerInsideRef.current <= 0) setOpen(false);
  }, []);
  const handleFeedbackEnd = useCallback(() => setOpen(false), []);

  const transition = useBookingTransition(
    booking,
    onTransition,
    HOVERCARD_FEEDBACK_MS,
    handleFeedbackEnd,
    closeIfPointerOutside,
  );
  const { clearError } = transition;
  const holdOpen = transition.inFlight || transition.feedback !== null;

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next && holdOpen) return;
      setOpen(next);
      if (!next) clearError();
    },
    [holdOpen, clearError],
  );

  const service = getServiceLabel(serviceMap, booking.serviceId);
  const clientName = getBookingClientName(booking, userMap);
  const resourceName = getResourceName(resourceMap, booking.resourceId);
  const showActions =
    booking.status === "PENDING" || transition.inFlight || transition.feedback !== null || transition.error !== null;

  return (
    <HoverCard openDelay={150} closeDelay={100} open={open || holdOpen} onOpenChange={handleOpenChange}>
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
        <div className="crc-event min-w-0" onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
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
      <HoverCardContent onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-ink">{clientName}</p>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${BOOKING_STATUS_BADGE_CLASSNAMES[booking.status]}`}
            >
              {BOOKING_STATUS_LABELS[booking.status]}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            {service.name}
            {service.price !== null && <span> · {service.price.toFixed(2)}</span>}
          </p>
          <p className="text-xs text-ink-muted">{resourceName}</p>
          {/* Hito 12, M3 / B5: phone always, email only if the customer gave one. */}
          <BookingContactInfo contact={getBookingContact(booking, userMap)} />
          <p className="text-sm font-medium tabular-nums text-ink">
            {formatTime(booking.startTime)} – {formatTime(booking.endTime)}
          </p>
          {showActions && (
            <div className="border-t border-border pt-3">
              <BookingTransitionActions
                bookingStatus={booking.status}
                nextStatuses={booking.status === "PENDING" ? PENDING_DECISIONS : NO_DECISIONS}
                transition={transition}
              />
            </div>
          )}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

/** Module-level and referentially stable on purpose — see the file-level doc
 * comment (an inline `components` object remounts every event chip on each
 * render). */
const CALENDAR_COMPONENTS: CalendarComponents<BookingCalendarEvent> = {
  toolbar: RestyledToolbar,
  event: CalendarEventContent,
};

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
