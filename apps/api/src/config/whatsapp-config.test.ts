import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_GRAPH_API_VERSION, parseWhatsAppConfig, WhatsAppConfigError } from "./whatsapp-config";

describe("parseWhatsAppConfig", () => {
  it("is null when the token is unset or blank (WhatsApp off, email only)", () => {
    assert.equal(parseWhatsAppConfig({}), null);
    assert.equal(parseWhatsAppConfig({ WHATSAPP_ACCESS_TOKEN: "   " }), null);
  });

  it("uses the default Graph API version", () => {
    assert.deepEqual(parseWhatsAppConfig({ WHATSAPP_ACCESS_TOKEN: " tok " }), {
      accessToken: "tok",
      graphApiVersion: DEFAULT_GRAPH_API_VERSION,
    });
  });

  it("accepts an override of the version", () => {
    assert.equal(parseWhatsAppConfig({ WHATSAPP_ACCESS_TOKEN: "tok", WHATSAPP_GRAPH_API_VERSION: "v25.0" })?.graphApiVersion, "v25.0");
  });

  it("rejects a malformed version without echoing the token", () => {
    assert.throws(
      () => parseWhatsAppConfig({ WHATSAPP_ACCESS_TOKEN: "secret-token", WHATSAPP_GRAPH_API_VERSION: "latest" }),
      (err: unknown) => err instanceof WhatsAppConfigError && !err.message.includes("secret-token"),
    );
  });
});
