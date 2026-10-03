import Link from "next/link";
import { formatCurrencyAmount, formatWholePercent, productsShare } from "@/lib/finanzas-format";
import { formatUnits } from "@/lib/product-format";
import { amountDelta, rateDelta } from "@/lib/resource-format";
import type { FinanceProducts } from "@/types/product";

/** Rows of the ranking shown in the cell. */
const RANKING_ROWS = 5;

/**
 * Hito 23a: the "Productos" cell of `/finanzas`. Sales of the last 4 weeks
 * against the 4 before, the weight of products in the total income over the
 * same windows, and the ranking of the last 90 days. Same Bento rules as the
 * other cells (border, card background, tabular figures, theme tokens only).
 */
export function ProductsCell({ products, currencyCode }: { products: FinanceProducts; currencyCode: string }) {
  const money = (amount: number) => formatCurrencyAmount(amount, currencyCode);
  const { current, previous } = products.kpis;
  const weeks = Math.round(products.kpis.windowDays / 7);
  const share = productsShare(current.income, products.bookingIncome.current);
  const previousShare = productsShare(previous.income, products.bookingIncome.previous);
  const entries = products.ranking.entries.slice(0, RANKING_ROWS);
  const delta = amountDelta(current.income, previous.income);

  return (
    <div className="rounded-lg border border-border bg-card p-5 md:col-span-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Productos</p>
        <Link href="/products" className="text-xs text-ink-muted underline-offset-2 hover:text-ink hover:underline">
          Ver productos
        </Link>
      </div>

      <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{money(current.income)}</p>
      <p className="text-xs text-ink-muted">
        Ventas de las últimas {weeks} semanas{delta ? ` · ${delta} frente a las ${weeks} anteriores` : ""}.
      </p>

      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-ink-muted">Unidades</dt>
          <dd className="font-semibold tabular-nums text-ink">{current.units}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Ticket medio</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {current.averageTicket === null ? "—" : money(current.averageTicket)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Peso en tus ingresos</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {share === null ? "—" : formatWholePercent(share)}
            {share !== null && previousShare !== null && (
              <span className="ml-1 text-xs font-normal text-ink-muted">{rateDelta(share, previousShare)}</span>
            )}
          </dd>
        </div>
      </dl>

      <p className="mt-5 text-xs text-ink-muted">Más vendidos · últimos {products.ranking.windowDays} días</p>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Aún no hay ventas registradas en este periodo.</p>
      ) : (
        <ul className="mt-2 space-y-2.5">
          {entries.map((entry) => (
            <li key={entry.productId} className="space-y-1 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <Link
                  href={`/products/${entry.productId}`}
                  className="truncate text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  title={entry.productName}
                >
                  {entry.productName}
                </Link>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {formatUnits(entry.units)} · {money(entry.income)}
                </span>
              </div>
              <span className="grid h-2 rounded-full bg-muted" aria-hidden="true">
                <span
                  className="block h-2 rounded-full bg-brand-primary"
                  style={{ width: `${Math.min(Math.max(entry.share, 0), 1) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
