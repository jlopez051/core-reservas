import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createProductSaleSchema, createProductSchema } from "./product.schema";

describe("createProductSchema", () => {
  it("normalises empty optional fields to null", () => {
    const parsed = createProductSchema.parse({ name: " Crema ", price: 12, description: "  ", imageUrl: "" });
    assert.deepEqual(parsed, { name: "Crema", price: 12, description: null, imageUrl: null });
  });

  it("only accepts https image URLs", () => {
    assert.equal(createProductSchema.safeParse({ name: "A", price: 1, imageUrl: "http://x.test/a.jpg" }).success, false);
    assert.equal(createProductSchema.safeParse({ name: "A", price: 1, imageUrl: "javascript:alert(1)" }).success, false);
    assert.equal(createProductSchema.safeParse({ name: "A", price: 1, imageUrl: "https://x.test/a.jpg" }).success, true);
  });

  it("rejects negative prices and blank names", () => {
    assert.equal(createProductSchema.safeParse({ name: "A", price: -1 }).success, false);
    assert.equal(createProductSchema.safeParse({ name: "   ", price: 1 }).success, false);
  });
});

describe("createProductSaleSchema", () => {
  it("never accepts a client unit price", () => {
    assert.equal(createProductSaleSchema.safeParse({ quantity: 1, unitPrice: 0 }).success, false);
  });

  it("parses the date and optional links", () => {
    const parsed = createProductSaleSchema.parse({
      quantity: 2,
      soldAt: "2026-10-03T10:00:00.000Z",
      userId: null,
      bookingId: "1b4e28ba-2fa1-41d2-883f-0016d3cca427",
    });
    assert.ok(parsed.soldAt instanceof Date);
    assert.equal(parsed.userId, null);
  });

  it("rejects fractional quantities", () => {
    assert.equal(createProductSaleSchema.safeParse({ quantity: 1.5 }).success, false);
  });
});
