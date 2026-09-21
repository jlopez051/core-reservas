import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The brand-colored CTA button used throughout the funnel (`08d` section
 * 8.4) — wraps the shared `components/ui/button.tsx` (shadcn) rather than
 * reimplementing it, per the CTO memo ("components/ui — reutilizable por
 * ambas superficies"). `Button`'s `default` variant already reads
 * `bg-primary`/`text-primary-foreground`, which
 * `app/(public)/[slug]/layout.tsx` overrides to the tenant's WCAG-corrected
 * brand colors — same re-skinning mechanism `app/(dashboard)/layout.tsx`
 * already uses.
 *
 * The one state that can't come from the shared `Button` unmodified is
 * `disabled` (`08d`: "deliberadamente neutro, no una versión atenuada del
 * color de marca" — a neutral fill, not a dimmed brand color). Hito 12 M5: the neutral is now `--border`
 * (was `--muted`, which is the page background of the redesigned portal, so the disabled CTA vanished on
 * desktop) with `--ink-muted` text (was `--ink-disabled`) so the label stays legible.
 * `Button`'s own `disabled:opacity-50` would just fade the brand color
 * instead, so this component overrides the background/text classes
 * explicitly when `disabled`; `cn()` (clsx + tailwind-merge) resolves the
 * conflict in favor of the later, neutral classes.
 *
 * Keyboard focus (Hito 12 M5, `10a` A2/A5/R4) comes from the shared `Button`: a 2px `--ink` outline with a
 * 2px offset (>= 3:1 against the surface, and it survives forced-colors mode), not the old `ring-ring/50`
 * (1.67:1). The brand colour is only the FILL here, with `--brand-on-primary` text (>= 4.58:1 by construction).
 */
export function PrimaryButton({
  loading,
  loadingLabel = "Enviando…",
  disabled,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { loading?: boolean; loadingLabel?: string }) {
  const isDisabled = disabled || loading;

  return (
    <Button
      type="button"
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        "h-13 min-h-11 w-full rounded-sm px-4 text-base font-semibold",
        "bg-brand-primary text-brand-on-primary hover:brightness-[0.94]",
        isDisabled && "bg-border text-ink-muted hover:brightness-100 disabled:opacity-100",
        className,
      )}
      {...props}
    >
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <SpinnerIcon />
          {loadingLabel}
        </span>
      ) : (
        children
      )}
    </Button>
  );
}

function SpinnerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      className="animate-spin motion-reduce:animate-none"
    >
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
