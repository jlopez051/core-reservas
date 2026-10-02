import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookableHours, resourcesForService } from "./public-resources";

const BUSINESS = { mon: { open: "09:00", close: "20:00" } };

describe("resourcesForService", () => {
  it("keeps resources that offer every service or this one", () => {
    const resources = [
      { id: "a", serviceIds: null },
      { id: "b", serviceIds: ["s1"] },
      { id: "c", serviceIds: ["s2"] },
    ];
    assert.deepEqual(
      resourcesForService(resources, "s1").map((r) => r.id),
      ["a", "b"],
    );
  });
});

describe("bookableHours", () => {
  it("uses the resource hours when it has them", () => {
    const own = { mon: { open: "09:00", close: "14:00" } };
    assert.equal(bookableHours(BUSINESS, { workingHours: own }), own);
  });
  it("falls back to the business hours", () => {
    assert.equal(bookableHours(BUSINESS, { workingHours: null }), BUSINESS);
    assert.equal(bookableHours(BUSINESS, null), BUSINESS);
  });
});
