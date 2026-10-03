import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSiteOrigin } from "./site-url";

test("parseSiteOrigin keeps only the origin of an http(s) URL", () => {
  assert.equal(parseSiteOrigin("https://reservas.example.com/"), "https://reservas.example.com");
  assert.equal(parseSiteOrigin(" http://localhost:3000 "), "http://localhost:3000");
  assert.equal(parseSiteOrigin("https://example.com/path?q=1"), "https://example.com");
});

test("parseSiteOrigin rejects missing, malformed and non-web values", () => {
  assert.equal(parseSiteOrigin(undefined), null);
  assert.equal(parseSiteOrigin(""), null);
  assert.equal(parseSiteOrigin("reservas.example.com"), null);
  assert.equal(parseSiteOrigin("javascript:alert(1)"), null);
});
