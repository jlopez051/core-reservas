"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/dashboard/primitives";
import { BOOKING_STATUS_BADGE_CLASSNAMES, BOOKING_STATUS_LABELS } from "@/lib/booking-lookups";
import { formatCrmDate } from "@/lib/crm-format";
import {
  WEEKDAY_LONG_LABELS,
  WEEKDAY_SHORT_LABELS,
  formatCurrencyAmount,
  formatDayMonth,
  formatHours,
  formatWholePercent,
} from "@/lib/finanzas-format";
import { formatDayTimeInZone, formatMinutes, formatTimeInZone } from "@/lib/resource-format";
import { cn } from "@/lib/utils";
import type { BookingStatus } from "@/types/booking";
import type { FinanceOccupancyByWeekday } from "@/types/finance";
import type {
  ResourceAgendaEntry,
  ResourceDayAvailability,
  ResourceInsightsDto,
  ResourceTopCustomer,
} from "@/types/resource";

/** Sections of the resource sheet (Hito 21b). Theme tokens only. */

function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", BOOKING_STATUS_BADGE_CLASSNAMES[status])}>
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="text-sm text-ink-muted">{children}</p>;
}

/** Horizontal share bar; the fill is the brand accent. */
function Bar({ fraction }: { fraction: number }) {
  return (
    <span className="h-2 rounded-full bg-muted">
      <span className="block h-2 rounded-full bg-brand-primary" style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%` }} />
    </span>
  );
}

/** Rows shown before "Ver todas" in "Próximas reservas". */
const UPCOMING_COLLAPSED_ROWS = 8;

/**
 * What the agenda and history lists need from a booking. Shared by the
 * resource sheet (detail = service) and the service sheet (Hito 23a,
 * detail = resource).
 */
export type BookingAgendaRow = Pick<
  ResourceAgendaEntry,
  "bookingId" | "userId" | "customerName" | "status" | "startTime" | "endTime" | "price"
>;

const serviceDetail = (entry: BookingAgendaRow) => (entry as ResourceAgendaEntry).serviceName;

export function ResourceUpcoming<T extends BookingAgendaRow = ResourceAgendaEntry>({
  entries,
  timeZone,
  currencyCode,
  days = 7,
  detail = serviceDetail,
}: {
  entries: T[];
  timeZone: string;
  currencyCode: string;
  /** Days covered, for the labels. */
  days?: number;
  /** Second line next to the customer (the service, or the resource). */
  detail?: (entry: T) => string;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? entries : entries.slice(0, UPCOMING_COLLAPSED_ROWS);
  return (
    <Section title="Próximas reservas" action={<span className="text-xs text-ink-muted">{days} días</span>}>
      {entries.length === 0 ? (
        <Empty>{`No hay reservas en los próximos ${days} días.`}</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((entry) => (
            <li key={entry.bookingId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="tabular-nums text-ink">
                  {formatDayTimeInZone(entry.startTime, timeZone)}–{formatTimeInZone(entry.endTime, timeZone)}
                </p>
                <p className="truncate text-ink-muted">
                  {detail(entry)} ·{" "}
                  <Link href={`/clients/${entry.userId}`} className="underline-offset-2 hover:text-ink hover:underline">
                    {entry.customerName}
                  </Link>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="tabular-nums text-ink-muted">{formatCurrencyAmount(entry.price, currencyCode)}</span>
                <StatusBadge status={entry.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {entries.length > UPCOMING_COLLAPSED_ROWS && (
        <Button size="sm" variant="outline" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          {expanded ? "Ver menos" : `Ver las ${entries.length}`}
        </Button>
      )}
    </Section>
  );
}

export function ResourceFreeSlots({ days, timeZone }: { days: ResourceDayAvailability[]; timeZone: string }) {
  return (
    <Section title="Huecos libres" action={<span className="text-xs text-ink-muted">según su horario y ausencias</span>}>
      <ul className="divide-y divide-border">
        {days.map((day) => (
          <li key={day.date} className="py-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-ink">
                <span className="capitalize">{WEEKDAY_LONG_LABELS[day.weekday]}</span>{" "}
                <span className="text-ink-muted">{formatDayMonth(day.date)}</span>
              </p>
              <p className="shrink-0 tabular-nums text-ink-muted">
                {!day.isOpen ? "Cerrado" : day.openMinutes === 0 ? "Terminado" : `${formatMinutes(day.freeMinutes)} libres`}
              </p>
            </div>
            {day.slots.length > 0 && (
              <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                {day.slots
                  .map((slot) => `${formatTimeInZone(slot.startTime, timeZone)}–${formatTimeInZone(slot.endTime, timeZone)}`)
                  .join(" · ")}
              </p>
            )}
            {day.isOpen && day.openMinutes > 0 && day.slots.length === 0 && <p className="mt-0.5 text-xs text-ink-muted">Completo</p>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function ResourceWeekdayOccupancy({ rows, windowDays }: { rows: FinanceOccupancyByWeekday[]; windowDays: number }) {
  const openDays = rows.filter((row) => row.availableHours > 0);
  return (
    <Section title="Ocupación por día" action={<span className="text-xs text-ink-muted">últimos {windowDays} días</span>}>
      {openDays.length === 0 ? (
        <Empty>Sin horario de apertura configurado.</Empty>
      ) : (
        <ul className="space-y-1.5" aria-label="Ocupación por día de la semana">
          {openDays.map((row) => {
            const rate = row.occupancyRate ?? 0;
            return (
              <li
                key={row.weekday}
                className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-2 text-xs"
                title={`${WEEKDAY_LONG_LABELS[row.weekday]}: ${formatHours(row.bookedHours)} de ${formatHours(row.availableHours)}`}
              >
                <span className="text-ink-muted">{WEEKDAY_SHORT_LABELS[row.weekday]}</span>
                <Bar fraction={rate} />
                <span className="text-right tabular-nums text-ink">{formatWholePercent(rate)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export function ResourceServiceMixList({ mix, currencyCode }: { mix: ResourceInsightsDto["serviceMix"]; currencyCode: string }) {
  return (
    <Section title="Servicios que presta" action={<span className="text-xs text-ink-muted">últimos {mix.windowDays} días</span>}>
      {mix.entries.length === 0 ? (
        <Empty>Todavía no ha prestado ningún servicio.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {mix.entries.map((entry) => (
            <li key={entry.serviceId} className="space-y-1 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-ink" title={entry.serviceName}>
                  {entry.serviceName}
                </span>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {entry.bookingCount} · {formatCurrencyAmount(entry.income, currencyCode)}
                </span>
              </div>
              <span className="grid">
                <Bar fraction={entry.share} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function ResourceTopCustomers({ customers, currencyCode }: { customers: ResourceTopCustomer[]; currencyCode: string }) {
  return (
    <Section title="Clientes principales">
      {customers.length === 0 ? (
        <Empty>Aún no hay visitas completadas.</Empty>
      ) : (
        <ol className="divide-y divide-border">
          {customers.map((customer) => (
            <li key={customer.userId} className="flex items-baseline justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <Link
                  href={`/clients/${customer.userId}`}
                  className="block truncate text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {customer.name}
                </Link>
                <p className="text-xs text-ink-muted">última visita {formatCrmDate(customer.lastVisitAt)}</p>
              </div>
              <span className="shrink-0 tabular-nums text-ink-muted">
                {customer.visitCount} {customer.visitCount === 1 ? "visita" : "visitas"} ·{" "}
                {formatCurrencyAmount(customer.income, currencyCode)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

const HISTORY_PAGE_SIZE = 20;
const HISTORY_FILTERS: { value: BookingStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "Todas" },
  { value: "COMPLETED", label: BOOKING_STATUS_LABELS.COMPLETED },
  { value: "CONFIRMED", label: BOOKING_STATUS_LABELS.CONFIRMED },
  { value: "PENDING", label: BOOKING_STATUS_LABELS.PENDING },
  { value: "NO_SHOW", label: BOOKING_STATUS_LABELS.NO_SHOW },
  { value: "CANCELLED", label: BOOKING_STATUS_LABELS.CANCELLED },
];

const historyColumnHelper = createAppColumnHelper<BookingAgendaRow>();

export function ResourceHistory<T extends BookingAgendaRow = ResourceAgendaEntry>({
  history,
  timeZone,
  currencyCode,
  detail = serviceDetail,
  detailHeader = "Servicio",
  caption = "Historial de reservas del recurso",
}: {
  history: { entries: T[]; truncated: boolean };
  timeZone: string;
  currencyCode: string;
  /** Second column (the service, or the resource). */
  detail?: (entry: T) => string;
  detailHeader?: string;
  caption?: string;
}) {
  const [filter, setFilter] = useState<BookingStatus | "ALL">("ALL");
  const [page, setPage] = useState(0);

  const filtered = useMemo(
    () => (filter === "ALL" ? history.entries : history.entries.filter((entry) => entry.status === filter)),
    [filter, history.entries],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / HISTORY_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const rows = useMemo(
    () => filtered.slice(currentPage * HISTORY_PAGE_SIZE, (currentPage + 1) * HISTORY_PAGE_SIZE),
    [filtered, currentPage],
  );

  const columns = useMemo(
    () => [
      historyColumnHelper.accessor("startTime", {
        header: "Fecha",
        cell: (info) => <span className="tabular-nums">{formatDayTimeInZone(info.getValue(), timeZone)}</span>,
      }),
      historyColumnHelper.display({ id: "detail", header: detailHeader, cell: ({ row }) => detail(row.original as T) }),
      historyColumnHelper.accessor("customerName", {
        header: "Cliente",
        cell: (info) => (
          <Link href={`/clients/${info.row.original.userId}`} className="underline-offset-2 hover:underline">
            {info.getValue()}
          </Link>
        ),
      }),
      historyColumnHelper.accessor("status", {
        header: "Estado",
        cell: (info) => <StatusBadge status={info.getValue()} />,
      }),
      historyColumnHelper.accessor("price", {
        header: "Importe",
        cell: (info) => <span className="tabular-nums">{formatCurrencyAmount(info.getValue(), currencyCode)}</span>,
      }),
    ],
    [timeZone, currencyCode, detail, detailHeader],
  );

  return (
    <Section
      title="Historial de reservas"
      action={history.truncated ? <span className="text-xs text-ink-muted">últimas {history.entries.length}</span> : undefined}
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
        {HISTORY_FILTERS.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={filter === option.value ? "default" : "outline"}
            aria-pressed={filter === option.value}
            onClick={() => {
              setFilter(option.value);
              setPage(0);
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <DataTable<BookingAgendaRow> columns={columns} data={rows} emptyMessage="No hay reservas con este filtro." caption={caption} />
      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-ink-muted">
          <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
            Anterior
          </Button>
          <span className="tabular-nums">
            {currentPage + 1} / {pageCount}
          </span>
          <Button size="sm" variant="outline" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>
            Siguiente
          </Button>
        </div>
      )}
    </Section>
  );
}
