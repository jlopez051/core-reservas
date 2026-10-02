"use client";

import { useMemo, useState } from "react";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { BOOKING_STATUS_BADGE_CLASSNAMES, BOOKING_STATUS_LABELS } from "@/lib/booking-lookups";
import { formatCrmDateTime } from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { cn } from "@/lib/utils";
import type { BookingStatus } from "@core-reservas/types";
import type { CrmBookingHistoryEntry, CrmUserProfileDto } from "@/types/crm";

const historyColumnHelper = createAppColumnHelper<CrmBookingHistoryEntry>();

const STATUS_FILTERS: readonly BookingStatus[] = ["COMPLETED", "CONFIRMED", "PENDING", "CANCELLED", "NO_SHOW"];

/**
 * "Historial" tab of the customer profile (Hito 20g §1): the booking table
 * (newest first) with a status filter. Statuses with no bookings are hidden.
 */
export function ClientHistoryTab({ profile }: { profile: CrmUserProfileDto }) {
  const [status, setStatus] = useState<BookingStatus | null>(null);
  const { currencyCode, stats } = profile;
  const userName = profile.user.name;

  const rows = useMemo(
    () => (status === null ? profile.bookings : profile.bookings.filter((b) => b.status === status)),
    [profile.bookings, status],
  );

  const columns = useMemo(
    () => [
      historyColumnHelper.accessor("startTime", {
        header: "Fecha",
        cell: (info) => <span className="tabular-nums">{formatCrmDateTime(info.getValue())}</span>,
      }),
      historyColumnHelper.accessor("serviceName", { header: "Servicio" }),
      historyColumnHelper.accessor("resourceName", { header: "Recurso" }),
      historyColumnHelper.accessor("status", {
        header: "Estado",
        cell: (info) => (
          <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", BOOKING_STATUS_BADGE_CLASSNAMES[info.getValue()])}>
            {BOOKING_STATUS_LABELS[info.getValue()]}
          </span>
        ),
      }),
      historyColumnHelper.accessor("price", {
        header: "Importe",
        cell: (info) => <span className="tabular-nums">{formatCurrencyAmount(info.getValue(), currencyCode)}</span>,
      }),
      historyColumnHelper.accessor("contactName", {
        header: "Nombre en la reserva",
        cell: (info) => {
          const name = info.getValue();
          return name && name !== userName ? name : <span className="text-ink-muted">—</span>;
        },
      }),
    ],
    [currencyCode, userName],
  );

  const filters = STATUS_FILTERS.filter((s) => stats.bookingCounts[s] > 0);

  return (
    <div className="space-y-4">
      {filters.length > 1 && (
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
          <FilterChip active={status === null} onClick={() => setStatus(null)} label="Todas" count={stats.bookingCounts.total} />
          {filters.map((s) => (
            <FilterChip
              key={s}
              active={status === s}
              onClick={() => setStatus(s)}
              label={BOOKING_STATUS_LABELS[s]}
              count={stats.bookingCounts[s]}
            />
          ))}
        </div>
      )}
      <DataTable columns={columns} data={rows} emptyMessage="Este cliente todavía no tiene reservas." caption="Historial de reservas" />
    </div>
  );
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "border-ink bg-muted font-medium text-ink" : "border-border text-ink-muted hover:text-ink",
      )}
    >
      {label} <span className="tabular-nums">{count}</span>
    </button>
  );
}
