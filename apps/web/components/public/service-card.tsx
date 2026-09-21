import { cn } from "@/lib/utils";
import { FOCUS_OUTLINE, HOVER_TINT } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import { formatServicePrice } from "@/lib/public-format";
import type { PublicServiceDto } from "@/types/public";

/**
 * Step 1 service row (`10a` 3.3/7, Hito 12 M5). The ENTIRE row is the `<button>` (no separate "Elegir"
 * label: `10b` S3), so the tap target is the full width x at least 64px. Name 16/600 (2 lines max),
 * price and duration in Geist Mono, a `--border-strong` outline so the control's edge is >= 3:1
 * (`10a` A3). The price is omitted when it is 0 (`10b` S4). The "Se paga en el negocio, no aquí."
 * guarantee is shown ONCE above the list (`step1.payNote`), not per row (`10b` S2/`10a` K11).
 */
export function ServiceCard({ service, onSelect }: { service: PublicServiceDto; onSelect: () => void }) {
  const price = formatServicePrice(service.price);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 rounded-md border border-border-strong bg-surface px-4 py-3 text-left transition-colors active:bg-muted",
        HOVER_TINT,
        FOCUS_OUTLINE,
      )}
    >
      <span className="line-clamp-2 text-base font-semibold text-ink" title={service.name}>
        {service.name}
      </span>
      {price ? <span className="font-mono text-[15px] font-medium text-ink">{copy("service.price", { price })}</span> : <span />}
      <span className="font-mono text-[13px] text-ink-muted">{copy("service.durationMin", { durationMin: service.durationMin })}</span>
    </button>
  );
}

export function ServiceCardSkeleton() {
  return <div aria-hidden="true" className="h-16 w-full animate-pulse rounded-md bg-border motion-reduce:animate-none" />;
}
