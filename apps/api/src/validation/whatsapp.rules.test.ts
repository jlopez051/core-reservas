import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasWhatsAppConsent, shouldRecordWhatsAppOptIn, toWhatsAppRecipient } from "./whatsapp.rules";

const T1 = new Date("2026-10-01T10:00:00Z");
const T2 = new Date("2026-10-02T10:00:00Z");

describe("hasWhatsAppConsent", () => {
  it("is false without an opt-in", () => {
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: null, whatsappOptOutAt: null }), false);
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: null, whatsappOptOutAt: T1 }), false);
  });
  it("is true with an opt-in and no later opt-out", () => {
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: T1, whatsappOptOutAt: null }), true);
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: T2, whatsappOptOutAt: T1 }), true);
  });
  it("is false once withdrawn after the opt-in", () => {
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: T1, whatsappOptOutAt: T2 }), false);
    assert.equal(hasWhatsAppConsent({ whatsappOptInAt: T1, whatsappOptOutAt: T1 }), false);
  });
});

describe("shouldRecordWhatsAppOptIn", () => {
  const none = { whatsappOptInAt: null, whatsappOptOutAt: null };
  const given = { whatsappOptInAt: T1, whatsappOptOutAt: null };
  const withdrawn = { whatsappOptInAt: T1, whatsappOptOutAt: T2 };

  it("records an explicit opt-in from a customer without consent, also after a withdrawal", () => {
    assert.equal(shouldRecordWhatsAppOptIn(true, none), true);
    assert.equal(shouldRecordWhatsAppOptIn(true, withdrawn), true);
  });
  it("does not rewrite an existing consent", () => {
    assert.equal(shouldRecordWhatsAppOptIn(true, given), false);
  });
  it("never reads an unticked or absent box as an opt-in", () => {
    for (const state of [none, given, withdrawn]) {
      assert.equal(shouldRecordWhatsAppOptIn(false, state), false);
      assert.equal(shouldRecordWhatsAppOptIn(undefined, state), false);
    }
  });
});

describe("toWhatsAppRecipient", () => {
  it("strips + and 00 international prefixes", () => {
    assert.equal(toWhatsAppRecipient("+34600111222", null), "34600111222");
    assert.equal(toWhatsAppRecipient("0034600111222", null), "34600111222");
    assert.equal(toWhatsAppRecipient("+525512345678", "34"), "525512345678");
  });
  it("adds the tenant's calling code to a national number", () => {
    assert.equal(toWhatsAppRecipient("600111222", "34"), "34600111222");
    assert.equal(toWhatsAppRecipient("0600111222", "33"), "33600111222");
  });
  it("refuses to guess a country", () => {
    assert.equal(toWhatsAppRecipient("600111222", null), null);
  });
  it("rejects numbers that end up too short, too long or not digits", () => {
    assert.equal(toWhatsAppRecipient("+123456", null), null);
    assert.equal(toWhatsAppRecipient("+1234567890123456", null), null);
    assert.equal(toWhatsAppRecipient("+0600111222", null), null);
    assert.equal(toWhatsAppRecipient("600111222", "+34"), null);
  });
});
