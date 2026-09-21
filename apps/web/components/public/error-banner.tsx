"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BookingErrorCopy } from "@/lib/booking-error-copy";

/**
 * Inline error/friction banner for all 7 booking-submission failure cases
 * (`08c` section 3, `08d` section 10). ALWAYS inline at the point of
 * failure, never a modal/toast (`08d` section 10.2) — the caller decides
 * placement by where it renders this component.
 *
 * Focus management: moves focus to itself on mount (`tabIndex={-1}` +
 * `.focus()`), announcing the error to screen readers without depending on
 * the user visually finding it — `08d` section 10.2/11.
 */
export function ErrorBanner({
  copy,
  onAction,
  onDismiss,
}: {
  copy: BookingErrorCopy;
  /** Called when the action button (secondary/primary levels) is pressed. */
  onAction?: () => void;
  /** Called for the tertiary ("Entendido") dismiss-only case. */
  onDismiss?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const attenuated = copy.severity === "attenuated";

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn(
        "mt-4 rounded-lg border p-4 outline-none",
        "border-l-4",
        attenuated ? "border-l-ink-muted" : "border-l-destructive",
      )}
      style={{ background: "var(--error-surface)", borderColor: "var(--border)" }}
    >
      {/* Title in `--ink` (18:1), not `--destructive` (4.22-4.35:1 on this surface): a 16px semibold title is NOT
          "large text" for WCAG (that is >= 24px, or >= 18.66px bold), so it needs 4.5:1 (`10a` 1.3). The error is
          signalled by the left bar (`--destructive`, non-text) instead. */}
      <p className="text-base font-semibold text-ink">{copy.title}</p>
      <p className="mt-1 text-sm text-ink-muted">{copy.body}</p>

      {copy.actionLabel ? (
        <div className="mt-3">
          {copy.recovery === "primary" ? (
            <Button
              type="button"
              onClick={onAction}
              className="h-11 min-h-11 w-full bg-brand-primary px-4 text-brand-on-primary hover:brightness-[0.94] md:w-auto"
            >
              {copy.actionLabel}
            </Button>
          ) : copy.recovery === "secondary" ? (
            <Button
              type="button"
              variant="outline"
              onClick={onAction}
              className="h-11 min-h-11 w-full px-4 md:w-auto"
            >
              {copy.actionLabel}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={onDismiss}
              className="h-11 min-h-11 px-4 underline-offset-4 hover:underline"
            >
              {copy.actionLabel}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
