import { cn } from "@/lib/utils";
import { CheckIcon } from "@/components/public/check-icon";
import { FOCUS_OUTLINE, HOVER_TINT } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import { splitSlotsByPartOfDay } from "@/lib/public-format";

/**
 * Step 2 time grid (`10a` 3.1/3.3/7, Hito 12 M5): 4 columns on mobile (5 from 640px), chips at least 44px
 * tall with an 8px gap, Geist Mono 15px. When there are slots both before and after 14:00 they are grouped
 * under "Mañana" / "Tarde" (`10a` 5.4; SIN FIRMA DE MARKETING); a single group needs no heading. A SELECTED slot
 * is the brand fill + a check (never colour alone, `10a` R8) + `aria-pressed`. `aria-label` includes the
 * resource name whenever there is more than one, so a screen reader never announces a bare "11:00"
 * (`08d` section 11). The empty cases are NOT rendered here: `step2-schedule.tsx` picks the right one of the
 * three empty states from `diagnoseSlots`.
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
  /** Present only when `resources.length > 1` - see `08d` section 11's `aria-label` rule. */
  resourceNameForLabel: string | null;
}) {
  const { morning, afternoon } = splitSlotsByPartOfDay(slots);
  const grouped = morning.length > 0 && afternoon.length > 0;

  const renderGrid = (list: string[]) => (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
      {list.map((slot) => {
        const isSelected = slot === selected;
        return (
          <button
            key={slot}
            type="button"
            aria-pressed={isSelected}
            aria-label={resourceNameForLabel ? `${slot}, ${resourceNameForLabel}` : undefined}
            onClick={() => onSelect(slot)}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-sm border font-mono text-[15px] font-medium transition-colors",
              FOCUS_OUTLINE,
              isSelected
                ? "border-transparent bg-brand-primary text-brand-on-primary"
                : cn("border-border-strong bg-surface text-ink", HOVER_TINT),
            )}
          >
            {isSelected ? <CheckIcon /> : null}
            {slot}
          </button>
        );
      })}
    </div>
  );

  if (!grouped) {
    return renderGrid(slots);
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={copy("step2.group.morning")}>
        <p aria-hidden="true" className="mb-2 font-mono text-[13px] tracking-[0.08em] text-ink-muted uppercase">
          {copy("step2.group.morning")}
        </p>
        {renderGrid(morning)}
      </div>
      <div role="group" aria-label={copy("step2.group.afternoon")}>
        <p aria-hidden="true" className="mb-2 font-mono text-[13px] tracking-[0.08em] text-ink-muted uppercase">
          {copy("step2.group.afternoon")}
        </p>
        {renderGrid(afternoon)}
      </div>
    </div>
  );
}

export function TimeSlotGridSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 gap-2 sm:grid-cols-5">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-sm bg-border motion-reduce:animate-none" />
      ))}
    </div>
  );
}
