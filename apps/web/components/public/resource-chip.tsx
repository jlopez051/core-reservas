import { cn } from "@/lib/utils";
import { CheckIcon } from "@/components/public/check-icon";
import { FOCUS_OUTLINE, HOVER_TINT } from "@/components/public/styles";
import type { PublicResourceDto } from "@/types/public";

/**
 * Step 2 resource selector (`08d` section 7.1, restyled by `10a` 3.3/7). The CALLER decides whether to
 * render this row at all: with `resources.length <= 1` there is no real choice, so the row is omitted
 * ("cero UI muerta"); see `components/public/step2-schedule.tsx`. Text is `{{resource.name}}` verbatim -
 * never a niche label added on top (root CLAUDE.md section 2). Selected = brand fill + check + `aria-pressed`
 * (not colour alone, `10a` R8); the edge of an unselected chip is `--border-strong` (>= 3:1, A3).
 */
export function ResourceChip({
  resource,
  selected,
  onSelect,
}: {
  resource: PublicResourceDto;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "inline-flex min-h-11 shrink-0 scroll-mx-4 snap-start items-center rounded-sm border px-4 text-sm font-medium transition-colors",
        FOCUS_OUTLINE,
        selected
          ? "border-transparent bg-brand-primary text-brand-on-primary"
          : cn("border-border-strong bg-surface text-ink", HOVER_TINT),
      )}
    >
      {selected ? <CheckIcon /> : null}
      {resource.name}
    </button>
  );
}
