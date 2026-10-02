import { CRM_SEGMENT_DESCRIPTIONS, CRM_SEGMENT_LABELS, CRM_SEGMENT_TONE } from "@/lib/crm-format";
import { cn } from "@/lib/utils";
import type { CrmSegment } from "@/types/crm";

/** CRM segment pill (Hito 20). Colors come from theme tokens only
 * (`CRM_SEGMENT_TONE`); the description is exposed as `title`. */
export function SegmentBadge({ segment, className }: { segment: CrmSegment; className?: string }) {
  return (
    <span
      title={CRM_SEGMENT_DESCRIPTIONS[segment]}
      className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", CRM_SEGMENT_TONE[segment], className)}
    >
      {CRM_SEGMENT_LABELS[segment]}
    </span>
  );
}
