import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { imageUploadService } from "./image-upload.service";
import { ImageTooLargeError, InvalidImageError, StorageUnavailableError, UploadsNotConfiguredError } from "../errors/domain-error";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

interface Received {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingMessage["headers"];
  body: Buffer;
}

/** A stand-in for the Supabase Storage REST API on a random local port. */
async function withStorage(status: number, run: (url: string, received: Received[]) => Promise<void>) {
  const received: Received[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      received.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(status, { "content-type": "application/json" }).end("{}");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`, received);
  } finally {
    server.close();
  }
}

test("uploadImage stores the bytes under the tenant's folder with the detected type", async () => {
  await withStorage(200, async (url, received) => {
    const config = { url, serviceRoleKey: "key", bucket: "landing" };
    const result = await imageUploadService.uploadImage("tenant-1", PNG, config);
    assert.match(result.url, new RegExp(`^${url}/storage/v1/object/public/landing/tenant-1/[0-9a-f-]{36}\\.png$`));
    assert.equal(received.length, 1);
    assert.equal(received[0].method, "POST");
    assert.match(received[0].url ?? "", /^\/storage\/v1\/object\/landing\/tenant-1\/[0-9a-f-]{36}\.png$/);
    assert.equal(received[0].headers["content-type"], "image/png");
    assert.equal(received[0].headers["x-upsert"], "false");
    assert.equal(received[0].headers.authorization, "Bearer key");
    assert.deepEqual(received[0].body, PNG);
  });
});

test("uploadImage rejects before calling storage", async () => {
  await withStorage(200, async (url, received) => {
    const config = { url, serviceRoleKey: "key", bucket: "landing" };
    await assert.rejects(imageUploadService.uploadImage("t", Buffer.from("<svg></svg>"), config), InvalidImageError);
    await assert.rejects(imageUploadService.uploadImage("t", {}, config), InvalidImageError);
    await assert.rejects(imageUploadService.uploadImage("t", Buffer.alloc(0), config), InvalidImageError);
    await assert.rejects(imageUploadService.uploadImage("t", Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), config), ImageTooLargeError);
    assert.equal(received.length, 0);
  });
  await assert.rejects(imageUploadService.uploadImage("t", PNG, null), UploadsNotConfiguredError);
});

test("uploadImage maps a storage failure to 502", async () => {
  await withStorage(400, async (url) => {
    await assert.rejects(imageUploadService.uploadImage("t", PNG, { url, serviceRoleKey: "key", bucket: "landing" }), StorageUnavailableError);
  });
});
