import { test } from "node:test";
import assert from "node:assert/strict";
import { getChromeStep, getStep1View, isFunnelView } from "./public-funnel";

const someServices = [{ id: "s1" }];

test("a failed load is a load error, NEVER an empty catalog (10b S1)", () => {
  assert.equal(getStep1View({ loading: false, failed: true, services: null }), "loadError");
  // Even if an earlier attempt had produced a (stale) list, the last failure wins so the retry is offered.
  assert.equal(getStep1View({ loading: false, failed: true, services: someServices }), "loadError");
  // While retrying, the error panel stays (its button shows the loading state).
  assert.equal(getStep1View({ loading: true, failed: true, services: null }), "loadError");
});

test("empty catalog only when the load SUCCEEDED and returned zero", () => {
  assert.equal(getStep1View({ loading: false, failed: false, services: [] }), "emptyCatalog");
  assert.equal(getStep1View({ loading: false, failed: false, services: someServices }), "list");
});

test("loading until the first answer", () => {
  assert.equal(getStep1View({ loading: true, failed: false, services: null }), "loading");
  assert.equal(getStep1View({ loading: false, failed: false, services: null }), "loading");
});

// Hito 13 M6: "today has no hours left" no longer gates step 1 (`docs/hitos/13c_m6_future_dates.md` -
// once a day selector exists in step 2, it is not a dead end). `getStep1View` therefore no longer takes
// a `today` parameter at all; `Step1Service` renders that signal itself as a non-blocking notice.
test("Step1View has exactly 4 values now that the 'today closed/pastLast' early gate is retired (Hito 13 M6)", () => {
  assert.equal(getStep1View({ loading: false, failed: false, services: someServices }), "list");
  assert.equal(getStep1View({ loading: false, failed: false, services: [] }), "emptyCatalog");
});

test("chrome (progress bar + counter) exists only for a real funnel", () => {
  assert.equal(isFunnelView("loading"), true);
  assert.equal(isFunnelView("list"), true);
  for (const dead of ["loadError", "emptyCatalog"] as const) {
    assert.equal(isFunnelView(dead), false);
    assert.equal(getChromeStep(1, dead), null);
  }
  assert.equal(getChromeStep(1, "list"), 1);
  // Later steps always keep it, whatever step 1 would show now.
  for (const s of [2, 3, 4] as const) {
    assert.equal(getChromeStep(s, "emptyCatalog"), s);
  }
});
