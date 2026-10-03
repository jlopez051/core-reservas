import { test } from "node:test";
import assert from "node:assert/strict";
import { buildImageObjectKey, detectImageType, isAllowedImageType } from "./image-upload.rules";

const bytes = (...values: number[]) => Uint8Array.from(values);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

test("detectImageType reads the magic number", () => {
  assert.equal(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0x00)), "image/jpeg");
  assert.equal(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00)), "image/png");
  assert.equal(detectImageType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8 "))), "image/webp");
});

test("detectImageType rejects everything else, including disguised files", () => {
  assert.equal(detectImageType(bytes()), null);
  assert.equal(detectImageType(bytes(0xff, 0xd8, 0xff)), null); // signature only, no data
  assert.equal(detectImageType(bytes(...ascii("<svg xmlns='http://www.w3.org/2000/svg'>"))), null);
  assert.equal(detectImageType(bytes(...ascii("GIF89a"), 0, 0)), null);
  assert.equal(detectImageType(bytes(...ascii("%PDF-1.7"))), null);
  assert.equal(detectImageType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE"), 0)), null);
  assert.equal(detectImageType(bytes(...ascii("<html><script>"))), null);
});

test("isAllowedImageType is a closed list", () => {
  assert.equal(isAllowedImageType("image/png"), true);
  assert.equal(isAllowedImageType("image/svg+xml"), false);
  assert.equal(isAllowedImageType("image/gif"), false);
});

test("buildImageObjectKey puts the file in the tenant's folder under a random name", () => {
  assert.equal(buildImageObjectKey("t-1", "image/jpeg", "abc"), "t-1/abc.jpg");
  assert.equal(buildImageObjectKey("t-1", "image/webp", "abc"), "t-1/abc.webp");
});
