import type { NextFunction, Request, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";

/**
 * In-memory, per-IP rate limiter for `POST /api/public/tenants/:slug/bookings`
 * ONLY (Hito 8, Fase 2). No external dependency (`express-rate-limit` etc.)
 * is installed — a deliberate choice already approved by the founder (see
 * the CTO memo's "Dependencies" section): installing one would trigger the
 * `package.json` approval gate (root CLAUDE.md §4.2) for no real benefit at
 * this MVP's expected load.
 *
 * KNOWN, ACCEPTED LIMITATION (documented again here per the CTO memo): a
 * `Map` in the process's own memory does not survive a restart and does
 * not work correctly across multiple `apps/api` instances — each instance
 * would keep its own independent counters. Accepted for this MVP; would
 * need Redis (explicitly excluded for now) to fix properly.
 *
 * TWO independent windows, per IP, same error response for both so a
 * caller can never tell which one tripped (CTO memo, "Números exactos"):
 * - Burst: 5 requests / 10 minutes.
 * - Sustained: 20 requests / 24 hours.
 *
 * Appsec finding F2 (`trust proxy`): this middleware trusts `req.ip` as
 * computed by Express, which in turn depends ENTIRELY on the
 * `app.set('trust proxy', ...)` value configured in `app.ts`. See that
 * file and `apps/api/CLAUDE.md` for the exact value chosen (`false` — this
 * repo runs `apps/api` directly, with no reverse proxy in front of it in
 * any environment that exists today) and why: without an explicit,
 * correct value here, `X-Forwarded-For` is either ignored uselessly (if a
 * real proxy IS in front, defeating per-IP tracking) or trusted blindly
 * (letting any caller spoof a fresh IP on every request and reset their
 * own counter). This middleware itself never reads `X-Forwarded-For`
 * directly — it only ever reads `req.ip`, so `app.ts`'s `trust proxy`
 * setting is the single source of truth for what "the caller's IP" means.
 *
 * Appsec finding F3 (unbounded memory growth): a rotating-IP attacker
 * could otherwise create unbounded `Map` entries (auto-DoS on `apps/api`'s
 * own process memory). Mitigated by:
 * 1. A periodic sweep (`setInterval`, every {@link SWEEP_INTERVAL_MS)})
 *    that drops any IP whose most recent request already fell out of the
 *    24h (sustained) window — the widest of the two windows, so an entry
 *    surviving the sweep is still relevant to at least one active window.
 * 2. A hard cap ({@link MAX_TRACKED_IPS}) with LRU eviction: the `Map`
 *    preserves insertion order, and every read/write "touches" a key by
 *    re-inserting it at the end, so the least-recently-seen IP is always
 *    the first key — evicted first if the cap is reached, bounding worst
 *    case memory even if the sweep interval hasn't fired yet.
 */

const BURST_WINDOW_MS = 10 * 60 * 1000;
const BURST_LIMIT = 5;

const SUSTAINED_WINDOW_MS = 24 * 60 * 60 * 1000;
const SUSTAINED_LIMIT = 20;

const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_TRACKED_IPS = 50_000;

const RATE_LIMITED_BODY: ApiErrorResponse = {
  success: false,
  error: {
    code: "RATE_LIMITED",
    message: "Has realizado demasiadas solicitudes. Inténtalo de nuevo en unos minutos.",
  },
};

/** Ascending-sorted request timestamps (ms epoch) for one IP, pruned to
 * never hold anything older than {@link SUSTAINED_WINDOW_MS} (the wider of
 * the two windows). */
const requestLog = new Map<string, number[]>();

/** Removes timestamps older than {@link SUSTAINED_WINDOW_MS} from `timestamps`,
 * in place semantics via a new filtered array (arrays here are always
 * small: at most {@link SUSTAINED_LIMIT} entries under normal operation). */
function pruneOld(timestamps: number[], now: number): number[] {
  const cutoff = now - SUSTAINED_WINDOW_MS;
  return timestamps.filter((timestamp) => timestamp > cutoff);
}

/** Seconds (rounded up) until `oldestTimestamp` falls out of a window of
 * `windowMs`, i.e. until the caller regains one unit of quota. Never
 * returns less than 1. */
function retryAfterSeconds(oldestTimestamp: number, windowMs: number, now: number): number {
  const msRemaining = oldestTimestamp + windowMs - now;
  return Math.max(1, Math.ceil(msRemaining / 1000));
}

/** LRU touch: moves `ip` to the end of the `Map`'s iteration order (Map
 * preserves insertion order; re-inserting an existing key updates its
 * position without changing its value here — the caller sets the value
 * right after calling this). */
function touch(ip: string): void {
  const existing = requestLog.get(ip);
  if (existing !== undefined) {
    requestLog.delete(ip);
    requestLog.set(ip, existing);
  }
}

/** Evicts the least-recently-touched IP (the `Map`'s first key) if the
 * hard cap has been reached, BEFORE inserting a new one — bounds worst-case
 * memory even if a rotating-IP attacker outruns the periodic sweep. */
function evictIfAtCapacity(): void {
  if (requestLog.size < MAX_TRACKED_IPS) {
    return;
  }
  const oldestKey = requestLog.keys().next().value;
  if (oldestKey !== undefined) {
    requestLog.delete(oldestKey);
  }
}

/**
 * Periodic sweep (finding F3): drops any tracked IP whose entire history
 * has aged out of the 24h sustained window. Runs independently of request
 * traffic so memory is reclaimed even during a lull. `unref()`'d so this
 * timer never keeps the Node process alive on its own (matches the
 * lightweight, dependency-free style of the rest of this middleware).
 */
const sweepTimer = setInterval(() => {
  const now = Date.now();
  for (const [ip, timestamps] of requestLog.entries()) {
    const pruned = pruneOld(timestamps, now);
    if (pruned.length === 0) {
      requestLog.delete(ip);
    } else if (pruned.length !== timestamps.length) {
      requestLog.set(ip, pruned);
    }
  }
}, SWEEP_INTERVAL_MS);
sweepTimer.unref();

/**
 * Express middleware — mount ONLY on
 * `POST /api/public/tenants/:slug/bookings`, first in the chain (appsec
 * finding F7: cheapest check first, before any `resolvePublicTenant`
 * database read).
 */
export function publicBookingRateLimit(req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void {
  const ip = req.ip ?? "unknown";
  const now = Date.now();

  const existing = requestLog.get(ip) ?? [];
  const pruned = pruneOld(existing, now);

  const burstCutoff = now - BURST_WINDOW_MS;
  const burstTimestamps = pruned.filter((timestamp) => timestamp > burstCutoff);

  if (burstTimestamps.length >= BURST_LIMIT) {
    const retrySeconds = retryAfterSeconds(burstTimestamps[0], BURST_WINDOW_MS, now);
    res.set("Retry-After", String(retrySeconds));
    res.status(429).json(RATE_LIMITED_BODY);
    return;
  }

  if (pruned.length >= SUSTAINED_LIMIT) {
    const retrySeconds = retryAfterSeconds(pruned[0], SUSTAINED_WINDOW_MS, now);
    res.set("Retry-After", String(retrySeconds));
    res.status(429).json(RATE_LIMITED_BODY);
    return;
  }

  if (!requestLog.has(ip)) {
    evictIfAtCapacity();
  }
  touch(ip);
  requestLog.set(ip, [...pruned, now]);

  next();
}
