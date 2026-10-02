import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_TENANT_LEGAL, LEGAL_LIMITS, readLegalInfo, tenantLegalSchema } from "./legal.schema";

const valid = {
  legalName: "Estudio Ejemplo S.L.",
  taxId: "B12345678",
  address: "Calle Mayor 1, Madrid",
  contactEmail: "privacidad@example.com",
};

describe("tenantLegalSchema", () => {
  it("accepts a full valid object", () => {
    assert.deepEqual(tenantLegalSchema.parse(valid), valid);
  });

  it("turns empty strings into null", () => {
    const parsed = tenantLegalSchema.parse({ legalName: "  ", taxId: "", address: "", contactEmail: "" });
    assert.deepEqual(parsed, EMPTY_TENANT_LEGAL);
  });

  it("rejects an invalid email", () => {
    assert.equal(tenantLegalSchema.safeParse({ ...valid, contactEmail: "no-es-un-email" }).success, false);
  });

  it("rejects unknown keys and over-long values", () => {
    assert.equal(tenantLegalSchema.safeParse({ ...valid, extra: "x" }).success, false);
    assert.equal(tenantLegalSchema.safeParse({ ...valid, taxId: "x".repeat(LEGAL_LIMITS.taxId + 1) }).success, false);
  });
});

describe("readLegalInfo", () => {
  it("returns the stored value", () => {
    assert.deepEqual(readLegalInfo({ mood: "editorial", legal: valid }), valid);
  });

  it("falls back to all-null when missing or invalid", () => {
    assert.deepEqual(readLegalInfo(null), EMPTY_TENANT_LEGAL);
    assert.deepEqual(readLegalInfo({}), EMPTY_TENANT_LEGAL);
    assert.deepEqual(readLegalInfo({ legal: { legalName: 3 } }), EMPTY_TENANT_LEGAL);
  });
});
