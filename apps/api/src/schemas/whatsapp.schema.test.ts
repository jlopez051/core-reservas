import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DISABLED_WHATSAPP_SETTINGS,
  isWhatsAppReady,
  readWhatsAppSettings,
  tenantWhatsAppAdminSchema,
  tenantWhatsAppNumberSchema,
} from "./whatsapp.schema";

describe("readWhatsAppSettings", () => {
  it("is off for a tenant without settings or with a non-object configJson", () => {
    assert.deepEqual(readWhatsAppSettings(null), DISABLED_WHATSAPP_SETTINGS);
    assert.deepEqual(readWhatsAppSettings([]), DISABLED_WHATSAPP_SETTINGS);
    assert.deepEqual(readWhatsAppSettings({ mood: "editorial" }), DISABLED_WHATSAPP_SETTINGS);
  });

  it("reads valid settings", () => {
    const whatsapp = { enabled: true, phoneNumberId: "123456789012345", countryCode: "34" };
    assert.deepEqual(readWhatsAppSettings({ whatsapp }), whatsapp);
  });

  it("falls back to off for invalid stored values", () => {
    assert.deepEqual(readWhatsAppSettings({ whatsapp: { enabled: "yes", phoneNumberId: null, countryCode: null } }), DISABLED_WHATSAPP_SETTINGS);
    assert.deepEqual(readWhatsAppSettings({ whatsapp: { enabled: true, phoneNumberId: "+34600", countryCode: null } }), DISABLED_WHATSAPP_SETTINGS);
    assert.deepEqual(readWhatsAppSettings({ whatsapp: { enabled: true, phoneNumberId: "12345", countryCode: "+34" } }), DISABLED_WHATSAPP_SETTINGS);
    assert.deepEqual(
      readWhatsAppSettings({ whatsapp: { enabled: true, phoneNumberId: "12345", countryCode: null, extra: 1 } }),
      DISABLED_WHATSAPP_SETTINGS,
    );
  });
});

describe("isWhatsAppReady", () => {
  it("needs both the switch and a sending number", () => {
    assert.equal(isWhatsAppReady({ enabled: true, phoneNumberId: "12345", countryCode: null }), true);
    assert.equal(isWhatsAppReady({ enabled: true, phoneNumberId: null, countryCode: "34" }), false);
    assert.equal(isWhatsAppReady({ enabled: false, phoneNumberId: "12345", countryCode: "34" }), false);
  });
});

describe("admin and platform bodies (WhatsApp fase 1, PR 3)", () => {
  it("the admin body never accepts a number id", () => {
    assert.equal(tenantWhatsAppAdminSchema.safeParse({ enabled: true, countryCode: "34" }).success, true);
    assert.equal(tenantWhatsAppAdminSchema.safeParse({ enabled: true, countryCode: "34", phoneNumberId: "123456789" }).success, false);
    assert.equal(tenantWhatsAppAdminSchema.safeParse({ enabled: true, countryCode: "+34" }).success, false);
  });

  it("the platform body only carries the number id", () => {
    assert.equal(tenantWhatsAppNumberSchema.safeParse({ phoneNumberId: "123456789012345" }).success, true);
    assert.equal(tenantWhatsAppNumberSchema.safeParse({ phoneNumberId: null }).success, true);
    assert.equal(tenantWhatsAppNumberSchema.safeParse({ phoneNumberId: "abc" }).success, false);
    assert.equal(tenantWhatsAppNumberSchema.safeParse({ phoneNumberId: null, enabled: true }).success, false);
  });
});
