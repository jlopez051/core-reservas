import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, describe, it } from "node:test";
import express from "express";
import { createLoginRateLimit, loginIdentityKey } from "./login-rate-limit";
import { parseTrustProxy, type LoginRateLimitConfig } from "../config/security-config";

const CONFIG: LoginRateLimitConfig = { windowMs: 15 * 60_000, maxPerIdentity: 3, maxPerIp: 6 };
const GOOD_PASSWORD = "correct-horse";

interface LoginBody {
  tenantSlug: string;
  email: string;
  password: string;
}

/** Real Express + real limiter; the stub handler plays the auth controller:
 * 200 for the right password, 401 for a wrong one, 500 for password "boom". */
async function startApp(trustProxyEnv: string | undefined = undefined, clock: () => number = Date.now) {
  const app = express();
  app.set("trust proxy", parseTrustProxy(trustProxyEnv));
  app.use(express.json());
  app.post("/login", createLoginRateLimit(CONFIG, clock), (req, res) => {
    const { password } = req.body as LoginBody;
    if (password === "boom") {
      res.status(500).json({ success: false });
    } else if (password === GOOD_PASSWORD) {
      res.status(200).json({ success: true });
    } else {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Invalid email or password." } });
    }
  });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const login = (body: Partial<LoginBody>, headers: Record<string, string> = {}) =>
    fetch(`http://127.0.0.1:${port}/login`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ tenantSlug: "acme", email: "ana@acme.example", password: "wrong", ...body }),
    });
  return { login, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

describe("loginIdentityKey", () => {
  it("is a fixed-length hash that never contains the address", () => {
    const key = loginIdentityKey("acme", "ana@acme.example");
    assert.match(key, /^[0-9a-f]{64}$/);
    assert.ok(!key.includes("ana"));
    assert.equal(loginIdentityKey("acme", "x".repeat(100_000)).length, 64);
  });

  it("ignores case and surrounding spaces of the email, but not the tenant", () => {
    assert.equal(loginIdentityKey("acme", "Ana@Acme.example "), loginIdentityKey("acme", "ana@acme.example"));
    assert.notEqual(loginIdentityKey("acme", "ana@acme.example"), loginIdentityKey("other", "ana@acme.example"));
  });
});

describe("login rate limit (S-2)", () => {
  const closers: Array<() => Promise<void>> = [];
  after(async () => {
    await Promise.all(closers.map((close) => close()));
  });

  it("blocks an identity after maxPerIdentity failures, even from a different IP, and refuses even the RIGHT password while blocked", async () => {
    const { login, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < CONFIG.maxPerIdentity; i++) {
      assert.equal((await login({}, { "X-Forwarded-For": `198.51.100.${i}` })).status, 401);
    }
    const blocked = await login({ password: GOOD_PASSWORD }, { "X-Forwarded-For": "203.0.113.99" });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
  });

  it("blocks an IP after maxPerIp failures across DIFFERENT identities", async () => {
    const { login, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < CONFIG.maxPerIp; i++) {
      assert.equal((await login({ email: `user${i}@acme.example` }, { "X-Forwarded-For": "198.51.100.50" })).status, 401);
    }
    assert.equal((await login({ email: "fresh@acme.example" }, { "X-Forwarded-For": "198.51.100.50" })).status, 429);
    assert.equal((await login({ email: "fresh@acme.example" }, { "X-Forwarded-For": "198.51.100.51" })).status, 401, "another IP is unaffected");
  });

  it("answers identically whichever counter tripped and whether or not the account exists", async () => {
    const { login, close } = await startApp("1");
    closers.push(close);
    // Trip the IDENTITY counter (existing-looking account, 3 failures).
    for (let i = 0; i < CONFIG.maxPerIdentity; i++) {
      await login({ email: "known@acme.example" }, { "X-Forwarded-For": `198.51.100.${100 + i}` });
    }
    const byIdentity = await login({ email: "known@acme.example" }, { "X-Forwarded-For": "198.51.100.150" });
    // Trip the IP counter (6 failures over rotating, never-existing identities).
    for (let i = 0; i < CONFIG.maxPerIp; i++) {
      await login({ email: `ghost${i}@nowhere.example` }, { "X-Forwarded-For": "198.51.100.200" });
    }
    const byIp = await login({ email: "ghost-x@nowhere.example" }, { "X-Forwarded-For": "198.51.100.200" });
    // A never-registered identity blocked on identity alone.
    for (let i = 0; i < CONFIG.maxPerIdentity; i++) {
      await login({ email: "nobody@nowhere.example" }, { "X-Forwarded-For": `198.51.100.${160 + i}` });
    }
    const ghost = await login({ email: "nobody@nowhere.example" }, { "X-Forwarded-For": "198.51.100.170" });

    for (const response of [byIdentity, byIp, ghost]) {
      assert.equal(response.status, 429);
    }
    const bodies = await Promise.all([byIdentity, byIp, ghost].map((response) => response.text()));
    assert.equal(new Set(bodies).size, 1, "429 body must be byte-identical for every cause");
    assert.deepEqual(JSON.parse(bodies[0]), {
      success: false,
      error: { code: "RATE_LIMITED", message: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo en unos minutos." },
    });
  });

  it("does not spend quota on successful logins, nor on 5xx (only 401s count)", async () => {
    const { login, close } = await startApp("1");
    closers.push(close);
    const headers = { "X-Forwarded-For": "198.51.100.60" };
    for (let i = 0; i < CONFIG.maxPerIdentity * 4; i++) {
      assert.equal((await login({ password: GOOD_PASSWORD }, headers)).status, 200);
      assert.equal((await login({ password: "boom" }, headers)).status, 500);
    }
    // Still has its full quota of failures left.
    for (let i = 0; i < CONFIG.maxPerIdentity; i++) {
      assert.equal((await login({}, headers)).status, 401);
    }
    assert.equal((await login({}, headers)).status, 429);
  });

  it("a legitimate login between someone else's failures is not blocked while the identity has room (bounded DoS)", async () => {
    const { login, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < CONFIG.maxPerIdentity - 1; i++) {
      await login({}, { "X-Forwarded-For": `198.51.100.${70 + i}` }); // attacker, one short of the limit
    }
    assert.equal((await login({ password: GOOD_PASSWORD }, { "X-Forwarded-For": "203.0.113.5" })).status, 200);
  });

  it("the block is a sliding window: it lifts once the failures age out, and denied requests do not extend it", async () => {
    let now = 5_000_000;
    const { login, close } = await startApp("1", () => now);
    closers.push(close);
    const headers = { "X-Forwarded-For": "198.51.100.80" };
    for (let i = 0; i < CONFIG.maxPerIdentity; i++) {
      await login({}, headers);
    }
    assert.equal((await login({}, headers)).status, 429);
    now += CONFIG.windowMs - 60_000;
    assert.equal((await login({}, headers)).status, 429, "still inside the window; this denied call must not extend it");
    now += 61_000;
    assert.equal((await login({ password: GOOD_PASSWORD }, headers)).status, 200);
  });

  it("without TRUST_PROXY every caller shares the socket IP, so a forged X-Forwarded-For cannot dodge the IP counter", async () => {
    const { login, close } = await startApp(undefined);
    closers.push(close);
    for (let i = 0; i < CONFIG.maxPerIp; i++) {
      assert.equal((await login({ email: `u${i}@acme.example` }, { "X-Forwarded-For": `192.0.2.${i}` })).status, 401);
    }
    assert.equal((await login({ email: "new@acme.example" }, { "X-Forwarded-For": "192.0.2.250" })).status, 429);
  });
});
