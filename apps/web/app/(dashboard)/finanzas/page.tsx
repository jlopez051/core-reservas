"use client";

import { useEffect, useState } from "react";
import { fetchFinanceAnalytics } from "@/lib/finanzas-api";
import type { FinanceAnalyticsDto } from "@/types/finance";
import {
  CustomerChurnCell,
  RecurrenceCell,
  RevenueProjectionCell,
  ServiceMatrixCell,
  TenantActivityCell,
} from "./finanzas-cards";
import { DemandHeatmapCell, ExportCell, MonthForecastCell, OccupancyCell, RevenueTrendCell } from "./finanzas-insights";
import { ProductsCell } from "./finanzas-products";

/**
 * `/finanzas` (Hito 17b, `docs/hitos/16d_finanzas_analytics_spec.md`) — the
 * 4 aggregated metrics of the tenant's OWN business, read from the new
 * AUTHENTICATED `GET /api/analytics/finance` (see
 * `apps/api/src/routes/finance-analytics.routes.ts`). Same fetch-on-mount
 * shape as `/resources`/`/services`/`/clients`
 * (`react-hooks/set-state-in-effect`: no `setState` before an `await`, a
 * `cancelled` flag guards a set-after-unmount) — no `apiPost`/`apiPatch`
 * anywhere on this page: it is READ-ONLY analytics, nothing here mutates a
 * `Booking`/`Service`/`User`.
 *
 * All computation (the 4 formulas of `16d`) happens server-side
 * (`apps/api/src/validation/finance-analytics.rules.ts`) — this page never
 * fetches raw `Booking` rows to aggregate them client-side, only the
 * already-computed summary.
 *
 * Layout follows the "Bento Box" spirit of `docs/hitos/16a_design_blueprint.md`
 * §3 (cell size = hierarchy, no permanent glassmorphism, no rigid table
 * grid) — composition here is this task's own call, not a pixel-perfect
 * spec handed down from Design.
 */
export default function FinanzasPage() {
  const [data, setData] = useState<FinanceAnalyticsDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const result = await fetchFinanceAnalytics();
        if (!cancelled) setData(result);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar las métricas de finanzas.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleGoalSaved(monthlyRevenueGoal: number | null) {
    // The goal changes pace and progress, which the backend computes: reload
    // the summary instead of recomputing it here.
    void fetchFinanceAnalytics()
      .then(setData)
      .catch(() => {
        setData((current) =>
          current
            ? {
                ...current,
                insights: {
                  ...current.insights,
                  monthForecast: {
                    ...current.insights.monthForecast,
                    goal: { monthlyRevenueGoal, progressRate: null, forecastRate: null, pace: null },
                  },
                },
              }
            : current,
        );
      });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-ink">Finanzas</h1>
        <p className="text-sm text-ink-muted">
          Analítica de tu propio negocio: previsión, ocupación, ingresos, servicios, productos y clientes.
        </p>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <MonthForecastCell
            forecast={data.insights.monthForecast}
            currencyCode={data.currencyCode}
            onGoalSaved={handleGoalSaved}
          />
          <OccupancyCell occupancy={data.insights.occupancy} currencyCode={data.currencyCode} />
          <RevenueTrendCell
            trend={data.insights.revenueTrend}
            productTrend={data.products.revenueTrend}
            currencyCode={data.currencyCode}
          />
          <DemandHeatmapCell heatmap={data.insights.demandHeatmap} />
          <ProductsCell products={data.products} currencyCode={data.currencyCode} />
          <RevenueProjectionCell projection={data.revenueProjection} currencyCode={data.currencyCode} />
          <RecurrenceCell recurrence={data.recurrence} />
          <TenantActivityCell week={data.churn.tenantActivity.week} month={data.churn.tenantActivity.month} />
          <ServiceMatrixCell matrix={data.serviceMatrix} />
          <CustomerChurnCell churn={data.churn.customers} />
          <ExportCell generatedAt={data.generatedAt} />
        </div>
      ) : null}
    </div>
  );
}
