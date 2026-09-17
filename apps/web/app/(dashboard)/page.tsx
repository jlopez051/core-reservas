"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet } from "@/lib/api-client";
import {
  buildResourceMap,
  buildServiceMap,
  buildUserMap,
  computeDashboardKpis,
  filterBookingsByDate,
  isSameCalendarDay,
} from "@/lib/booking-lookups";
import type { BookingDto } from "@/types/booking";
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
 */
type DashboardView = "agenda" | "calendar";

export default function DashboardHomePage() {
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
        const [bookingsData, usersData, resourcesData, servicesData] = await Promise.all([
          apiGet<BookingDto[]>("/api/bookings"),
          apiGet<UserDto[]>("/api/users"),
          apiGet<ResourceDto[]>("/api/resources"),
          apiGet<ServiceDto[]>("/api/services"),
        ]);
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

  const handleBookingCreated = useCallback((saved: BookingDto) => {
    setBookings((current) => [...current, saved]);
  }, []);

  const handleBookingStatusChanged = useCallback((saved: BookingDto) => {
    setBookings((current) => current.map((booking) => (booking.id === saved.id ? saved : booking)));
  }, []);

  const isSelectedDateToday = isSameCalendarDay(selectedDate, startOfToday());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Panel de reservas</h1>
          <p className="text-sm text-ink-muted">
            Vista general de las reservas de tu negocio, por día. &quot;Recursos&quot;/&quot;Servicios&quot;
            inactivos en una reserva histórica se muestran con un texto de aviso, nunca ocultos.
          </p>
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
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard
              label={isSelectedDateToday ? "Citas de hoy" : "Citas del día"}
              value={String(kpis.todayBookingsCount)}
            />
            <KpiCard
              label={isSelectedDateToday ? "Ingresos proyectados hoy" : "Ingresos proyectados del día"}
              value={kpis.projectedRevenueToday.toFixed(2)}
            />
            <KpiCard label="Pendientes de confirmación" value={String(kpis.pendingConfirmationCount)} />
          </div>

          {view === "agenda" ? (
            <BookingAgendaView
              bookings={bookingsForSelectedDate}
              userMap={userMap}
              resourceMap={resourceMap}
              serviceMap={serviceMap}
              onStatusChanged={handleBookingStatusChanged}
            />
          ) : (
            <BookingCalendarView
              bookings={bookings}
              userMap={userMap}
              resourceMap={resourceMap}
              serviceMap={serviceMap}
              selectedDate={selectedDate}
              onSelectedDateChange={setSelectedDate}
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

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</p>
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
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}
