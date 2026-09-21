import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SlidingWindowLimiter } from "./sliding-window-limiter";

const MIN = 60_000;

function consume(limiter: SlidingWindowLimiter, key: string, now: number) {
  const decision = limiter.check(key, now);
  if (decision.allowed) {
    limiter.record(key, now);
  }
  return decision;
}

describe("SlidingWindowLimiter", () => {
  it("allows up to max events per window, then blocks with a Retry-After", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: 10 * MIN, max: 3 }], maxKeys: 100 });
    assert.equal(consume(limiter, "k", 0).allowed, true);
    assert.equal(consume(limiter, "k", 1_000).allowed, true);
    assert.equal(consume(limiter, "k", 2_000).allowed, true);
    const blocked = consume(limiter, "k", 3_000);
    assert.equal(blocked.allowed, false);
    // Oldest event (t=0) leaves the window at t=10min: 597 s from t=3s.
    assert.equal(blocked.allowed === false && blocked.retryAfterSeconds, 597);
  });

  it("keeps keys independent", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: MIN, max: 1 }], maxKeys: 100 });
    assert.equal(consume(limiter, "a", 0).allowed, true);
    assert.equal(consume(limiter, "b", 0).allowed, true);
    assert.equal(consume(limiter, "a", 1).allowed, false);
  });

  it("recovers once the oldest event leaves the window (sliding, not fixed)", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: 10 * MIN, max: 2 }], maxKeys: 100 });
    consume(limiter, "k", 0);
    consume(limiter, "k", 5 * MIN);
    assert.equal(consume(limiter, "k", 9 * MIN).allowed, false);
    assert.equal(consume(limiter, "k", 10 * MIN + 1).allowed, true);
  });

  it("applies every window and reports the longest wait when several are full", () => {
    const limiter = new SlidingWindowLimiter({
      windows: [
        { windowMs: 10 * MIN, max: 2 },
        { windowMs: 60 * MIN, max: 3 },
      ],
      maxKeys: 100,
    });
    consume(limiter, "k", 0);
    consume(limiter, "k", 1 * MIN);
    consume(limiter, "k", 11 * MIN); // burst window has room again, hourly has 3/3
    const both = limiter.check("k", 11 * MIN + 1);
    assert.equal(both.allowed, false);
    // Hourly window frees at t=60min (event at t=0): about 49 min from 11min.
    assert.equal(both.allowed === false && both.retryAfterSeconds, Math.ceil((60 * MIN - (11 * MIN + 1)) / 1000));
  });

  it("check() alone never consumes", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: MIN, max: 1 }], maxKeys: 100 });
    for (let i = 0; i < 5; i++) {
      assert.equal(limiter.check("k", 0).allowed, true);
    }
    assert.equal(limiter.size, 0);
  });

  it("release() gives back the most recent slot", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: MIN, max: 1 }], maxKeys: 100 });
    consume(limiter, "k", 0);
    assert.equal(limiter.check("k", 1).allowed, false);
    limiter.release("k");
    assert.equal(limiter.check("k", 2).allowed, true);
    assert.equal(limiter.size, 0);
    limiter.release("never-seen"); // no-op, must not throw
  });

  it("sweep() drops keys whose whole history aged out of the widest window", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: MIN, max: 5 }], maxKeys: 100 });
    consume(limiter, "old", 0);
    consume(limiter, "fresh", 90_000);
    limiter.sweep(100_000);
    assert.equal(limiter.size, 1);
    assert.equal(limiter.check("fresh", 100_000).allowed, true);
  });

  it("bounds memory: at the cap the least-recently-used key is evicted", () => {
    const limiter = new SlidingWindowLimiter({ windows: [{ windowMs: 10 * MIN, max: 1 }], maxKeys: 3 });
    consume(limiter, "a", 1);
    consume(limiter, "b", 2);
    consume(limiter, "c", 3);
    consume(limiter, "d", 4); // evicts "a"
    assert.equal(limiter.size, 3);
    assert.equal(limiter.check("a", 5).allowed, true, "evicted key starts fresh");
    assert.equal(limiter.check("d", 5).allowed, false, "newest key is still tracked");
  });
});
