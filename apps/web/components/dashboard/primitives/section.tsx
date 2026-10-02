import { useId } from "react";
import type { SectionProps } from "@/types/ui-primitives";

/** Titled block with a hairline under the title, no card by default (Hito 21a §6). */
export function Section({ title, action, children }: SectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
        <h2 id={headingId} className="mood-heading text-base text-ink">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
