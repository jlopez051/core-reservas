import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLegalNoticeSections, legalNoticeHref, legalOwnerLines } from "./legal-notice";

const owner = { name: "Acme S.L.", taxId: "B12345678", address: "Calle 1, Madrid", contactEmail: "hola@acme.es" };

test("legalNoticeHref encodes the slug", () => {
  assert.equal(legalNoticeHref("acme"), "/acme/aviso-legal");
  assert.equal(legalNoticeHref("a b"), "/a%20b/aviso-legal");
});

test("legalOwnerLines lists every field the business filled in, in order", () => {
  assert.deepEqual(legalOwnerLines(owner, "+34 600 000 000"), [
    "Titular: Acme S.L.",
    "NIF: B12345678",
    "Domicilio: Calle 1, Madrid",
    "Email: hola@acme.es",
    "Teléfono: +34 600 000 000",
  ]);
});

test("legalOwnerLines never invents a missing tax id, address, email or phone", () => {
  assert.deepEqual(legalOwnerLines({ name: "Acme", taxId: null, address: null, contactEmail: null }, null), ["Titular: Acme"]);
});

test("buildLegalNoticeSections names the business, never the platform", () => {
  const text = buildLegalNoticeSections(owner, "Acme").flatMap((section) => [section.title, ...section.paragraphs]).join(" ");
  assert.match(text, /Acme S\.L\./);
  assert.doesNotMatch(text, /core.?reservas/i);
  assert.doesNotMatch(text, /undefined|null/);
});
