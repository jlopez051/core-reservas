import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_FROM_ADDRESS,
  DEFAULT_PLATFORM_NAME,
  EmailIdentityError,
  MAX_DISPLAY_NAME_LENGTH,
  composeCustomerEnvelope,
  composePlatformSender,
  formatMailbox,
  isValidEmailAddress,
  parseSender,
  resolvePlatformName,
  sanitizeDisplayName,
} from "./email-identity";

const ENV = { RESEND_FROM_EMAIL: "Core Reservas <onboarding@resend.dev>" };

/** A `From` value is safe when it is a single line with exactly one `<addr>` and one `@`. */
function assertSingleMailbox(from: string, expectedAddress: string): void {
  assert.ok(!/[\p{Cc}\p{Zl}\p{Zp}]/u.test(from), `header must be one line: ${JSON.stringify(from)}`);
  assert.ok(from.endsWith(`<${expectedAddress}>`), `address must be the configured one: ${from}`);
  assert.equal(from.split("<").length - 1, 1, "exactly one <");
  assert.equal(from.split(">").length - 1, 1, "exactly one >");
  assert.equal(from.split("@").length - 1, 1, "exactly one @ (no second address in the name)");
}

describe("sanitizeDisplayName", () => {
  it("keeps an ordinary business name (accents, punctuation) untouched", () => {
    assert.equal(sanitizeDisplayName("Barbería Juan & Hijos, S.L."), "Barbería Juan & Hijos, S.L.");
  });

  it("removes CR/LF so the name can never start a new header", () => {
    const out = sanitizeDisplayName("Acme\r\nBcc: victim@example.com\r\nSubject: hacked");
    assert.ok(!/[\r\n]/.test(out));
    assert.ok(!out.includes("@"));
  });

  it("removes quotes, angle brackets, backslash and @", () => {
    assert.equal(sanitizeDisplayName('Evil" <attacker@evil.com>'), "Evil attackerevil.com");
    assert.equal(sanitizeDisplayName("a\\b"), "ab");
  });

  it("removes NUL, unicode line/paragraph separators, bidi overrides and zero-width characters", () => {
    const out = sanitizeDisplayName("A\u{0}B\u{2028}C\u{2029}D\u{202E}E\u{200B}F\u{FEFF}G");
    assert.ok(!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(out));
    assert.equal(out, "A B C D E F G");
  });

  it("collapses whitespace and trims", () => {
    assert.equal(sanitizeDisplayName("   Uno \t  dos   "), "Uno dos");
  });

  it("truncates to the maximum length by code points (never splits an emoji)", () => {
    const out = sanitizeDisplayName("é".repeat(200));
    assert.equal(Array.from(out).length, MAX_DISPLAY_NAME_LENGTH);
    const emoji = sanitizeDisplayName("😀".repeat(200));
    assert.equal(Array.from(emoji).length, MAX_DISPLAY_NAME_LENGTH);
    assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(emoji), "no lone surrogate");
  });

  it("returns an empty string when nothing printable is left", () => {
    assert.equal(sanitizeDisplayName(' <>"\\@ \r\n'), "");
    assert.equal(sanitizeDisplayName(""), "");
  });
});

describe("isValidEmailAddress", () => {
  it("accepts ordinary addresses", () => {
    assert.ok(isValidEmailAddress("info@negocio.es"));
    assert.ok(isValidEmailAddress("a.b+tag@sub.domain.co"));
  });

  it("rejects lists, display names, whitespace, CR/LF and malformed values", () => {
    for (const bad of [
      "",
      "no-at-sign",
      "a@b",
      "a@@b.co",
      "a@b.co, c@d.co",
      "Name <a@b.co>",
      "a@b.co\r\nBcc: x@y.co",
      "a b@c.co",
      "<a@b.co>",
      `${"x".repeat(250)}@b.co`,
    ]) {
      assert.equal(isValidEmailAddress(bad), false, JSON.stringify(bad));
    }
  });
});

describe("parseSender (RESEND_FROM_EMAIL)", () => {
  it("defaults to the sandbox address when unset or blank", () => {
    assert.deepEqual(parseSender(undefined), { address: DEFAULT_FROM_ADDRESS });
    assert.deepEqual(parseSender("   "), { address: DEFAULT_FROM_ADDRESS });
  });

  it("accepts the current 'Name <address>' format", () => {
    assert.deepEqual(parseSender("Core Reservas <onboarding@resend.dev>"), {
      name: "Core Reservas",
      address: "onboarding@resend.dev",
    });
  });

  it("accepts a bare address", () => {
    assert.deepEqual(parseSender("avisos@negocio.es"), { address: "avisos@negocio.es" });
  });

  it("accepts a quoted name and an address-only angle form", () => {
    assert.deepEqual(parseSender('"Avisos, S.L." <avisos@negocio.es>'), { name: "Avisos, S.L.", address: "avisos@negocio.es" });
    assert.deepEqual(parseSender("<avisos@negocio.es>"), { address: "avisos@negocio.es" });
  });

  it("fails closed on an invalid address without echoing the value", () => {
    for (const bad of ["not-an-address", "Name <nope>", "a@b.co\r\nBcc: x@y.co", "Name <a@b.co> trailing"]) {
      assert.throws(
        () => parseSender(bad),
        (err: unknown) => err instanceof EmailIdentityError && !err.message.includes("nope") && !err.message.includes("Bcc"),
        JSON.stringify(bad),
      );
    }
  });
});

describe("formatMailbox", () => {
  it("leaves a plain name bare and quotes one with RFC 5322 specials", () => {
    assert.equal(formatMailbox("Barberia Juan", "a@b.co"), "Barberia Juan <a@b.co>");
    assert.equal(formatMailbox("Juan, S.L.", "a@b.co"), '"Juan, S.L." <a@b.co>');
  });
});

describe("resolvePlatformName / composePlatformSender", () => {
  it("defaults to Core Reservas and honours a PLATFORM_NAME override", () => {
    assert.equal(resolvePlatformName({}), DEFAULT_PLATFORM_NAME);
    assert.equal(resolvePlatformName({ PLATFORM_NAME: "Acme Reservas" }), "Acme Reservas");
  });

  it("sanitizes the override and falls back when it is unusable", () => {
    assert.equal(resolvePlatformName({ PLATFORM_NAME: "Acme\r\nBcc: x" }), "Acme Bcc: x");
    assert.equal(resolvePlatformName({ PLATFORM_NAME: "<>" }), DEFAULT_PLATFORM_NAME);
  });

  it("operator sender keeps the name written in RESEND_FROM_EMAIL, else the platform name", () => {
    assert.equal(composePlatformSender(ENV), "Core Reservas <onboarding@resend.dev>");
    assert.equal(composePlatformSender({ RESEND_FROM_EMAIL: "avisos@negocio.es", PLATFORM_NAME: "Acme" }), "Acme <avisos@negocio.es>");
    assert.equal(composePlatformSender({}), `${DEFAULT_PLATFORM_NAME} <${DEFAULT_FROM_ADDRESS}>`);
  });
});

describe("composeCustomerEnvelope (white-label From / Reply-To)", () => {
  it("uses the tenant name as the visible name and the platform address", () => {
    const { from, replyTo } = composeCustomerEnvelope({ tenantName: "Barbería Juan" }, ENV);
    assert.equal(from, "Barbería Juan <onboarding@resend.dev>");
    assert.equal(replyTo, undefined);
  });

  it("accepts a bare-address RESEND_FROM_EMAIL", () => {
    const { from } = composeCustomerEnvelope({ tenantName: "Estudio Sol" }, { RESEND_FROM_EMAIL: "avisos@negocio.es" });
    assert.equal(from, "Estudio Sol <avisos@negocio.es>");
  });

  it("does not show the platform name from the config when the tenant has one", () => {
    const { from } = composeCustomerEnvelope({ tenantName: "Estudio Sol" }, ENV);
    assert.ok(!from.includes("Core Reservas"));
  });

  it("quotes a tenant name containing punctuation so it stays a single mailbox", () => {
    const { from } = composeCustomerEnvelope({ tenantName: "Juan, Hijos y Cía." }, ENV);
    assert.equal(from, '"Juan, Hijos y Cía." <onboarding@resend.dev>');
  });

  it("falls back to the platform name when the tenant name sanitizes to nothing", () => {
    const { from } = composeCustomerEnvelope({ tenantName: ' <>"@ ' }, ENV);
    assert.equal(from, "Core Reservas <onboarding@resend.dev>");
  });

  it("truncates a very long tenant name", () => {
    const { from } = composeCustomerEnvelope({ tenantName: "N".repeat(500) }, ENV);
    assert.equal(from, `${"N".repeat(MAX_DISPLAY_NAME_LENGTH)} <onboarding@resend.dev>`);
  });

  describe("injection attempts in Tenant.name", () => {
    const attempts: Array<[label: string, name: string]> = [
      ["CRLF + Bcc header", "Acme\r\nBcc: victim@example.com"],
      ["LF + Subject header", "Acme\nSubject: Ganaste un premio"],
      ["closing quote and swapping the address", 'Acme" <attacker@evil.com>, "x'],
      ["angle-bracket address", "Real Bank <security@real-bank.com>"],
      ["backslash escaping the quote", 'Acme\\" <attacker@evil.com>'],
      ["unicode line separator", "Acme\u{2028}Bcc: victim@example.com"],
      ["NUL byte", "Acme\u{0}<x@y.co>"],
      ["bidi override to reorder the display", "\u{202E}moc.live@rekcatta"],
      ["display name that is itself an address", "soporte@tu-banco.com"],
    ];
    for (const [label, name] of attempts) {
      it(`neutralizes: ${label}`, () => {
        const { from } = composeCustomerEnvelope({ tenantName: name }, ENV);
        assertSingleMailbox(from, "onboarding@resend.dev");
      });
    }

    it("shows the neutralized value (documented example)", () => {
      const { from } = composeCustomerEnvelope({ tenantName: "Acme\r\nBcc: victim@example.com" }, ENV);
      assert.equal(from, '"Acme Bcc: victimexample.com" <onboarding@resend.dev>');
    });
  });

  describe("Reply-To", () => {
    it("is included when it is a valid bare address", () => {
      const out = composeCustomerEnvelope({ tenantName: "Estudio Sol", replyTo: "  hola@estudiosol.es " }, ENV);
      assert.equal(out.replyTo, "hola@estudiosol.es");
    });

    it("is omitted when absent, null or blank", () => {
      for (const replyTo of [undefined, null, "", "   "]) {
        const out = composeCustomerEnvelope({ tenantName: "Estudio Sol", replyTo }, ENV);
        assert.equal("replyTo" in out, false);
      }
    });

    it("is dropped (never repaired) when it is a list, has a name, has CR/LF or is malformed", () => {
      for (const replyTo of [
        "a@b.co, c@d.co",
        "Estudio <a@b.co>",
        "a@b.co\r\nBcc: victim@example.com",
        "a@b.co\nX-Injected: 1",
        "sin-arroba",
      ]) {
        const out = composeCustomerEnvelope({ tenantName: "Estudio Sol", replyTo }, ENV);
        assert.equal(out.replyTo, undefined, JSON.stringify(replyTo));
        assert.equal(out.from, "Estudio Sol <onboarding@resend.dev>");
      }
    });
  });

  it("throws (fail closed) when RESEND_FROM_EMAIL is malformed", () => {
    assert.throws(() => composeCustomerEnvelope({ tenantName: "X" }, { RESEND_FROM_EMAIL: "garbage" }), EmailIdentityError);
  });
});
