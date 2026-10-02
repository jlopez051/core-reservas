import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  assertProductionBookingLinkSecret,
  assertProductionJwtSecret,
  assertProductionPlatformApiKey,
  assessJwtSecret,
  assessPlatformApiKey,
  DEFAULT_LOGIN_RATE_LIMIT,
  DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS,
  MAX_TRUST_PROXY_HOPS,
  MIN_PRODUCTION_JWT_SECRET_LENGTH,
  MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH,
  parseLoginRateLimitConfig,
  parseMaxAdvanceDays,
  parseTrustProxy,
  resolveBookingLinkSecret,
  DEV_BOOKING_LINK_SECRET,
  SecurityConfigError,
} from "./security-config";

const STRONG = "3f9a0c1d7e5b42a8b6c4d2e0f1a39587c6b4d2e0f1a3958774c2e0d1f3a5b79c8e6d4b2a0f1e3c5a"; // hex-like, 80 chars

describe("parseTrustProxy", () => {
  it("defaults to false (SAFE) when unset, empty, false or 0", () => {
    for (const raw of [undefined, "", "  ", "false", "FALSE", "0"]) {
      assert.equal(parseTrustProxy(raw), false, `raw=${JSON.stringify(raw)}`);
    }
  });

  it("accepts a hop count", () => {
    assert.equal(parseTrustProxy("1"), 1);
    assert.equal(parseTrustProxy(" 2 "), 2);
    assert.equal(parseTrustProxy(String(MAX_TRUST_PROXY_HOPS)), MAX_TRUST_PROXY_HOPS);
  });

  it("rejects values that would trust a client-controlled header or are malformed", () => {
    for (const raw of ["true", "loopback", "10.0.0.0/8", "-1", "1.5", "abc", String(MAX_TRUST_PROXY_HOPS + 1), "99999999999"]) {
      assert.throws(() => parseTrustProxy(raw), SecurityConfigError, `raw=${raw}`);
    }
  });
});

describe("parseLoginRateLimitConfig", () => {
  it("uses the documented defaults when nothing is set", () => {
    assert.deepEqual(parseLoginRateLimitConfig({}), DEFAULT_LOGIN_RATE_LIMIT);
    assert.deepEqual(DEFAULT_LOGIN_RATE_LIMIT, { windowMs: 15 * 60_000, maxPerIdentity: 8, maxPerIp: 30 });
  });

  it("reads overrides", () => {
    assert.deepEqual(
      parseLoginRateLimitConfig({
        LOGIN_RATE_WINDOW_MINUTES: "5",
        LOGIN_MAX_ATTEMPTS_PER_IDENTITY: "3",
        LOGIN_MAX_ATTEMPTS_PER_IP: "100",
      }),
      { windowMs: 5 * 60_000, maxPerIdentity: 3, maxPerIp: 100 },
    );
  });

  it("rejects unusable values instead of silently running unlimited", () => {
    for (const bad of [{ LOGIN_RATE_WINDOW_MINUTES: "0" }, { LOGIN_MAX_ATTEMPTS_PER_IDENTITY: "-1" }, { LOGIN_MAX_ATTEMPTS_PER_IP: "many" }, { LOGIN_MAX_ATTEMPTS_PER_IDENTITY: "0" }]) {
      assert.throws(() => parseLoginRateLimitConfig(bad), SecurityConfigError, JSON.stringify(bad));
    }
  });
});

describe("parseMaxAdvanceDays", () => {
  it("defaults to 14 (founder-approved) and accepts overrides including 0", () => {
    assert.equal(DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS, 14);
    assert.equal(parseMaxAdvanceDays(undefined), 14);
    assert.equal(parseMaxAdvanceDays(""), 14);
    assert.equal(parseMaxAdvanceDays("30"), 30);
    assert.equal(parseMaxAdvanceDays("0"), 0);
  });

  it("rejects negative, fractional, non-numeric and absurd values", () => {
    for (const raw of ["-1", "1.5", "two weeks", "366"]) {
      assert.throws(() => parseMaxAdvanceDays(raw), SecurityConfigError, raw);
    }
  });
});

describe("assessJwtSecret", () => {
  it("accepts a long, varied secret (including the one the docs tell you to generate)", () => {
    assert.deepEqual(assessJwtSecret(STRONG), { ok: true });
    assert.deepEqual(assessJwtSecret("a".repeat(8) + "B7$k9Zq!" + "x1Y2z3W4v5U6t7S8r9"), { ok: true });
  });

  it("rejects an absent or blank secret", () => {
    for (const secret of [undefined, "", "   "]) {
      assert.deepEqual(assessJwtSecret(secret), { ok: false, reason: "MISSING" });
    }
  });

  it("rejects short secrets", () => {
    assert.deepEqual(assessJwtSecret("k9Zq!B7$x1Y2"), { ok: false, reason: "TOO_SHORT" });
    assert.deepEqual(assessJwtSecret("x".repeat(MIN_PRODUCTION_JWT_SECRET_LENGTH - 1)), { ok: false, reason: "TOO_SHORT" });
  });

  it("rejects known example values, whatever their case or padding", () => {
    for (const secret of [
      "dev-local-placeholder-change-me",
      "DEV-LOCAL-PLACEHOLDER-CHANGE-ME",
      "  change-me  ",
      "secret",
      "changeme",
      // Padded to a "good" length: the placeholder marker still gives it away.
      "dev-local-placeholder-change-me-but-now-it-is-long-enough-1234567890",
      "my-production-secret-example-3f9a0c1d7e5b42a8b6c4d2e0",
    ]) {
      assert.deepEqual(assessJwtSecret(secret), { ok: false, reason: "KNOWN_EXAMPLE" }, secret);
    }
  });

  it("rejects long but low-variety values", () => {
    assert.deepEqual(assessJwtSecret("a".repeat(64)), { ok: false, reason: "LOW_ENTROPY" });
    assert.deepEqual(assessJwtSecret("ab".repeat(40)), { ok: false, reason: "LOW_ENTROPY" });
    assert.deepEqual(assessJwtSecret("01234567".repeat(10)), { ok: false, reason: "LOW_ENTROPY" });
  });

  it("stays in sync with .env.example: the shipped JWT_SECRET example must be rejected", () => {
    const envExample = readFileSync(join(__dirname, "..", "..", "..", "..", ".env.example"), "utf8");
    const match = /^JWT_SECRET="?([^"\n]*)"?/m.exec(envExample);
    assert.ok(match, "JWT_SECRET line not found in .env.example");
    assert.equal(assessJwtSecret(match[1]).ok, false);
  });
});

describe("assertProductionJwtSecret", () => {
  it("does nothing outside production, even for a missing or example secret (dev unchanged)", () => {
    assert.doesNotThrow(() => assertProductionJwtSecret({}));
    assert.doesNotThrow(() => assertProductionJwtSecret({ NODE_ENV: "development", JWT_SECRET: "dev-local-placeholder-change-me" }));
    assert.doesNotThrow(() => assertProductionJwtSecret({ NODE_ENV: "test", JWT_SECRET: "x" }));
  });

  it("throws in production for a missing, short, example or low-variety secret", () => {
    for (const JWT_SECRET of [undefined, "short", "dev-local-placeholder-change-me", "z".repeat(60)]) {
      assert.throws(() => assertProductionJwtSecret({ NODE_ENV: "production", JWT_SECRET }), SecurityConfigError);
    }
  });

  it("passes in production for a strong secret", () => {
    assert.doesNotThrow(() => assertProductionJwtSecret({ NODE_ENV: "production", JWT_SECRET: STRONG }));
  });

  it("never puts the secret in the error message", () => {
    for (const secret of ["dev-local-placeholder-change-me", "short-but-distinctive-Zq9", "z".repeat(60)]) {
      try {
        assertProductionJwtSecret({ NODE_ENV: "production", JWT_SECRET: secret });
        assert.fail("expected a throw");
      } catch (error) {
        assert.ok(error instanceof SecurityConfigError);
        assert.ok(!error.message.includes(secret), "message leaked the secret");
        assert.ok(!error.message.includes(secret.slice(0, 8)), "message leaked part of the secret");
      }
    }
  });
});

describe("assessPlatformApiKey", () => {
  it("accepts a long, varied key, same floor as JWT_SECRET", () => {
    assert.equal(MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH, MIN_PRODUCTION_JWT_SECRET_LENGTH);
    assert.deepEqual(assessPlatformApiKey(STRONG), { ok: true });
  });

  it("rejects an absent or blank key", () => {
    for (const key of [undefined, "", "   "]) {
      assert.deepEqual(assessPlatformApiKey(key), { ok: false, reason: "MISSING" });
    }
  });

  it("rejects short keys", () => {
    assert.deepEqual(assessPlatformApiKey("k9Zq!B7$x1Y2"), { ok: false, reason: "TOO_SHORT" });
    assert.deepEqual(assessPlatformApiKey("x".repeat(MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH - 1)), { ok: false, reason: "TOO_SHORT" });
  });

  it("rejects the exact .env.example placeholder and other known/placeholder values", () => {
    for (const key of [
      "dev-local-placeholder-change-me",
      "DEV-LOCAL-PLACEHOLDER-CHANGE-ME",
      "  change-me  ",
      "changeme",
      "dev-local-placeholder-change-me-but-now-it-is-long-enough-1234567890",
    ]) {
      assert.deepEqual(assessPlatformApiKey(key), { ok: false, reason: "KNOWN_EXAMPLE" }, key);
    }
  });

  it("rejects long but low-variety values", () => {
    assert.deepEqual(assessPlatformApiKey("a".repeat(64)), { ok: false, reason: "LOW_ENTROPY" });
  });

  it("stays in sync with .env.example: the shipped PLATFORM_API_KEY example must be rejected", () => {
    const envExample = readFileSync(join(__dirname, "..", "..", "..", "..", ".env.example"), "utf8");
    const match = /^PLATFORM_API_KEY="?([^"\n]*)"?/m.exec(envExample);
    assert.ok(match, "PLATFORM_API_KEY line not found in .env.example");
    assert.equal(assessPlatformApiKey(match[1]).ok, false);
  });
});

describe("assertProductionPlatformApiKey", () => {
  it("does nothing outside production, even for a missing or example key (dev unchanged)", () => {
    assert.doesNotThrow(() => assertProductionPlatformApiKey({}));
    assert.doesNotThrow(() =>
      assertProductionPlatformApiKey({ NODE_ENV: "development", PLATFORM_API_KEY: "dev-local-placeholder-change-me" }),
    );
    assert.doesNotThrow(() => assertProductionPlatformApiKey({ NODE_ENV: "test", PLATFORM_API_KEY: "x" }));
  });

  it("throws in production for a missing, short, example or low-variety key", () => {
    for (const PLATFORM_API_KEY of [undefined, "short", "dev-local-placeholder-change-me", "z".repeat(60)]) {
      assert.throws(() => assertProductionPlatformApiKey({ NODE_ENV: "production", PLATFORM_API_KEY }), SecurityConfigError);
    }
  });

  it("passes in production for a strong key", () => {
    assert.doesNotThrow(() => assertProductionPlatformApiKey({ NODE_ENV: "production", PLATFORM_API_KEY: STRONG }));
  });

  it("never puts the key in the error message", () => {
    for (const key of ["dev-local-placeholder-change-me", "short-but-distinctive-Zq9", "z".repeat(60)]) {
      try {
        assertProductionPlatformApiKey({ NODE_ENV: "production", PLATFORM_API_KEY: key });
        assert.fail("expected a throw");
      } catch (error) {
        assert.ok(error instanceof SecurityConfigError);
        assert.ok(!error.message.includes(key), "message leaked the key");
        assert.ok(!error.message.includes(key.slice(0, 8)), "message leaked part of the key");
      }
    }
  });
});

describe("BOOKING_LINK_SECRET (Hito 22a)", () => {
  it("falls back to the dev secret outside production when unset or blank", () => {
    assert.equal(resolveBookingLinkSecret({}), DEV_BOOKING_LINK_SECRET);
    assert.equal(resolveBookingLinkSecret({ NODE_ENV: "development", BOOKING_LINK_SECRET: "  " }), DEV_BOOKING_LINK_SECRET);
  });

  it("uses the configured secret when present", () => {
    assert.equal(resolveBookingLinkSecret({ NODE_ENV: "production", BOOKING_LINK_SECRET: STRONG }), STRONG);
  });

  it("refuses to start in production with a missing, short, example or low-variety secret", () => {
    for (const BOOKING_LINK_SECRET of [undefined, "short", "dev-local-placeholder-change-me", "z".repeat(60)]) {
      assert.throws(() => assertProductionBookingLinkSecret({ NODE_ENV: "production", BOOKING_LINK_SECRET }), SecurityConfigError);
      assert.throws(() => resolveBookingLinkSecret({ NODE_ENV: "production", BOOKING_LINK_SECRET }), SecurityConfigError);
    }
  });

  it("never puts the secret in the error message", () => {
    const secret = "short-but-distinctive-Zq9";
    try {
      assertProductionBookingLinkSecret({ NODE_ENV: "production", BOOKING_LINK_SECRET: secret });
      assert.fail("expected a throw");
    } catch (error) {
      assert.ok(error instanceof SecurityConfigError);
      assert.ok(!error.message.includes(secret.slice(0, 8)));
    }
  });
});
