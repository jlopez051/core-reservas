import { useEffect, useRef } from "react";
import { PrimaryButton } from "@/components/public/primary-button";
import { copy } from "@/lib/public-copy";

/**
 * A list (services, or the `Resource` options) could not be LOADED (`10b` S1, `10a` 7): a network or 5xx
 * failure. It must never be shown as "the business has no services" - that would be a false statement about
 * the business and a dead end. Same inline banner as `ErrorBanner` (destructive bar, title in `--ink`), with
 * a primary "Reintentar" that re-runs the load; `retrying` puts the button in its loading state.
 * Focus moves here on mount so a screen reader announces it (`role="alert"`).
 */
export function LoadError({ title, retrying, onRetry }: { title: string; retrying: boolean; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-lg border border-l-4 border-border border-l-destructive p-4 outline-none"
      style={{ background: "var(--error-surface)" }}
    >
      <p className="text-base font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{copy("step1.loadError.body")}</p>
      <div className="mt-3">
        <PrimaryButton
          type="button"
          onClick={onRetry}
          loading={retrying}
          loadingLabel={copy("step1.loadError.action")}
          className="h-11 md:w-auto"
        >
          {copy("step1.loadError.action")}
        </PrimaryButton>
      </div>
    </div>
  );
}
