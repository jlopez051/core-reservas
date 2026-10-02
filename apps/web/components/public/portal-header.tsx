import { cn } from "@/lib/utils";

/** Number of NUMBERED steps of the funnel (`10a` K1/`10b` E3): service, schedule, contact. Step 4 is the result and is not counted. */
export const NUMBERED_STEPS = 3;

/** Small shared helper so every step's H2 has the same look and the same programmatic-focus styling
 * (`08d` section 11, "Gestión de foco entre pasos"): 18/24 semibold. */
export function stepHeadingClassName(extra?: string) {
  // Hito 20a: `mood-heading` gives each Mood its display voice (Geist / Fraunces / Space Mono caps).
  return cn("mood-heading text-lg leading-6 font-semibold text-ink outline-none", extra);
}
