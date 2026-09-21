import { test } from "node:test";
import assert from "node:assert/strict";
import { getChromeStep, getStep1View, isFunnelView } from "./public-funnel";

const someServices = [{ id: "s1" }];

test("a failed load is a load error, NEVER an empty catalog (10b S1)", () => {
  assert.equal(getStep1View({ today: "open", loading: false, failed: true, services: null }), "loadError");
  // Even if an earlier attempt had produced a (stale) list, the last failure wins so the retry is offered.
  assert.equal(getStep1View({ today: "open", loading: false, failed: true, services: someServices }), "loadError");
  // While retrying, the error panel stays (its button shows the loading state).
  assert.equal(getStep1View({ today: "open", loading: true, failed: true, services: null }), "loadError");
});

test("empty catalog only when the load SUCCEEDED and returned zero", () => {
  assert.equal(getStep1View({ today: "open", loading: false, failed: false, services: [] }), "emptyCatalog");
  assert.equal(getStep1View({ today: "open", loading: false, failed: false, services: someServices }), "list");
});

test("loading until the first answer", () => {
  assert.equal(getStep1View({ today: "open", loading: true, failed: false, services: null }), "loading");
  assert.equal(getStep1View({ today: "open", loading: false, failed: false, services: null }), "loading");
});

test("no hours left today wins over everything else and is known before the services load (10b S5)", () => {
  assert.equal(getStep1View({ today: "closed", loading: true, failed: false, services: null }), "closed");
  assert.equal(getStep1View({ today: "pastLast", loading: false, failed: true, services: null }), "pastLast");
  assert.equal(getStep1View({ today: "closed", loading: false, failed: false, services: someServices }), "closed");
});

test("chrome (progress bar + counter) exists only for a real funnel", () => {
  assert.equal(isFunnelView("loading"), true);
  assert.equal(isFunnelView("list"), true);
  for (const dead of ["loadError", "emptyCatalog", "closed", "pastLast"] as const) {
    assert.equal(isFunnelView(dead), false);
    assert.equal(getChromeStep(1, dead), null);
  }
  assert.equal(getChromeStep(1, "list"), 1);
  // Later steps always keep it, whatever step 1 would show now.
  for (const s of [2, 3, 4] as const) {
    assert.equal(getChromeStep(s, "closed"), s);
  }
});
