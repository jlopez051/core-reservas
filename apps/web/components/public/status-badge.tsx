import { copy } from "@/lib/public-copy";

/**
 * "Pendiente de confirmación" badge - Paso 4 (`08d` section 9.1). Fixed,
 * non-brandable system color, on purpose: this must never look like a
 * `CONFIRMED` (green) or `CANCELLED` (red) state, and must never carry the
 * tenant's own brand color (would visually imply "solicitar"/"confirmar"
 * are the same thing - the one non-negotiable rule of this whole spec, see
 * `08d` section 1, principle 3). Unchanged by the Hito 12 M5 redesign except that
 * its text now comes from the copy dictionary.
 */
export function PendingStatusBadge() {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold"
      style={{
        background: "var(--status-pending)",
        color: "var(--status-pending-foreground)",
        borderColor: "var(--status-pending-ring)",
      }}
    >
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: "var(--status-pending-foreground)" }} />
      {copy("step4.badge")}
    </span>
  );
}
