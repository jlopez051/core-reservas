"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { RoleGate } from "@/components/auth/role-gate";
import { Section } from "@/components/dashboard/primitives";
import { useArmedConfirmation } from "@/hooks/use-armed-confirmation";
import { formatCrmDate } from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { formatUnits } from "@/lib/product-format";
import { formatDayTimeInZone } from "@/lib/resource-format";
import type { ProductInsightsDto, ProductSaleEntry, ProductTopCustomer } from "@/types/product";

/** Sections of the product sheet (Hito 23a). Theme tokens only. */

export function ProductTopCustomers({
  customers,
  currencyCode,
}: {
  customers: ProductTopCustomer[];
  currencyCode: string;
}) {
  return (
    <Section title="Quién lo compra">
      {customers.length === 0 ? (
        <p className="text-sm text-ink-muted">Ninguna venta tiene cliente asignado todavía.</p>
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
                <p className="text-xs text-ink-muted">última compra {formatCrmDate(customer.lastPurchaseAt)}</p>
              </div>
              <span className="shrink-0 tabular-nums text-ink-muted">
                {formatUnits(customer.units)} · {formatCurrencyAmount(customer.income, currencyCode)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

const PAGE_SIZE = 20;
type SaleFilter = "VALID" | "VOIDED" | "ALL";
const FILTERS: { value: SaleFilter; label: string }[] = [
  { value: "VALID", label: "Válidas" },
  { value: "VOIDED", label: "Anuladas" },
  { value: "ALL", label: "Todas" },
];

const columnHelper = createAppColumnHelper<ProductSaleEntry>();

/** "Anular" needs a second click within a few seconds (same pattern as other irreversible actions of the panel). */
function VoidButton({ sale, onVoid }: { sale: ProductSaleEntry; onVoid: (sale: ProductSaleEntry) => Promise<void> }) {
  const { armed, arm, reset, containerRef } = useArmedConfirmation<HTMLSpanElement>();
  const [busy, setBusy] = useState(false);
  if (sale.voidedAt !== null) return <span className="text-xs text-ink-muted">Anulada</span>;
  return (
    <RoleGate allow={["TENANT_ADMIN"]} fallback={<span className="text-xs text-ink-disabled">—</span>}>
      <span ref={containerRef}>
        <Button
          size="sm"
          variant={armed ? "destructive" : "outline"}
          disabled={busy}
          onClick={async () => {
            if (!armed) return arm();
            setBusy(true);
            try {
              await onVoid(sale);
            } finally {
              setBusy(false);
              reset();
            }
          }}
        >
          {armed ? "¿Anular?" : "Anular"}
        </Button>
      </span>
    </RoleGate>
  );
}

export function ProductSalesHistory({
  history,
  timeZone,
  currencyCode,
  onVoid,
}: {
  history: ProductInsightsDto["history"];
  timeZone: string;
  currencyCode: string;
  onVoid: (sale: ProductSaleEntry) => Promise<void>;
}) {
  const [filter, setFilter] = useState<SaleFilter>("VALID");
  const [page, setPage] = useState(0);
  const filtered = useMemo(
    () =>
      history.entries.filter((entry) =>
        filter === "ALL" ? true : filter === "VALID" ? entry.voidedAt === null : entry.voidedAt !== null,
      ),
    [filter, history.entries],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const rows = useMemo(
    () => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage],
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor("soldAt", {
        header: "Fecha",
        cell: (info) => <span className="tabular-nums">{formatDayTimeInZone(info.getValue(), timeZone)}</span>,
      }),
      columnHelper.accessor("customerName", {
        header: "Cliente",
        cell: (info) =>
          info.row.original.userId ? (
            <Link href={`/clients/${info.row.original.userId}`} className="underline-offset-2 hover:underline">
              {info.getValue()}
            </Link>
          ) : (
            <span className="text-ink-muted">Sin cliente</span>
          ),
      }),
      columnHelper.accessor("quantity", {
        header: "Uds.",
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      columnHelper.accessor("amount", {
        header: "Importe",
        cell: (info) => (
          <span className={info.row.original.voidedAt ? "tabular-nums text-ink-muted line-through" : "tabular-nums"}>
            {formatCurrencyAmount(info.getValue(), currencyCode)}
          </span>
        ),
      }),
      columnHelper.accessor("operatorName", {
        header: "Registró",
        cell: (info) => info.getValue() ?? "—",
      }),
      columnHelper.display({
        id: "actions",
        header: "",
        cell: ({ row }) => <VoidButton sale={row.original} onVoid={onVoid} />,
      }),
    ],
    [timeZone, currencyCode, onVoid],
  );

  return (
    <Section
      title="Historial de ventas"
      action={
        history.truncated ? <span className="text-xs text-ink-muted">últimas {history.entries.length}</span> : undefined
      }
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar ventas">
        {FILTERS.map((option) => (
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
      <DataTable
        columns={columns}
        data={rows}
        emptyMessage="No hay ventas con este filtro."
        caption="Historial de ventas del producto"
      />
      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-ink-muted">
          <Button size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
            Anterior
          </Button>
          <span className="tabular-nums">
            {currentPage + 1} / {pageCount}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={currentPage >= pageCount - 1}
            onClick={() => setPage(currentPage + 1)}
          >
            Siguiente
          </Button>
        </div>
      )}
    </Section>
  );
}
