import type { StatRowProps, StatTileProps } from "@/types/ui-primitives";

/** One figure with its label, optional comparison and hint (Hito 21a §6). */
export function StatTile({ label, value, delta, hint }: StatTileProps) {
  return (
    <div className="min-w-0 py-1 md:px-4 md:py-0 md:first:pl-0">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="mood-figure truncate text-2xl text-ink" title={value}>
          {value}
        </span>
        {delta && <span className="text-xs text-ink-muted">{delta}</span>}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/**
 * Row of 2-4 {@link StatTile}s separated by hairlines (Hito 21a §6). Two
 * columns on narrow screens, one row from `md` up. Only a bottom rule: it
 * usually sits under a {@link Section} title, which already draws one.
 */
export function StatRow({ children, label }: StatRowProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-4 border-b border-border pb-4 md:gap-x-0 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:divide-x md:divide-border"
    >
      {children}
    </div>
  );
}
