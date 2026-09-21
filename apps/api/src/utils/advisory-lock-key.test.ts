import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOOKING_RESOURCE_LOCK_NAMESPACE, resourceLockKeys } from "./advisory-lock-key";

const INT32_MIN = -(2 ** 31);
const INT32_MAX = 2 ** 31 - 1;

describe("resourceLockKeys", () => {
  it("is deterministic: the same resource always maps to the same lock", () => {
    const id = "3f9a0f6e-0b6d-4c0a-9d0e-1a2b3c4d5e6f";
    assert.deepEqual(resourceLockKeys(id), resourceLockKeys(id));
  });

  it("gives different resources different keys (for a normal sample of UUIDs)", () => {
    const keys = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      keys.add(resourceLockKeys(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`)[1]);
    }
    // 2000 draws from 2^32: a collision has probability ~0.05%, allow a couple.
    assert.ok(keys.size >= 1998, `expected almost all distinct, got ${keys.size}`);
  });

  it("always yields two values valid as Postgres int4 (what pg_advisory_xact_lock(int, int) needs)", () => {
    for (let i = 0; i < 500; i++) {
      const [namespace, key] = resourceLockKeys(`resource-${i}`);
      for (const value of [namespace, key]) {
        assert.ok(Number.isInteger(value));
        assert.ok(value >= INT32_MIN && value <= INT32_MAX);
      }
    }
  });

  it("uses the fixed namespace as the first key", () => {
    assert.equal(resourceLockKeys("anything")[0], BOOKING_RESOURCE_LOCK_NAMESPACE);
  });
});
