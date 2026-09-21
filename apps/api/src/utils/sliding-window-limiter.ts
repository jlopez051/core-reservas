/**
 * In-memory sliding-window counter shared by the public-booking limiter and the
 * login limiter (Hito 12 M2). Extracted from the Hito 8 limiter WITHOUT new
 * dependencies; behavior of that limiter is preserved (see
 * `middleware/public-booking-rate-limit.ts`).
 *
 * KNOWN, ACCEPTED LIMITATION (same as Hito 8): state lives in this process's
 * memory. It resets on restart and is per-instance, so with several `apps/api`
 * instances the effective limit is `max x instances`. Fixing that needs a shared
 * store (Redis), explicitly out of scope for the pilot.
 *
 * Bounded memory (appsec F3): a periodic sweep drops keys whose whole history
 * left the widest window, and a hard cap evicts the least-recently-used key
 * before inserting a new one when full.
 *
 * The clock is a parameter of every call so the policy is testable without
 * timers.
 */

/** One counting window: at most `max` events per `windowMs`. */
export interface LimitWindow {
  windowMs: number;
  max: number;
}

/** Outcome of {@link SlidingWindowLimiter.check}. */
export type LimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface SlidingWindowLimiterOptions {
  /** One or more windows; ALL must have room for an event to be allowed. */
  windows: readonly LimitWindow[];
  /** Hard cap on tracked keys (LRU eviction beyond it). */
  maxKeys: number;
}

export class SlidingWindowLimiter {
  private readonly windows: readonly LimitWindow[];
  private readonly maxKeys: number;
  private readonly widestWindowMs: number;
  /** Ascending timestamps (ms) per key, pruned to the widest window. `Map`
   * keeps insertion order, which is used as the LRU order. */
  private readonly log = new Map<string, number[]>();

  constructor(options: SlidingWindowLimiterOptions) {
    this.windows = options.windows;
    this.maxKeys = options.maxKeys;
    this.widestWindowMs = Math.max(...options.windows.map((window) => window.windowMs));
  }

  /** Number of tracked keys (for tests and memory-bound assertions). */
  get size(): number {
    return this.log.size;
  }

  /**
   * Whether one more event for `key` fits in every window. Does NOT record
   * anything. When several windows are full, the LONGEST wait is reported.
   */
  check(key: string, now: number): LimitDecision {
    const timestamps = this.prune(this.log.get(key) ?? [], now);
    let retryAfterSeconds = 0;
    for (const window of this.windows) {
      const inWindow = timestamps.filter((timestamp) => timestamp > now - window.windowMs);
      if (inWindow.length >= window.max) {
        const msRemaining = inWindow[inWindow.length - window.max] + window.windowMs - now;
        retryAfterSeconds = Math.max(retryAfterSeconds, Math.max(1, Math.ceil(msRemaining / 1000)));
      }
    }
    return retryAfterSeconds > 0 ? { allowed: false, retryAfterSeconds } : { allowed: true };
  }

  /** Records one event for `key` (LRU-touching it). Call right after a
   * successful {@link check} with no `await` in between, so the pair is atomic. */
  record(key: string, now: number): void {
    const existing = this.log.get(key);
    const pruned = this.prune(existing ?? [], now);
    if (existing !== undefined) {
      this.log.delete(key);
    } else if (this.log.size >= this.maxKeys) {
      const oldestKey = this.log.keys().next().value;
      if (oldestKey !== undefined) {
        this.log.delete(oldestKey);
      }
    }
    this.log.set(key, [...pruned, now]);
  }

  /** Removes the most recent event of `key` (used to give back the slot of an
   * attempt that turned out not to count, e.g. a successful login). */
  release(key: string): void {
    const timestamps = this.log.get(key);
    if (timestamps === undefined) {
      return;
    }
    if (timestamps.length <= 1) {
      this.log.delete(key);
      return;
    }
    this.log.set(key, timestamps.slice(0, -1));
  }

  /** Drops keys whose entire history left the widest window. */
  sweep(now: number): void {
    for (const [key, timestamps] of this.log.entries()) {
      const pruned = this.prune(timestamps, now);
      if (pruned.length === 0) {
        this.log.delete(key);
      } else if (pruned.length !== timestamps.length) {
        this.log.set(key, pruned);
      }
    }
  }

  /** Starts an `unref`'d periodic {@link sweep}; returns a stop function. */
  startSweeper(intervalMs: number, clock: () => number = Date.now): () => void {
    const timer = setInterval(() => this.sweep(clock()), intervalMs);
    timer.unref();
    return () => clearInterval(timer);
  }

  private prune(timestamps: number[], now: number): number[] {
    const cutoff = now - this.widestWindowMs;
    return timestamps.filter((timestamp) => timestamp > cutoff);
  }
}
