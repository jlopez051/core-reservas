import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, describe, it } from "node:test";
import express from "express";
import { createPublicBookingLinkRateLimit, LINK_BURST_LIMIT, LINK_BURST_WINDOW_MS } from "./public-booking-link-rate-limit";

describe("public booking link rate limit (Hito 22a)", () => {
  let server: Server | undefined;
  after(async () => {
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  });

  it("allows the burst, answers 429 RATE_LIMITED after it and recovers when the window passes", async () => {
    let now = 1_000_000;
    const app = express();
    app.get("/link", createPublicBookingLinkRateLimit(() => now), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address() as AddressInfo;
    const get = () => fetch(`http://127.0.0.1:${port}/link`);

    for (let i = 0; i < LINK_BURST_LIMIT; i++) {
      assert.equal((await get()).status, 200, `request ${i + 1}`);
    }
    const blocked = await get();
    assert.equal(blocked.status, 429);
    assert.equal(((await blocked.json()) as { error: { code: string } }).error.code, "RATE_LIMITED");

    now += LINK_BURST_WINDOW_MS + 1;
    assert.equal((await get()).status, 200);
  });
});
