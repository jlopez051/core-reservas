import { cn } from "@/lib/utils";
import { CHURN_LEVEL_LABELS, MATRIX_TIER_LABELS, formatCurrencyAmount, formatDaysInactive, formatRatePercent, formatSignedPercent } from "@/lib/finanzas-format";
import type {
  FinanceActivityVariation,
  FinanceCustomerChurn,
  FinanceRecurrence,
  FinanceRevenueProjection,
  FinanceServiceMatrix,
} from "@/types/finance";

/**
 * Presentational cells for `/finanzas` (Hito 17b). Follow the "Bento Box"
 * spirit of `docs/hitos/16a_design_blueprint.md` §3: cell SIZE is the
 * hierarchy signal (the grid in `page.tsx` decides which cell spans more
 * columns), one protagonist datum per cell plus at most one supporting one,
 * cifras tabulares (`tabular-nums`, same as `app/(dashboard)/page.tsx`'s
 * existing `KpiCard`), NO glassmorphism on any of these (§3.3: only
 * justified on temporary overlays, never a permanent panel) — plain
 * `border-border bg-card` panels, same token pair the rest of the dashboard
 * already uses. No pixel-perfect layout is prescribed anywhere upstream —
 * composition below is this task's own call, per the brief.
 */

function Cell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-lg border border-border bg-card p-5", className)}>{children}</div>;
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{children}</p>;
}

function InsufficientData({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-sm text-ink-muted">{children}</p>;
}

function TierBadge({ tier, labels }: { tier: "alto" | "bajo" | "sin_datos"; labels: typeof MATRIX_TIER_LABELS }) {
  const toneClass =
    tier === "alto"
      ? "bg-[color-mix(in_oklab,var(--brand-primary)_16%,var(--surface))] text-ink"
      : tier === "bajo"
        ? "bg-muted text-ink-muted"
        : "bg-muted text-ink-muted italic";
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", toneClass)}>{labels[tier]}</span>;
}

// --- Metric 1: revenue projection ------------------------------------------

export function RevenueProjectionCell({
  projection,
  currencyCode,
}: {
  projection: FinanceRevenueProjection;
  currencyCode: string;
}) {
  return (
    <Cell className="md:col-span-2">
      <CellLabel>Proyección de ingresos</CellLabel>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <PeriodFigure
          label="Próximos 7 días"
          amount={projection.confirmedNext7Days.amount}
          count={projection.confirmedNext7Days.bookingCount}
          currencyCode={currencyCode}
          hero
        />
        <PeriodFigure
          label="Próximos 30 días"
          amount={projection.confirmedNext30Days.amount}
          count={projection.confirmedNext30Days.bookingCount}
          currencyCode={currencyCode}
        />
        <PeriodFigure
          label="Realizado (últimos 30 días)"
          amount={projection.completedLast30Days.amount}
          count={projection.completedLast30Days.bookingCount}
          currencyCode={currencyCode}
        />
      </div>
      {projection.noShowLast30Days.bookingCount > 0 && (
        <p className="mt-4 text-sm text-ink">
          No realizado por clientes no presentados (últimos 30 días):{" "}
          <span className="font-semibold tabular-nums">
            {formatCurrencyAmount(projection.noShowLast30Days.amount, currencyCode)}
          </span>{" "}
          <span className="text-ink-muted">
            ({projection.noShowLast30Days.bookingCount === 1
              ? "1 reserva"
              : `${projection.noShowLast30Days.bookingCount} reservas`})
          </span>
        </p>
      )}
      <p className="mt-4 text-xs text-ink-muted">
        Proyección: reservas confirmadas con fecha en el periodo. Realizado: reservas completadas en los últimos 30
        días.
      </p>
    </Cell>
  );
}

function PeriodFigure({
  label,
  amount,
  count,
  currencyCode,
  hero,
}: {
  label: string;
  amount: number;
  count: number;
  currencyCode: string;
  hero?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-ink-muted">{label}</p>
      <p className={cn("mt-1 tabular-nums font-semibold text-ink", hero ? "text-3xl" : "text-xl")}>
        {formatCurrencyAmount(amount, currencyCode)}
      </p>
      <p className="text-xs text-ink-muted">{count === 1 ? "1 reserva" : `${count} reservas`}</p>
    </div>
  );
}

// --- Metric 2: service matrix -----------------------------------------------

export function ServiceMatrixCell({ matrix }: { matrix: FinanceServiceMatrix }) {
  return (
    <Cell className="md:col-span-2">
      <CellLabel>Ingreso generado por servicio (últimos {matrix.windowDays} días)</CellLabel>
      {matrix.services.length === 0 ? (
        <InsufficientData>Todavía no hay servicios activos para comparar.</InsufficientData>
      ) : (
        <div className="mt-3 space-y-2">
          {matrix.services.map((entry) => (
            <div
              key={entry.serviceId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium text-ink">{entry.serviceName}</p>
                <p className="text-xs text-ink-muted">
                  {entry.completedCount === 1 ? "1 reserva completada" : `${entry.completedCount} reservas completadas`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {entry.incomeGenerated.toFixed(2)}
                </span>
                <TierBadge tier={entry.volumeTier} labels={MATRIX_TIER_LABELS} />
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        &quot;Ingreso generado&quot;, no rentabilidad: el sistema no registra costes por servicio. Alto/bajo compara
        cada servicio contra la mediana de tus propios servicios activos.
      </p>
    </Cell>
  );
}

// --- Metric 3: recurrence ----------------------------------------------------

export function RecurrenceCell({ recurrence }: { recurrence: FinanceRecurrence }) {
  return (
    <Cell>
      <CellLabel>Recurrencia de clientes ({recurrence.windowDays} días)</CellLabel>
      {recurrence.status === "insufficient_data" ? (
        <InsufficientData>
          Datos insuficientes: todavía no hay reservas completadas en esta ventana para calcular la recurrencia.
        </InsufficientData>
      ) : (
        <>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">
            {formatRatePercent(recurrence.recurrenceRate ?? 0)}
          </p>
          <p className="text-xs text-ink-muted">
            {recurrence.recurringCustomers} de {recurrence.customersWithActivity} clientes con actividad volvieron al
            menos una vez.
          </p>
        </>
      )}
      <p className="mt-3 text-sm text-ink">
        <span className="font-semibold tabular-nums">{recurrence.newCustomers}</span>{" "}
        <span className="text-ink-muted">clientes nuevos en la ventana</span>
      </p>
    </Cell>
  );
}

// --- Metric 4b: tenant activity churn ---------------------------------------

export function TenantActivityCell({ week, month }: { week: FinanceActivityVariation; month: FinanceActivityVariation }) {
  return (
    <Cell>
      <CellLabel>Actividad del negocio</CellLabel>
      <div className="mt-2 space-y-3">
        <ActivityRow label="Esta semana vs. anterior" variation={week} />
        <ActivityRow label="Este mes vs. anterior" variation={month} />
      </div>
    </Cell>
  );
}

function ActivityRow({ label, variation }: { label: string; variation: FinanceActivityVariation }) {
  if (variation.status === "insufficient_data") {
    return (
      <div>
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="text-sm text-ink-muted italic">Datos insuficientes</p>
      </div>
    );
  }
  const isAlert = variation.alertLevel === "alert";
  return (
    <div>
      <p className="text-xs text-ink-muted">{label}</p>
      <p className={cn("text-lg font-semibold tabular-nums", isAlert ? "text-status-cancelled" : "text-ink")}>
        {formatSignedPercent(variation.variationPct ?? 0)}
      </p>
      <p className="text-xs text-ink-muted">
        {variation.currentPeriodCompleted} vs. {variation.previousPeriodCompleted} reservas completadas
      </p>
    </div>
  );
}

// --- Metric 4a: customer churn alerts ---------------------------------------

export function CustomerChurnCell({ churn }: { churn: FinanceCustomerChurn }) {
  return (
    <Cell className="md:col-span-2">
      <CellLabel>Alertas de inactividad de clientes</CellLabel>
      <p className="mt-1 text-xs text-ink-muted">
        Amarilla desde {churn.yellowThresholdDays} días sin volver, roja desde {churn.redThresholdDays}. No incluye clientes con una reserva futura.
      </p>
      {churn.alerts.length === 0 ? (
        <InsufficientData>Ningún cliente supera el umbral de inactividad todavía.</InsufficientData>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {churn.alerts.map((alert) => (
            <li key={alert.userId} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-ink">{alert.name}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-ink-muted">{formatDaysInactive(alert.daysInactive)}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    alert.level === "red"
                      ? "bg-status-cancelled/15 text-status-cancelled"
                      : "bg-status-pending/15 text-status-pending",
                  )}
                >
                  {CHURN_LEVEL_LABELS[alert.level]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Cell>
  );
}
