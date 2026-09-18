import { cn } from "@/lib/utils";
import type { PublicResourceDto } from "@/types/public";

/**
 * Paso 2 resource selector (`08d` section 7.1). The CALLER decides whether
 * to render this row at all — per spec, when `resources.length <= 1` there
 * is no real choice to offer and the row is omitted entirely ("cero UI
 * muerta"); see `components/public/step2-schedule.tsx`.
 *
 * Text is `{{resource.name}}` verbatim — never a niche label like
 * "profesional"/"sala" added on top (`08c` Paso 2 rule, root CLAUDE.md
 * section 2's domain-agnostic terminology).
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
        "min-h-11 shrink-0 scroll-mx-4 snap-start rounded-md border px-4 text-sm font-medium outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        selected
          ? "border-transparent bg-brand-primary text-brand-on-primary"
          : "border-border bg-surface text-ink hover:border-brand-primary/40",
      )}
    >
      {resource.name}
    </button>
  );
}
