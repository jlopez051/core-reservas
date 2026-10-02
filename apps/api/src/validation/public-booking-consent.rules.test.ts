import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldRecordMarketingConsent } from "./public-booking.rules";

/** Marketing consent from the public portal (Hito 20f, CRM Fase 2 A3). */
describe("shouldRecordMarketingConsent", () => {
  it("records only an explicit opt-in from a customer without consent", () => {
    assert.equal(shouldRecordMarketingConsent(true, false), true);
  });
  it("does not rewrite an existing consent", () => {
    assert.equal(shouldRecordMarketingConsent(true, true), false);
  });
  it("never treats an unticked or absent box as a refusal or an opt-in", () => {
    assert.equal(shouldRecordMarketingConsent(false, true), false);
    assert.equal(shouldRecordMarketingConsent(undefined, true), false);
    assert.equal(shouldRecordMarketingConsent(false, false), false);
    assert.equal(shouldRecordMarketingConsent(undefined, false), false);
  });
});
