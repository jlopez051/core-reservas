import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QUEUE_FULL, SendQueue } from "./send-queue";

/** Fake clock: `sleep` advances time instantly and records each wait. */
function fakeClock() {
  let time = 1_000_000;
  const sleeps: number[] = [];
  return {
    now: () => time,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      time += ms;
    },
    advance: (ms: number) => {
      time += ms;
    },
    sleeps,
  };
}

describe("SendQueue", () => {
  it("sends one at a time per lane, in order, with a pause between messages", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 1000, maxDelayMs: 3000, maxPerMinute: 100, maxPending: 10, ...clock, random: () => 0.5 });
    const order: string[] = [];
    let running = 0;
    const task = (label: string) => async () => {
      running += 1;
      assert.equal(running, 1, "never two sends in parallel in one lane");
      order.push(`${label}@${clock.now()}`);
      running -= 1;
      return label;
    };
    const results = await Promise.all([queue.enqueue("n1", task("a")), queue.enqueue("n1", task("b")), queue.enqueue("n1", task("c"))]);
    assert.deepEqual(results, ["a", "b", "c"]);
    assert.deepEqual(order, ["a@1000000", "b@1002000", "c@1004000"]);
  });

  it("keeps the pause within the configured range", async () => {
    for (const [random, expected] of [
      [0, 1000],
      [0.9999, 3000],
    ] as const) {
      const clock = fakeClock();
      const queue = new SendQueue({ minDelayMs: 1000, maxDelayMs: 3000, maxPerMinute: 100, maxPending: 10, ...clock, random: () => random });
      await queue.enqueue("n1", async () => "first");
      await queue.enqueue("n1", async () => "second");
      assert.deepEqual(clock.sleeps, [expected]);
    }
  });

  it("does not pause when enough time already passed", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 1000, maxDelayMs: 1000, maxPerMinute: 100, maxPending: 10, ...clock });
    await queue.enqueue("n1", async () => 1);
    clock.advance(5000);
    await queue.enqueue("n1", async () => 2);
    assert.deepEqual(clock.sleeps, []);
  });

  it("never exceeds the per-minute limit", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 0, maxDelayMs: 0, maxPerMinute: 3, maxPending: 10, ...clock });
    const times: number[] = [];
    await Promise.all(Array.from({ length: 7 }, () => queue.enqueue("n1", async () => times.push(clock.now()))));
    for (let i = 0; i < times.length; i += 1) {
      const inWindow = times.filter((t) => t > (times[i] ?? 0) - 60_000 && t <= (times[i] ?? 0));
      assert.ok(inWindow.length <= 3, `at most 3 sends in the minute ending at send ${i}`);
    }
    assert.equal(times.length, 7);
  });

  it("lanes are independent", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 2000, maxDelayMs: 2000, maxPerMinute: 100, maxPending: 10, ...clock });
    await queue.enqueue("n1", async () => 1);
    await queue.enqueue("n2", async () => 2);
    assert.deepEqual(clock.sleeps, [], "the first message of another number does not wait");
  });

  it("answers QUEUE_FULL beyond maxPending and frees the slots afterwards", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 0, maxDelayMs: 0, maxPerMinute: 100, maxPending: 2, ...clock });
    const first = queue.enqueue("n1", async () => "a");
    const second = queue.enqueue("n1", async () => "b");
    assert.equal(await queue.enqueue("n1", async () => "c"), QUEUE_FULL);
    assert.deepEqual(await Promise.all([first, second]), ["a", "b"]);
    assert.equal(queue.pendingCount("n1"), 0);
    assert.equal(await queue.enqueue("n1", async () => "d"), "d");
  });

  it("a failing task rejects its own promise without blocking the lane", async () => {
    const clock = fakeClock();
    const queue = new SendQueue({ minDelayMs: 0, maxDelayMs: 0, maxPerMinute: 100, maxPending: 5, ...clock });
    const failing = queue.enqueue("n1", async () => {
      throw new Error("boom");
    });
    const next = queue.enqueue("n1", async () => "ok");
    await assert.rejects(failing, /boom/);
    assert.equal(await next, "ok");
  });
});
