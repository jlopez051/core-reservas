"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";
import {
  buildResourceMap,
  buildServiceMap,
  buildUserMap,
  computeDashboardKpis,
  filterBookingsByDate,
  isSameCalendarDay,
  BOOKING_STATUS_LABELS,
} from "@/lib/booking-lookups";
import { cn } from "@/lib/utils";
import { usePendingBookings } from "@/lib/pending-bookings-context";
import type {
  BookingDto,
  BookingStatus,
  BookingStatusUpdatePayload,
  BookingTransitionHandler,
} from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";
import { BookingAgendaView } from "./booking-agenda-view";
import { BookingCalendarView } from "./booking-calendar-view";
import { BookingFormDialog } from "./booking-form-dialog";

/**
 * `/` (Hito 7, Tanda 2, Fase 4) — replaces Hito 6's placeholder
 * ("Bienvenido, {role}") with the real "centro de mando premium" the
 * founder approved: a KPI row, an Agenda/Calendario toggle (Agenda is the
 * default view — the founder explicitly rejected a classic filterable
 * table), a date selector, and "Nueva reserva".
 *
 * Loads `bookings`/`users`/`resources`/`services` ONCE on mount (no
 * pagination anywhere in `apps/api`, same pattern as Hito 7 Tanda 1 —
 * `GET /api/bookings` also has no date filter at all, verified in
 * `apps/api/src/controllers/booking.controller.ts`) and derives everything
 * else (per-day filtering, KPIs, id→name lookups) client-side via the pure
 * helpers in `lib/booking-lookups.ts`.
 *
 * Hito 9, Fase B (`docs/hitos/09a_blueprint_design.md`): this page now owns
 * the ONE optimistic status-transition handler (`handleTransition`) both
 * views call — repaint first, `PATCH` second, honest revert (with a re-sync
 * on `409`) on failure — and keeps the sidebar's pending badge
 * (`lib/pending-bookings-context.tsx`) in step with it. It also consumes the
 * badge's `?booking=<id>` deep link: jump to that booking's day, switch to
 * the Agenda, highlight the card (static ring, cleared on the first manual
 * interaction) and clear the query param so the same link works again.
 */
type DashboardView = "agenda" | "calendar";

/** The 4 initial GETs, shared by the mount load and the "deep-linked booking
 * is missing from my snapshot" reload (a request that arrived from the public
 * portal AFTER this page loaded, and its brand-new `User`). */
async function fetchDashboardData(): Promise<[BookingDto[], UserDto[], ResourceDto[], ServiceDto[]]> {
  return Promise.all([
    apiGet<BookingDto[]>("/api/bookings"),
    apiGet<UserDto[]>("/api/users"),
    apiGet<ResourceDto[]>("/api/resources"),
    apiGet<ServiceDto[]>("/api/services"),
  ]);
}

export default function DashboardHomePage() {
  // `useSearchParams` (deep link) needs a Suspense boundary if the route were
  // ever prerendered (Next docs, `use-search-params`); the layout reads
  // cookies so this route is dynamic today, but the boundary keeps the build
  // honest if that changes.
  return (
    <Suspense fallback={<p className="text-sm text-ink-muted">Cargando…</p>}>
      <DashboardHome />
    </Suspense>
  );
}

function DashboardHome() {
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<Date>(() => startOfToday());
  const [view, setView] = useState<DashboardView>("agenda");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  // Same fetch-on-mount shape as `/resources`/`/services`/`/clients` (Hito 7
  // Tanda 1/2) — see those files' doc comments for why
  // (`react-hooks/set-state-in-effect`, `cancelled` flag guards a
  // set-after-unmount). Four independent GETs, run concurrently.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [bookingsData, usersData, resourcesData, servicesData] = await fetchDashboardData();
        if (!cancelled) {
          setBookings(bookingsData);
          setUsers(usersData);
          setResources(resourcesData);
          setServices(servicesData);
        }
      } catch {
        if (!cancelled) setLoadError("No se pudo cargar el panel de reservas.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const userMap = useMemo(() => buildUserMap(users), [users]);
  const resourceMap = useMemo(() => buildResourceMap(resources), [resources]);
  const serviceMap = useMemo(() => buildServiceMap(services), [services]);

  const bookingsForSelectedDate = useMemo(
    () => filterBookingsByDate(bookings, selectedDate),
    [bookings, selectedDate],
  );
  const kpis = useMemo(
    () => computeDashboardKpis(bookingsForSelectedDate, serviceMap),
    [bookingsForSelectedDate, serviceMap],
  );

  const { markResolved: markPendingResolved, refresh: refreshPending } = usePendingBookings();

  const handleBookingCreated = useCallback(
    (saved: BookingDto) => {
      setBookings((current) => [...current, saved]);
      // A booking created from the dialog may itself be `PENDING`.
      void refreshPending();
    },
    [refreshPending],
  );

  /**
   * The single, optimistic status-transition handler (`09a` section 5.4) —
   * shared by the Agenda cards and the Calendario HoverCards.
   * 1. Repaint immediately with the new status (and take the booking out of
   *    the sidebar's pending list when it was `PENDING`).
   * 2. `PATCH /api/bookings/:id` with `{ status, expectedStatus }` — `expectedStatus` is the
   *    status the UI was showing (`booking.status` as rendered), REQUIRED by the backend.
   * 3. Success: swap in the server's copy, re-read the pending list.
   * 4. Failure: revert to the exact snapshot the caller rendered (only if the
   *    row still carries OUR optimistic status — never clobber something newer)
   *    and restore the badge. On `409` (compare-and-swap lost: another
   *    operator already acted) additionally re-read that booking so the UI
   *    shows the REAL state, not just the old one. Never throws: the outcome
   *    is a `BookingTransitionResult`. Logs nothing (no PII).
   */
  const handleTransition = useCallback<BookingTransitionHandler>(
    async (booking, nextStatus) => {
      const applyStatus = (id: string, from: BookingStatus | null, replacement: BookingDto) =>
        setBookings((current) =>
          current.map((row) => (row.id === id && (from === null || row.status === from) ? replacement : row)),
        );

      applyStatus(booking.id, null, { ...booking, status: nextStatus });
      const rollbackPending = booking.status === "PENDING" ? markPendingResolved(booking.id) : null;

      try {
        // `expectedStatus` = what the UI showed (`booking` is the row the caller rendered),
        // required by the backend so a stale decision gets a 409 instead of overwriting.
        const payload: BookingStatusUpdatePayload = { status: nextStatus, expectedStatus: booking.status };
        const saved = await apiPatch<BookingDto>(`/api/bookings/${booking.id}`, payload);
        applyStatus(saved.id, null, saved);
        void refreshPending();
        return { ok: true, booking: saved };
      } catch (err) {
        applyStatus(booking.id, nextStatus, booking);
        rollbackPending?.();

        if (isApiRequestError(err) && err.status === 409) {
          try {
            const actual = await apiGet<BookingDto>(`/api/bookings/${booking.id}`);
            applyStatus(actual.id, null, actual);
            void refreshPending();
            return {
              ok: false,
              kind: "conflict",
              message: `Otra persona ya gestionó esta reserva: ahora figura como «${BOOKING_STATUS_LABELS[actual.status]}». No se aplicó tu cambio.`,
            };
          } catch {
            return {
              ok: false,
              kind: "conflict",
              message: "Otra persona ya gestionó esta reserva y no se aplicó tu cambio. Recarga la página para ver su estado actual.",
            };
          }
        }

        const offline = isApiRequestError(err) && err.status === 0;
        return {
          ok: false,
          kind: "error",
          message: offline
            ? "No se pudo contactar con el servidor. Se restauró el estado anterior de la reserva."
            : "No se pudo actualizar la reserva. Se restauró su estado anterior; inténtalo de nuevo.",
        };
      }
    },
    [markPendingResolved, refreshPending],
  );

  // --- Sidebar badge deep link: `/?booking=<id>` (`09a` section 4) ---------
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetBookingId = searchParams.get("booking");
  const [appliedTargetId, setAppliedTargetId] = useState<string | null>(null);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(null);
  const reloadedForTargetRef = useRef<string | null>(null);
  const targetBooking = targetBookingId ? bookings.find((booking) => booking.id === targetBookingId) : undefined;

  // Derived-state adjustment during render (React's documented alternative to
  // a `setState` inside an effect): apply each deep link exactly once.
  if (targetBookingId === null && appliedTargetId !== null) {
    setAppliedTargetId(null);
  } else if (!isLoading && targetBookingId !== null && targetBooking && appliedTargetId !== targetBookingId) {
    setAppliedTargetId(targetBookingId);
    setSelectedDate(startOfDay(new Date(targetBooking.startTime)));
    setView("agenda");
    setHighlightedBookingId(targetBookingId);
  }

  useEffect(() => {
    if (targetBookingId === null) {
      reloadedForTargetRef.current = null;
      return;
    }
    if (isLoading) return;
    if (targetBooking) {
      // Consumed: drop the query param so clicking the same badge again is a
      // real navigation that re-triggers the jump.
      router.replace("/", { scroll: false });
      return;
    }
    if (reloadedForTargetRef.current === targetBookingId) {
      // Already reloaded and it still isn't there (resolved/removed since the
      // badge was drawn): nothing to jump to — clear the stale param.
      router.replace("/", { scroll: false });
      return;
    }
    reloadedForTargetRef.current = targetBookingId;
    void (async () => {
      try {
        const [bookingsData, usersData, resourcesData, servicesData] = await fetchDashboardData();
        setBookings(bookingsData);
        setUsers(usersData);
        setResources(resourcesData);
        setServices(servicesData);
      } catch {
        // Keep the current snapshot and clear the stale param.
        router.replace("/", { scroll: false });
      }
    })();
  }, [targetBookingId, targetBooking, isLoading, router]);

  // The highlight stays until the operator interacts (click, wheel/touch
  // scroll, key) — never a timer, so nobody has to "see it in time"
  // (`09a` section 4). `wheel`/`touchmove` (not `scroll`) so the
  // programmatic scroll-into-view does not dismiss it.
  useEffect(() => {
    if (highlightedBookingId === null) return;
    const dismiss = () => setHighlightedBookingId(null);
    const events = ["pointerdown", "wheel", "touchmove", "keydown"] as const;
    for (const type of events) window.addEventListener(type, dismiss, { passive: true });
    return () => {
      for (const type of events) window.removeEventListener(type, dismiss);
    };
  }, [highlightedBookingId]);

  const isSelectedDateToday = isSameCalendarDay(selectedDate, startOfToday());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Panel de reservas</h1>
          {/* Hito 13: Marketing sign-off (`docs/hitos/13b_copy_signoff.md`).
              Active verb, agnostic terminology, matches what the page
              actually does (per-day view + Agenda/Calendario + status
              actions). Replaces the Hito 12 M3 text, which was flagged
              "sin firma de Marketing" (`11b` asked to drop the old
              internal-spec subtitle but proposed no replacement text). */}
          <p className="text-sm text-ink-muted">Gestiona las reservas de tu negocio, día a día.</p>
        </div>

        <div className="flex items-center gap-2">
          <DateNav selectedDate={selectedDate} onSelectedDateChange={setSelectedDate} open={datePickerOpen} onOpenChange={setDatePickerOpen} />

          <div role="group" aria-label="Vista de reservas" className="flex rounded-md border border-border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={view === "agenda" ? "default" : "ghost"}
              aria-pressed={view === "agenda"}
              onClick={() => setView("agenda")}
            >
              Agenda
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view === "calendar" ? "default" : "ghost"}
              aria-pressed={view === "calendar"}
              onClick={() => setView("calendar")}
            >
              Calendario
            </Button>
          </div>

          <Button onClick={() => setCreateDialogOpen(true)}>Nueva reserva</Button>
        </div>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <>
          {/* Bento Box (Hito 17a, `docs/hitos/16a_design_blueprint.md` §3): the 3
              KPIs are no longer 3 identical rectangles — "Pendientes" is the
              HERO cell (2x2), because it is the one that requires a human
              action, per §3.1's own example ("la más urgente para el negocio
              (probablemente 'Pendientes', porque requiere una acción
              humana)"). "Reservas"/"Ingresos" are secondary cells stacked
              beside it. Single column on narrow screens (no bento at
              320-639px: 3 cells racing for hierarchy on a 320px-wide screen
              is noise, not signal — same call `10a` made for the portal). */}
          <div className="grid grid-cols-1 gap-[var(--space-sm)] sm:grid-cols-3 sm:grid-rows-2">
            <KpiCard
              label={isSelectedDateToday ? "Pendientes de hoy" : "Pendientes de este día"}
              value={String(kpis.pendingConfirmationCount)}
              tone="hero"
              className="sm:col-span-2 sm:row-span-2"
            />
            <KpiCard
              label={isSelectedDateToday ? "Reservas de hoy" : "Reservas del día"}
              value={String(kpis.todayBookingsCount)}
              tone="secondary"
            />
            <KpiCard
              label={isSelectedDateToday ? "Ingresos proyectados hoy" : "Ingresos proyectados del día"}
              value={kpis.projectedRevenueToday.toFixed(2)}
              tone="secondary"
            />
          </div>

          {view === "agenda" ? (
            <BookingAgendaView
              bookings={bookingsForSelectedDate}
              userMap={userMap}
              resourceMap={resourceMap}
              serviceMap={serviceMap}
              onTransition={handleTransition}
              highlightedBookingId={highlightedBookingId}
            />
          ) : (
            <BookingCalendarView
              bookings={bookings}
              userMap={userMap}
              resourceMap={resourceMap}
              serviceMap={serviceMap}
              selectedDate={selectedDate}
              onSelectedDateChange={setSelectedDate}
              onTransition={handleTransition}
            />
          )}
        </>
      )}

      <BookingFormDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        users={users}
        resources={resources}
        services={services}
        defaultDate={selectedDate}
        onSaved={handleBookingCreated}
      />
    </div>
  );
}

/**
 * Bento cell (Hito 17a, `16a` §3.1: "el tamaño de cada celda de la rejilla
 * es una afirmación de importancia relativa"). `tone="hero"` gets a bigger
 * number, more internal padding (`--space-lg`) and the Mood's heading
 * typeface/weight/tracking/case (`--font-mood-heading-*`, `app/globals.css`)
 * — the ONE piece of the dashboard that visibly "speaks" the Mood's
 * character. `tone="secondary"` stays close to the pre-existing look
 * (smaller number, `--space-md` padding) — deliberately not identical to
 * `hero`, that would just be the old "3 equal rectangles" problem again.
 * Explicitly NOT `backdrop-filter`/glassmorphism (`16a` §3.3: permanent
 * panels never get glass — contrast against an arbitrary tenant brand color
 * can't be guaranteed in build time). Hover/focus use ONLY `transform`
 * (`scale`) — never `width`/`height`/`padding` — per the performance limits
 * in `docs/hitos/16c_dev_technical_feasibility.md` §3.1 (no layout/reflow
 * animation). `motion-reduce:` disables the transform transition entirely,
 * same Tailwind-variant pattern already used in
 * `components/public/portal-header.tsx` (Hito 12 M5) — extended here to the
 * Dashboard, not duplicated with a second mechanism.
 */
function KpiCard({
  label,
  value,
  tone = "secondary",
  className,
}: {
  label: string;
  value: string;
  tone?: "hero" | "secondary";
  className?: string;
}) {
  const isHero = tone === "hero";
  return (
    <div
      className={cn(
        "flex flex-col justify-center rounded-lg border border-border bg-card outline-none",
        "transition-transform duration-[var(--motion-duration-hover)] ease-[var(--motion-ease-base)]",
        "hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isHero ? "p-[var(--space-lg)]" : "p-[var(--space-md)]",
        className,
      )}
      data-tone={tone}
    >
      <p
        className={cn(
          "font-medium tracking-wide text-ink-muted uppercase",
          isHero ? "text-sm" : "text-xs",
        )}
      >
        {label}
      </p>
      <p
        className={cn("mt-1 tabular-nums text-ink", isHero ? "text-4xl" : "text-2xl")}
        style={
          isHero
            ? {
                fontFamily: "var(--font-mood-heading)",
                fontWeight: "var(--font-mood-heading-weight)",
                letterSpacing: "var(--font-mood-heading-tracking)",
              }
            : undefined
        }
      >
        {value}
      </p>
    </div>
  );
}

function DateNav({
  selectedDate,
  onSelectedDateChange,
  open,
  onOpenChange,
}: {
  selectedDate: Date;
  onSelectedDateChange: (date: Date) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Día anterior"
        onClick={() => onSelectedDateChange(addDays(selectedDate, -1))}
      >
        ‹
      </Button>

      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            {selectedDate.toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "short" })}
          </Button>
        </PopoverTrigger>
        <PopoverContent>
          <DayPicker
            mode="single"
            selected={selectedDate}
            onSelect={(date) => {
              if (date) {
                onSelectedDateChange(date);
                onOpenChange(false);
              }
            }}
          />
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Día siguiente"
        onClick={() => onSelectedDateChange(addDays(selectedDate, 1))}
      >
        ›
      </Button>

      <Button type="button" variant="ghost" size="sm" onClick={() => onSelectedDateChange(startOfToday())}>
        Hoy
      </Button>
    </div>
  );
}

function startOfToday(): Date {
  return startOfDay(new Date());
}

function startOfDay(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}
