"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { LandingImage } from "@/components/public/landing/landing-image";
import { isApiRequestError } from "@/lib/api-client";
import { formatCrmDate } from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { deactivateProduct, fetchProductSummaries, fetchProducts } from "@/lib/product-api";
import { formatUnits } from "@/lib/product-format";
import type { ProductDto, ProductSummariesDto } from "@/types/product";
import { ProductFormDialog } from "./product-form-dialog";
import { ProductSaleDialog } from "./product-sale-dialog";

/**
 * `/products` (Hito 23a): the products the business sells, as photo cards
 * with price and what each sold this month. "Nuevo producto", "Editar" and
 * "Desactivar" are `TENANT_ADMIN` (UX gate; the API enforces it).
 * "Registrar venta" is open to both roles. "Desactivar" is a soft-delete:
 * the product leaves this list but its sales stay in Finanzas.
 */
export default function ProductsPage() {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [summaries, setSummaries] = useState<ProductSummariesDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [saleProductId, setSaleProductId] = useState<string | undefined>(undefined);
  const [summaryKey, setSummaryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await fetchProducts();
        if (!cancelled) setProducts(data);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los productos.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchProductSummaries()
      .then((data) => {
        if (!cancelled) setSummaries(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [summaryKey]);

  const upsertLocal = useCallback((saved: ProductDto) => {
    setProducts((current) => {
      const exists = current.some((item) => item.id === saved.id);
      const next = exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
      return next.sort((a, b) => a.name.localeCompare(b.name, "es"));
    });
    setSummaryKey((k) => k + 1);
  }, []);

  const handleDeactivate = useCallback(async (product: ProductDto) => {
    setActionError(null);
    try {
      await deactivateProduct(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
    } catch (err) {
      setActionError(isApiRequestError(err) ? err.message : "No se pudo desactivar el producto.");
    }
  }, []);

  const openSale = (productId?: string) => {
    setSaleProductId(productId);
    setSaleOpen(true);
  };

  // Until the summaries arrive the currency is unknown: prices show as plain numbers.
  const currencyCode = summaries?.currencyCode ?? null;
  const money = (amount: number) => (currencyCode ? formatCurrencyAmount(amount, currencyCode) : amount.toFixed(2));
  const monthLabel = new Date().toLocaleDateString("es-ES", { month: "long" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Productos</h1>
          <p className="text-sm text-ink-muted">
            Lo que vendes además de tus servicios. Cada venta registrada cuenta en Finanzas. &quot;Desactivar&quot; lo
            quita de este listado sin borrar sus ventas.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => openSale()} disabled={products.length === 0}>
            Registrar venta
          </Button>
          <RoleGate allow={["TENANT_ADMIN"]}>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Nuevo producto
            </Button>
          </RoleGate>
        </div>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : products.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card p-[var(--space-lg)] text-center">
          <p className="text-sm text-ink-muted">Todavía no hay productos.</p>
          <RoleGate allow={["TENANT_ADMIN"]}>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              variant="outline"
              size="sm"
              className="mt-3"
            >
              Crear el primero
            </Button>
          </RoleGate>
        </div>
      ) : (
        <ul
          aria-label="Productos"
          className="grid grid-cols-1 gap-[var(--space-sm)] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {products.map((product) => {
            const summary = summaries?.products.find((item) => item.productId === product.id);
            return (
              <li key={product.id} className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
                <Link
                  href={`/products/${product.id}`}
                  className="relative flex aspect-[4/3] items-center justify-center bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Ver ${product.name}`}
                >
                  <span aria-hidden="true" className="mood-heading text-2xl text-ink-muted">
                    {getInitials(product.name)}
                  </span>
                  {product.imageUrl && (
                    <LandingImage src={product.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col gap-2 p-[var(--space-md)]">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link
                      href={`/products/${product.id}`}
                      className="truncate text-sm font-medium text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      title={product.name}
                    >
                      {product.name}
                    </Link>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {money(Number(product.price))}
                    </span>
                  </div>
                  {summary && (
                    <p className="text-xs tabular-nums text-ink-muted">
                      {summary.units === 0
                        ? `Sin ventas en ${monthLabel}`
                        : `${formatUnits(summary.units)} · ${money(summary.income)} en ${monthLabel}`}
                      {summary.lastSoldAt && ` · última ${formatCrmDate(summary.lastSoldAt)}`}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" onClick={() => openSale(product.id)}>
                      Vender
                    </Button>
                    <RoleGate allow={["TENANT_ADMIN"]}>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(product);
                          setFormOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-status-cancelled"
                        onClick={() => void handleDeactivate(product)}
                      >
                        Desactivar
                      </Button>
                    </RoleGate>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} product={editing} onSaved={upsertLocal} />
      <ProductSaleDialog
        open={saleOpen}
        onOpenChange={setSaleOpen}
        products={products}
        initialProductId={saleProductId}
        currencyCode={currencyCode}
        onSaved={() => setSummaryKey((k) => k + 1)}
      />
    </div>
  );
}
