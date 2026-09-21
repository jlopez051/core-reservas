import type { TodayStatus } from "@/lib/business-hours";

/**
 * Pure decisions of the public funnel that need a test (Hito 12 M5): which of the six mutually exclusive
 * views step 1 shows, and whether the progress chrome is visible. Keeping them out of the components makes
 * each dead end (10b non-negotiable 8) have exactly one cause and one message.
 */

/**
 * What step 1 renders:
 * - `closed` / `pastLast`: today has no hours left (`10b` S5) - shown BEFORE the catalog so no tap is wasted;
 * - `loadError`: the services request failed (network / 5xx) - NEVER shown as an empty catalog (`10b` S1);
 * - `loading`: skeleton rows; `emptyCatalog`: loaded fine and there are zero services; `list`: the services.
 */
export type Step1View = "loading" | "list" | "loadError" | "emptyCatalog" | "closed" | "pastLast";

/**
 * @param today - {@link TodayStatus} of the tenant (`getTodayStatus`); duration-independent, so it is known before the services load.
 * @param loading - a services request is in flight.
 * @param failed - the LAST services request failed.
 * @param services - the loaded list, or `null` if none has loaded yet.
 */
export function getStep1View(input: {
  today: TodayStatus;
  loading: boolean;
  failed: boolean;
  services: readonly unknown[] | null;
}): Step1View {
  if (input.today !== "open") {
    return input.today;
  }
  if (input.failed) {
    return "loadError";
  }
  if (input.loading || input.services === null) {
    return "loading";
  }
  return input.services.length === 0 ? "emptyCatalog" : "list";
}

/** `true` when step 1 is an actual funnel in progress (a list or its skeleton), as opposed to a calm dead-end panel. */
export function isFunnelView(view: Step1View): boolean {
  return view === "loading" || view === "list";
}

/** The step to show in the header/progress bar, or `null` (no bar, no counter) on step 1's calm dead-end panels (`10a` 7). */
export function getChromeStep(step: 1 | 2 | 3 | 4, step1View: Step1View): 1 | 2 | 3 | 4 | null {
  return step === 1 && !isFunnelView(step1View) ? null : step;
}
