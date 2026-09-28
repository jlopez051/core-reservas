/**
 * Pure decisions of the public funnel that need a test (Hito 12 M5): which of the four mutually exclusive
 * views step 1 shows, and whether the progress chrome is visible. Keeping them out of the components makes
 * each dead end (10b non-negotiable 8) have exactly one cause and one message.
 *
 * Hito 13 M6 (`docs/hitos/13c_m6_future_dates.md`): step 1 no longer BLOCKS on "today has no hours left"
 * (`10b` S5's original `closed`/`pastLast` views, removed from {@link Step1View}). That early gate existed
 * only because the portal offered exactly one bookable day; once a day selector exists (step 2), "today is
 * closed" is no longer a dead end - the customer can still pick a service and then a different day. The
 * `TodayStatus` info is NOT discarded: `Step1Service` still shows it, as a non-blocking notice above the
 * (still fully usable) service list - see its own doc comment.
 */

/**
 * What step 1 renders:
 * - `loadError`: the services request failed (network / 5xx) - NEVER shown as an empty catalog (`10b` S1);
 * - `loading`: skeleton rows; `emptyCatalog`: loaded fine and there are zero services; `list`: the services.
 */
export type Step1View = "loading" | "list" | "loadError" | "emptyCatalog";

/**
 * @param loading - a services request is in flight.
 * @param failed - the LAST services request failed.
 * @param services - the loaded list, or `null` if none has loaded yet.
 */
export function getStep1View(input: { loading: boolean; failed: boolean; services: readonly unknown[] | null }): Step1View {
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
