"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCrmUsers } from "@/hooks/use-crm-users";
import { apiGet, isApiRequestError } from "@/lib/api-client";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { recordProductSale } from "@/lib/product-api";
import { PRODUCT_FORM_LIMITS, fromDateTimeLocalValue, toDateTimeLocalValue } from "@/lib/product-format";
import { formatDayTimeInZone } from "@/lib/resource-format";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import type { BookingDto } from "@/types/booking";
import type { ProductDto, ProductSaleEntry } from "@/types/product";
import { Field, inputClassName } from "./product-form-dialog";

/** Bookings of the chosen customer offered to link the sale to: the last 30 days and today. */
const BOOKING_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;
const LINKABLE_STATUSES: ReadonlySet<BookingDto["status"]> = new Set(["CONFIRMED", "COMPLETED"]);

/**
 * "Registrar venta" (Hito 23a): product, units, when, and optionally the
 * customer and one of their recent bookings. The unit price is the product's
 * current price, set by the API. Both roles can record a sale.
 */
interface SaleFormProps {
  onOpenChange: (open: boolean) => void;
  /** Active products to choose from. */
  products: ProductDto[];
  initialProductId?: string;
  /** `null` while unknown: amounts show as plain numbers. */
  currencyCode: string | null;
  onSaved: (sale: ProductSaleEntry) => void;
}

export function ProductSaleDialog({ open, ...props }: SaleFormProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      {/* The content unmounts when closed, so every opening starts a fresh form. */}
      <DialogContent>{open && <SaleForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function SaleForm({ onOpenChange, products, initialProductId, currencyCode, onSaved }: SaleFormProps) {
  // Booking times are shown in the business's zone, as everywhere else in the panel.
  const timeZone = useTenantSchedule()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [productId, setProductId] = useState(initialProductId ?? products[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [soldAt, setSoldAt] = useState(() => toDateTimeLocalValue(new Date()));
  const [search, setSearch] = useState("");
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [bookingId, setBookingId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const searching = customer === null && search.trim().length >= 2;
  const { data: matches } = useCrmUsers({
    search: searching ? search.trim() : "",
    pageSize: 6,
    page: 1,
  });

  useEffect(() => {
    let cancelled = false;
    async function load(userId: string) {
      try {
        const rows = await apiGet<BookingDto[]>(`/api/bookings?userId=${encodeURIComponent(userId)}`);
        const from = Date.now() - BOOKING_LOOKBACK_MS;
        const until = Date.now() + 24 * 60 * 60 * 1000;
        if (!cancelled) {
          setBookings(
            rows
              .filter(
                (b) =>
                  LINKABLE_STATUSES.has(b.status) &&
                  Date.parse(b.startTime) >= from &&
                  Date.parse(b.startTime) <= until,
              )
              .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime)),
          );
        }
      } catch {
        if (!cancelled) setBookings([]);
      }
    }
    if (customer) void load(customer.id);
    return () => {
      cancelled = true;
    };
  }, [customer]);

  const money = (amount: number) => (currencyCode ? formatCurrencyAmount(amount, currencyCode) : amount.toFixed(2));
  const product = useMemo(() => products.find((p) => p.id === productId) ?? null, [products, productId]);
  const total = product ? Number(product.price) * (Number.isFinite(quantity) ? quantity : 0) : 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!product) return setError("Elige un producto.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > PRODUCT_FORM_LIMITS.quantity) {
      return setError(`Las unidades deben ser un número entero entre 1 y ${PRODUCT_FORM_LIMITS.quantity}.`);
    }
    const soldAtIso = fromDateTimeLocalValue(soldAt);
    if (soldAtIso === null) return setError("Indica la fecha y hora de la venta.");
    if (Date.parse(soldAtIso) > Date.now() + 60_000) return setError("La venta no puede ser en el futuro.");
    setIsSubmitting(true);
    try {
      const sale = await recordProductSale(product.id, {
        quantity,
        soldAt: soldAtIso,
        userId: customer?.id ?? null,
        bookingId: bookingId === "" ? null : bookingId,
      });
      onSaved(sale);
      onOpenChange(false);
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo registrar la venta.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Registrar venta</DialogTitle>
        <DialogDescription>Se cobra al precio actual del producto y cuenta en Finanzas desde ahora.</DialogDescription>
      </DialogHeader>

      {products.length === 0 ? (
        <p className="text-sm text-ink-muted">Primero crea un producto.</p>
      ) : (
        <>
          <Field id="sale-product" label="Producto">
            <select
              id="sale-product"
              className={inputClassName}
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {money(Number(p.price))}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field id="sale-quantity" label="Unidades">
              <input
                id="sale-quantity"
                type="number"
                min={1}
                max={PRODUCT_FORM_LIMITS.quantity}
                step={1}
                className={inputClassName}
                value={Number.isFinite(quantity) ? quantity : ""}
                onChange={(e) => setQuantity(e.target.valueAsNumber)}
              />
            </Field>
            <Field id="sale-date" label="Fecha y hora">
              <input
                id="sale-date"
                type="datetime-local"
                className={inputClassName}
                value={soldAt}
                onChange={(e) => setSoldAt(e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-1">
            <span className="text-sm font-medium text-ink">Cliente (opcional)</span>
            {customer ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                <span className="truncate text-ink">{customer.name}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCustomer(null);
                    setBookingId("");
                    setBookings([]);
                  }}
                >
                  Quitar
                </Button>
              </div>
            ) : (
              <>
                <input
                  type="search"
                  aria-label="Buscar cliente"
                  placeholder="Nombre, email o teléfono"
                  className={inputClassName}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {searching && matches && (
                  <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border">
                    {matches.items.length === 0 && (
                      <li className="px-3 py-2 text-sm text-ink-muted">Sin resultados.</li>
                    )}
                    {matches.items.map((row) => (
                      <li key={row.id}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                          onClick={() => setCustomer({ id: row.id, name: row.name })}
                        >
                          {row.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          {customer && bookings.length > 0 && (
            <Field id="sale-booking" label="Reserva en la que se vendió (opcional)">
              <select
                id="sale-booking"
                className={inputClassName}
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
              >
                <option value="">Ninguna</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {formatDayTimeInZone(b.startTime, timeZone)}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <p className="text-sm text-ink">
            Total <span className="font-semibold tabular-nums">{money(total)}</span>
          </p>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-status-cancelled">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting || products.length === 0}>
          {isSubmitting ? "Guardando…" : "Registrar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
