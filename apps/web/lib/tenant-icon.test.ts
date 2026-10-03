import { test } from "node:test";
import assert from "node:assert/strict";
import { tenantIconDataUri, tenantInitial } from "./tenant-icon";

test("tenantInitial takes the first visible character, uppercased", () => {
  assert.equal(tenantInitial("  élite estudio"), "É");
  assert.equal(tenantInitial("   "), "?");
});

test("tenantIconDataUri is an SVG data URI with the brand colour and the escaped initial", () => {
  const uri = tenantIconDataUri("<Acme>", "#123456");
  assert.ok(uri.startsWith("data:image/svg+xml,"));
  const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
  assert.match(svg, /fill="#123456"/);
  assert.match(svg, />&lt;</);
  assert.doesNotMatch(svg, /<Acme/);
});

test("tenantIconDataUri falls back to a neutral square for a malformed colour", () => {
  const svg = decodeURIComponent(tenantIconDataUri("Acme", "not-a-colour").split(",")[1] ?? "");
  assert.match(svg, /fill="#1f2937"/);
});
