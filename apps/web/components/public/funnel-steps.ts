import type { PortalCopyKey } from "@/lib/public-copy";

/**
 * The three numbered steps of the funnel as the step indicators name them (Hito 21e): service, schedule,
 * contact. Step 4 is the result and is not a step of its own (`10b` E3), same rule as `NUMBERED_STEPS`.
 */
export const FUNNEL_STEPS: readonly { n: 1 | 2 | 3; label: PortalCopyKey; hint: PortalCopyKey }[] = [
  { n: 1, label: "steps.service", hint: "steps.service.hint" },
  { n: 2, label: "steps.schedule", hint: "steps.schedule.hint" },
  { n: 3, label: "steps.contact", hint: "steps.contact.hint" },
];

/** State of one numbered step for the funnel position `current` (1-4, or `null` for the calm step-1 states). */
export function stepState(n: 1 | 2 | 3, current: 1 | 2 | 3 | 4 | null): "done" | "current" | "todo" {
  if (current === null) return n === 1 ? "current" : "todo";
  if (n < current) return "done";
  return n === current ? "current" : "todo";
}
