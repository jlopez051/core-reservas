import { CRM_TAG_TONE } from "@/lib/crm-format";
import { cn } from "@/lib/utils";
import type { CrmTagRef } from "@/types/crm";

/** CRM tag pill (Hito 20). Optional `onRemove` renders an accessible × button. */
export function TagPill({ tag, onRemove, className }: { tag: CrmTagRef; onRemove?: () => void; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        CRM_TAG_TONE[tag.colorKey],
        className,
      )}
    >
      {tag.name}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar etiqueta ${tag.name}`}
          className="-mr-1 rounded-full px-1 leading-none outline-none hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring"
        >
          ×
        </button>
      )}
    </span>
  );
}
