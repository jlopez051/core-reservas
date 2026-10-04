import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkWhatsAppStartup,
  DEFAULT_GRAPH_API_VERSION,
  isWhatsAppPlatformConfigured,
  parseWhatsAppConfig,
  WHATSAPP_STARTUP_MESSAGES,
  WhatsAppConfigError,
} from "./whatsapp-config";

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

describe("checkWhatsAppStartup", () => {
  const STRONG = "EAAG" + "x7Kq2LmN9pRt4VwZ1aB3cD5eF7gH9iJ0kL2mN4oP6qR8";

  it("always passes outside production", () => {
    assert.equal(checkWhatsAppStartup({}, 3), null);
    assert.equal(checkWhatsAppStartup({ WHATSAPP_ACCESS_TOKEN: "short" }, 0), null);
  });

  it("passes in production without WhatsApp at all", () => {
    assert.equal(checkWhatsAppStartup({ NODE_ENV: "production" }, 0), null);
  });

  it("refuses a business with WhatsApp on and no token", () => {
    assert.equal(checkWhatsAppStartup({ NODE_ENV: "production" }, 1), "MISSING_TOKEN");
  });

  it("refuses short or placeholder tokens and a bad version, naming no value", () => {
    assert.equal(checkWhatsAppStartup({ NODE_ENV: "production", WHATSAPP_ACCESS_TOKEN: "abc123" }, 0), "WEAK_TOKEN");
    assert.equal(
      checkWhatsAppStartup({ NODE_ENV: "production", WHATSAPP_ACCESS_TOKEN: "placeholder-" + STRONG }, 0),
      "WEAK_TOKEN",
    );
    assert.equal(
      checkWhatsAppStartup({ NODE_ENV: "production", WHATSAPP_ACCESS_TOKEN: STRONG, WHATSAPP_GRAPH_API_VERSION: "x" }, 0),
      "INVALID_CONFIG",
    );
    for (const message of Object.values(WHATSAPP_STARTUP_MESSAGES)) {
      assert.doesNotMatch(message, new RegExp(STRONG));
    }
  });

  it("accepts a real-looking token", () => {
    assert.equal(checkWhatsAppStartup({ NODE_ENV: "production", WHATSAPP_ACCESS_TOKEN: STRONG }, 2), null);
  });
});

describe("isWhatsAppPlatformConfigured", () => {
  it("is true only with a token and a valid version", () => {
    assert.equal(isWhatsAppPlatformConfigured({}), false);
    assert.equal(isWhatsAppPlatformConfigured({ WHATSAPP_ACCESS_TOKEN: "tok" }), true);
    assert.equal(isWhatsAppPlatformConfigured({ WHATSAPP_ACCESS_TOKEN: "tok", WHATSAPP_GRAPH_API_VERSION: "x" }), false);
  });
});
