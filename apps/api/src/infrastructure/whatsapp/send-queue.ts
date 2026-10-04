/**
 * Outgoing WhatsApp queue (WhatsApp fase 1, PR 2; root CLAUDE.md section 3, anti-ban). In-process, one lane per
 * sending number (`phoneNumberId`):
 *
 * - messages of a lane go out one at a time, never in parallel;
 * - between two messages of a lane there is a random pause of `minDelayMs..maxDelayMs` (no machine-like bursts);
 * - a lane never sends more than `maxPerMinute` messages in any 60 s window;
 * - a lane holds at most `maxPending` waiting messages; beyond that `enqueue` answers `QUEUE_FULL` at once and the
 *   caller keeps the email as the only channel.
 *
 * State lives in memory: a restart drops the waiting messages (their emails were already sent). Two API processes
 * would each apply the limits on their own; acceptable while there is one process (same as the rate limiters).
 * Clock, sleep and randomness are injectable for the tests.
 */

export interface SendQueueOptions {
  minDelayMs: number;
  maxDelayMs: number;
  maxPerMinute: number;
  maxPending: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export const QUEUE_FULL = "QUEUE_FULL" as const;

const WINDOW_MS = 60_000;

interface Lane {
  tail: Promise<void>;
  pending: number;
  lastSentAt: number | null;
  sentAt: number[];
}

export class SendQueue {
  private readonly lanes = new Map<string, Lane>();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;

  constructor(private readonly options: SendQueueOptions) {
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms).unref()));
    this.random = options.random ?? Math.random;
  }

  /**
   * Runs `task` in `laneKey`'s turn, after the pause and within the per-minute limit.
   *
   * @returns the task's result, or {@link QUEUE_FULL} when the lane already holds `maxPending` messages. A task that
   *   throws rejects this promise but never blocks the lane.
   */
  enqueue<T>(laneKey: string, task: () => Promise<T>): Promise<T | typeof QUEUE_FULL> {
    const lane = this.lane(laneKey);
    if (lane.pending >= this.options.maxPending) {
      return Promise.resolve(QUEUE_FULL);
    }
    lane.pending += 1;

    const run = lane.tail.then(async () => {
      await this.waitForTurn(lane);
      try {
        return await task();
      } finally {
        const sentAt = this.now();
        lane.lastSentAt = sentAt;
        lane.sentAt.push(sentAt);
        lane.pending -= 1;
      }
    });
    lane.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Messages waiting or being sent in a lane (for tests and logs). */
  pendingCount(laneKey: string): number {
    return this.lanes.get(laneKey)?.pending ?? 0;
  }

  private lane(key: string): Lane {
    let lane = this.lanes.get(key);
    if (!lane) {
      lane = { tail: Promise.resolve(), pending: 0, lastSentAt: null, sentAt: [] };
      this.lanes.set(key, lane);
    }
    return lane;
  }

  private async waitForTurn(lane: Lane): Promise<void> {
    if (lane.lastSentAt !== null) {
      const { minDelayMs, maxDelayMs } = this.options;
      const pause = minDelayMs + Math.floor(this.random() * (maxDelayMs - minDelayMs + 1));
      const wait = lane.lastSentAt + pause - this.now();
      if (wait > 0) {
        await this.sleep(wait);
      }
    }
    for (;;) {
      const windowStart = this.now() - WINDOW_MS;
      while (lane.sentAt.length > 0 && (lane.sentAt[0] ?? 0) <= windowStart) {
        lane.sentAt.shift();
      }
      if (lane.sentAt.length < this.options.maxPerMinute) {
        return;
      }
      await this.sleep((lane.sentAt[0] ?? 0) + WINDOW_MS - this.now() + 1);
    }
  }
}
