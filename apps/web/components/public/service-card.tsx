import type { PublicServiceDto } from "@/types/public";

const PRICE_FORMATTER = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `08c`/`08d` Paso 1: `{{service.durationMin}} min · {{service.price}} €`. */
function formatPrice(price: string): string {
  const value = Number.parseFloat(price);
  return Number.isFinite(value) ? `${PRICE_FORMATTER.format(value)} €` : price;
}

/**
 * Paso 1 service card (`08d` section 6). The ENTIRE card is the tap target
 * (`<button>` wrapping everything, not just the visible "Elegir" label) —
 * avoids the "large visual area, small hit area" anti-pattern, comfortably
 * over the 44px minimum (real area: full width × ~72px+).
 *
 * Copy is verbatim from `08c` — "Se paga en el negocio, no aquí." always on
 * its own line, never collapsed next to the price (deliberate trust
 * signal, never omitted).
 */
export function ServiceCard({ service, onSelect }: { service: PublicServiceDto; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full min-h-[72px] flex-col gap-1 rounded-lg border border-border bg-surface p-4 text-left outline-none transition-colors hover:border-brand-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:bg-muted"
    >
      <span className="line-clamp-2 text-base font-semibold text-ink">{service.name}</span>
      <span className="text-sm text-ink-muted tabular-nums">
        {service.durationMin} min · {formatPrice(service.price)}
      </span>
      <span className="text-[13px] text-ink-muted">Se paga en el negocio, no aquí.</span>
      <span className="mt-2 self-end text-sm font-semibold text-brand-primary">Elegir</span>
    </button>
  );
}

export function ServiceCardSkeleton() {
  return <div aria-hidden="true" className="h-[72px] w-full animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />;
}
