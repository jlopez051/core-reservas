"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { RevenueTrendSection } from "@/components/dashboard/charts/revenue-trend-section";
import { EntityHeader, StatRow, StatTile } from "@/components/dashboard/primitives";
import { isApiRequestError } from "@/lib/api-client";
import { formatCrmDate } from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { fetchProduct, fetchProductInsights, voidProductSale } from "@/lib/product-api";
import { amountDelta } from "@/lib/resource-format";
import type { ProductDto, ProductInsightsDto, ProductSaleEntry } from "@/types/product";
import { ProductFormDialog } from "../product-form-dialog";
import { ProductSaleDialog } from "../product-sale-dialog";
import { ProductSalesHistory, ProductTopCustomers } from "./product-sheet-sections";

/**
 * `/products/[id]` (Hito 23a): sheet of one product. Photo, description and
 * price; sales of the last 4 weeks against the 4 before; income by month or
 * week; who buys it (linked to the CRM sheet) and the sales history, where
 * an admin can void a mistaken sale. Everything comes from
 * `GET /api/products/:id/insights`; another tenant's product is a `404`.
 */
export default function ProductSheetPage() {
  const { id } = useParams<{ id: string }>();
  const [insights, setInsights] = useState<ProductInsightsDto | null>(null);
  const [product, setProduct] = useState<ProductDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [saleOpen, setSaleOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [data, row] = await Promise.all([fetchProductInsights(id), fetchProduct(id)]);
        if (!cancelled) {
          setInsights(data);
          setProduct(row);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("No se encontró el producto o no se pudo cargar su ficha.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const handleVoid = useCallback(async (sale: ProductSaleEntry) => {
    setActionError(null);
    try {
      await voidProductSale(sale.saleId);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(isApiRequestError(err) ? err.message : "No se pudo anular la venta.");
    }
  }, []);

  if (isLoading && !insights) {
    return <p className="text-sm text-ink-muted">Cargando…</p>;
  }

  if (!insights) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      </div>
    );
  }

  const { kpis, currencyCode, timeZone } = insights;
  const { current, previous } = kpis;
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const weeks = Math.round(kpis.windowDays / 7);
  const versus = `frente a las ${weeks} anteriores`;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackLink />
        <EntityHeader
          name={insights.product.name}
          initials={getInitials(insights.product.name)}
          imageUrl={insights.product.imageUrl}
          meta={[
            money(insights.product.price),
            `Alta ${formatCrmDate(insights.product.createdAt)}`,
            `Cifras de las últimas ${weeks} semanas`,
          ]}
          status={
            insights.product.isActive ? undefined : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Desactivado</span>
            )
          }
          actions={
            <>
              {insights.product.isActive && product && (
                <Button onClick={() => setSaleOpen(true)}>Registrar venta</Button>
              )}
              {product && (
                <RoleGate allow={["TENANT_ADMIN"]}>
                  <Button variant="outline" onClick={() => setEditOpen(true)}>
                    Editar
                  </Button>
                </RoleGate>
              )}
            </>
          }
        >
          {insights.product.description && (
            <p className="max-w-prose whitespace-pre-line pt-1 text-sm text-ink">{insights.product.description}</p>
          )}
        </EntityHeader>
      </div>

      {actionError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {actionError}
        </p>
      )}

      <StatRow label="Ventas del producto">
        <StatTile
          label="Ingresos"
          value={money(current.income)}
          delta={amountDelta(current.income, previous.income)}
          hint={versus}
        />
        <StatTile
          label="Unidades"
          value={String(current.units)}
          delta={amountDelta(current.units, previous.units)}
          hint="vendidas"
        />
        <StatTile
          label="Ticket medio"
          value={current.averageTicket === null ? "—" : money(current.averageTicket)}
          delta={
            current.averageTicket !== null && previous.averageTicket !== null
              ? amountDelta(current.averageTicket, previous.averageTicket)
              : undefined
          }
          hint={`${current.saleCount} ${current.saleCount === 1 ? "venta" : "ventas"}`}
        />
        <StatTile
          label="Clientes"
          value={String(current.uniqueCustomers)}
          delta={amountDelta(current.uniqueCustomers, previous.uniqueCustomers)}
          hint="con nombre"
        />
      </StatRow>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <RevenueTrendSection
            trend={insights.revenueTrend}
            currencyCode={currencyCode}
            caption="Ingresos del producto"
            countHeader="Ventas"
          />
        </div>
        <div className="xl:col-span-2">
          <ProductTopCustomers customers={insights.topCustomers} currencyCode={currencyCode} />
        </div>
      </div>

      <ProductSalesHistory
        history={insights.history}
        timeZone={timeZone}
        currencyCode={currencyCode}
        onVoid={handleVoid}
      />

      <ProductFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        product={product}
        onSaved={(saved) => {
          setProduct(saved);
          setReloadKey((k) => k + 1);
        }}
      />
      {product && (
        <ProductSaleDialog
          open={saleOpen}
          onOpenChange={setSaleOpen}
          products={[product]}
          initialProductId={product.id}
          currencyCode={currencyCode}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/products"
      className="text-sm text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
    >
      ← Productos
    </Link>
  );
}
