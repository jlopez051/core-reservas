import { cn } from "@/lib/utils";

/**
 * Paso 2 time-of-day grid (`08d` section 7.2) — 3 columns mobile, 4 tablet,
 * 6 desktop, `44px` chips, `8px` gap (anti-mis-tap spacing, spec's own
 * numeric justification). `aria-label` includes the resource name whenever
 * there's more than one, so a screen reader never announces a bare "11:00"
 * with no context of which resource it belongs to (`08d` section 11).
 */
export function TimeSlotGrid({
  slots,
  selected,
  onSelect,
  resourceNameForLabel,
}: {
  slots: string[];
  selected: string | null;
  onSelect: (slot: string) => void;
  /** Present only when `resources.length > 1` — see
   * `08d` section 11's `aria-label` rule. */
  resourceNameForLabel: string | null;
}) {
  if (slots.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-6 text-center">
        <p className="text-sm text-ink-muted">
          No hay horarios suficientes para este servicio hoy.
          <br />
          Prueba con un servicio más corto, o vuelve a intentarlo otro día.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {slots.map((slot) => {
        const isSelected = slot === selected;
        return (
          <button
            key={slot}
            type="button"
            aria-pressed={isSelected}
            aria-label={resourceNameForLabel ? `${slot}, ${resourceNameForLabel}` : undefined}
            onClick={() => onSelect(slot)}
            className={cn(
              "flex h-11 items-center justify-center rounded-md border text-[15px] font-semibold tabular-nums outline-none transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              isSelected
                ? "border-transparent bg-brand-primary text-brand-on-primary"
                : "border-border bg-surface text-ink hover:border-brand-primary/40",
            )}
          >
            {isSelected ? <CheckIcon /> : null}
            {slot}
          </button>
        );
      })}
    </div>
  );
}

export function TimeSlotGridSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="mr-1 inline-block">
      <path d="M2 6.5L4.5 9L10 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
