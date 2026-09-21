import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, describe, it } from "node:test";
import express from "express";
import { BURST_LIMIT, BURST_WINDOW_MS, createPublicBookingRateLimit } from "./public-booking-rate-limit";
import { parseTrustProxy } from "../config/security-config";

/** Real Express app (real `req.ip` computation) with the real limiter and a
 * stub handler standing in for the rest of the chain. */
async function startApp(trustProxyEnv: string | undefined, clock: () => number = Date.now) {
  const app = express();
  app.set("trust proxy", parseTrustProxy(trustProxyEnv));
  app.post("/bookings", createPublicBookingRateLimit(clock), (_req, res) => {
    res.status(201).json({ ok: true });
  });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const post = (headers: Record<string, string> = {}) =>
    fetch(`http://127.0.0.1:${port}/bookings`, { method: "POST", headers });
  return { post, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

describe("public booking rate limit key (S-1), real Express req.ip", () => {
  const closers: Array<() => Promise<void>> = [];
  after(async () => {
    await Promise.all(closers.map((close) => close()));
  });

  it("TRUST_PROXY unset (default false): every caller shares the socket-IP bucket; a forged X-Forwarded-For does NOT buy a fresh quota", async () => {
    const { post, close } = await startApp(undefined);
    closers.push(close);
    for (let i = 0; i < BURST_LIMIT; i++) {
      assert.equal((await post({ "X-Forwarded-For": `198.51.100.${i}` })).status, 201, `request ${i + 1}`);
    }
    // 6th request with yet another forged address: still blocked, same body.
    const blocked = await post({ "X-Forwarded-For": "203.0.113.200" });
    assert.equal(blocked.status, 429);
    assert.equal(((await blocked.json()) as { error: { code: string } }).error.code, "RATE_LIMITED");
    assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
  });

  it("TRUST_PROXY=1: two real clients (distinct X-Forwarded-For from the edge proxy) get independent quotas", async () => {
    const { post, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < BURST_LIMIT; i++) {
      assert.equal((await post({ "X-Forwarded-For": "198.51.100.10" })).status, 201);
    }
    assert.equal((await post({ "X-Forwarded-For": "198.51.100.10" })).status, 429, "client A exhausted");
    assert.equal((await post({ "X-Forwarded-For": "198.51.100.11" })).status, 201, "client B unaffected");
  });

  it("TRUST_PROXY=1 uses the RIGHTMOST entry: prepending a fake IP to the edge-appended one does not evade the limit", async () => {
    const { post, close } = await startApp("1");
    closers.push(close);
    // The edge proxy appends the real client IP (198.51.100.20) at the right;
    // the attacker controls only what comes before it.
    for (let i = 0; i < BURST_LIMIT; i++) {
      assert.equal((await post({ "X-Forwarded-For": `10.9.9.${i}, 198.51.100.20` })).status, 201);
    }
    assert.equal((await post({ "X-Forwarded-For": "10.1.2.3, 198.51.100.20" })).status, 429);
  });

  it("TRUST_PROXY=1 WITHOUT the header falls back to the socket address (an honest direct call is not unkeyed)", async () => {
    const { post, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < BURST_LIMIT; i++) {
      assert.equal((await post()).status, 201);
    }
    assert.equal((await post()).status, 429);
  });

  it("documents the residual risk: with TRUST_PROXY=1 a caller that can reach the API DIRECTLY can rotate X-Forwarded-For freely", async () => {
    const { post, close } = await startApp("1");
    closers.push(close);
    for (let i = 0; i < BURST_LIMIT + 5; i++) {
      assert.equal((await post({ "X-Forwarded-For": `192.0.2.${i}` })).status, 201, "fresh key each time");
    }
  });

  it("uses the injected clock: the burst window slides", async () => {
    let now = 1_000_000;
    const { post, close } = await startApp(undefined, () => now);
    closers.push(close);
    for (let i = 0; i < BURST_LIMIT; i++) {
      await post();
    }
    assert.equal((await post()).status, 429);
    now += BURST_WINDOW_MS + 1;
    assert.equal((await post()).status, 201);
  });
});
