import type { ReactNode } from "react";

/**
 * Calm "nothing to pick" panel (`10a` 7, `10b` non-negotiable 8): centred 16px ink title + 14px muted
 * body, no icon, no progress bar. Used for the THREE distinct empty causes of an empty grid (closed today /
 * last hour already passed / the service does not fit), for the catalog with no services, and for "no
 * options". `action` (optional) is the way out when there is one; otherwise the text says what to do.
 */
export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-6 text-center">
      <h2 className="text-base font-normal text-ink">{title}</h2>
      {body ? <p className="mt-1 text-sm text-ink-muted">{body}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
