import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { rawImageBody } from "./raw-image-body";
import { createUploadRateLimit } from "./upload-rate-limit";
import { errorHandler } from "./error-handler";

async function withApp(run: (base: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.post(
    "/upload",
    (req, _res, next) => {
      // Stands in for `authenticate`: the limiter keys on the session's tenant.
      req.auth = { operatorId: "o", tenantId: String(req.headers["x-tenant"] ?? "t1"), role: "TENANT_ADMIN" };
      next();
    },
    createUploadRateLimit([{ windowMs: 60_000, max: 2 }]),
    rawImageBody,
    (req, res) => {
      res.json({ isBuffer: Buffer.isBuffer(req.body), length: Buffer.isBuffer(req.body) ? req.body.length : null });
    },
  );
  app.use(errorHandler);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test("rawImageBody reads image bodies only and maps oversize to 413", async () => {
  await withApp(async (base) => {
    const ok = await fetch(`${base}/upload`, { method: "POST", headers: { "content-type": "image/png", "x-tenant": "a" }, body: new Uint8Array([1, 2, 3]) });
    assert.deepEqual(await ok.json(), { isBuffer: true, length: 3 });
    const other = await fetch(`${base}/upload`, { method: "POST", headers: { "content-type": "image/svg+xml", "x-tenant": "b" }, body: "<svg/>" });
    assert.deepEqual(await other.json(), { isBuffer: false, length: null });
    const big = await fetch(`${base}/upload`, { method: "POST", headers: { "content-type": "image/jpeg", "x-tenant": "c" }, body: new Uint8Array(5 * 1024 * 1024 + 1) });
    assert.equal(big.status, 413);
    assert.equal(((await big.json()) as { error: { code: string } }).error.code, "IMAGE_TOO_LARGE");
  });
});

test("the upload limit counts per business", async () => {
  await withApp(async (base) => {
    const send = (tenant: string) => fetch(`${base}/upload`, { method: "POST", headers: { "content-type": "image/png", "x-tenant": tenant }, body: new Uint8Array([1]) });
    assert.equal((await send("x")).status, 200);
    assert.equal((await send("x")).status, 200);
    const limited = await send("x");
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get("retry-after"));
    assert.equal((await send("y")).status, 200);
  });
});
