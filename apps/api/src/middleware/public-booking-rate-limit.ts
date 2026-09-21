import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { clientKeyFromIp } from "../utils/client-key";
import { SlidingWindowLimiter } from "../utils/sliding-window-limiter";

/**
 * In-memory, per-client rate limiter for `POST /api/public/tenants/:slug/bookings`
 * ONLY (Hito 8, Fase 2; key corrected in Hito 12 M2). No external dependency
 * (`express-rate-limit` etc.) is installed — a deliberate choice already
 * approved by the founder (see the CTO memo's "Dependencies" section):
 * installing one would trigger the `package.json` approval gate (root
 * CLAUDE.md §4.2) for no real benefit at this MVP's expected load. The counting
 * itself lives in `utils/sliding-window-limiter.ts` (shared with the login
 * limiter); this file only fixes the two windows, the response and the key.
 *
 * KNOWN, ACCEPTED LIMITATION (documented again here per the CTO memo): a
 * `Map` in the process's own memory does not survive a restart and does
 * not work correctly across multiple `apps/api` instances — each instance
 * would keep its own independent counters. Accepted for this MVP; would
 * need Redis (explicitly excluded for now) to fix properly.
 *
 * TWO independent windows, per client, same error response for both so a
 * caller can never tell which one tripped (CTO memo, "Números exactos"):
 * - Burst: 5 requests / 10 minutes.
 * - Sustained: 20 requests / 24 hours.
 *
 * THE KEY (findings F2 of Hito 8 and S-1 of `11a`, corrected in Hito 12 M2):
 * the counter key is `clientKeyFromIp(req.ip)` (`utils/client-key.ts`: IPv4
 * as is, IPv4-mapped IPv6 collapsed to IPv4, other IPv6 collapsed to its /64).
 * This middleware NEVER reads `X-Forwarded-For` itself: what `req.ip` means is
 * decided in exactly one place, `app.set("trust proxy", parseTrustProxy(
 * process.env.TRUST_PROXY))` in `app.ts`.
 * - `TRUST_PROXY` unset (default, `false`): `req.ip` is the socket address. A
 *   caller cannot choose its key by sending `X-Forwarded-For`. BUT when traffic
 *   arrives through the `apps/web` rewrite, the socket peer is the Next server,
 *   so every portal client shares ONE key (S-1 as found). Measured on Next
 *   16.3.5 (dev and `next start`): the rewrite does NOT add `X-Forwarded-For`
 *   and passes a client-supplied one through unchanged, so the real client IP
 *   is only available if an edge proxy in front of Next sets it.
 * - `TRUST_PROXY=1`: `req.ip` is the RIGHTMOST `X-Forwarded-For` entry (the one
 *   appended by the proxy directly in front of `apps/api`). Correct only when
 *   an edge proxy appends the real client IP, Next forwards the header
 *   untouched, and `apps/api` is NOT reachable except through that chain: a
 *   direct caller could otherwise forge the header and mint a fresh key per
 *   request. See `apps/api/CLAUDE.md` and `docs/hitos/12b_m2_prepilot_hardening.md`.
 *
 * Appsec finding F3 (unbounded memory growth): a rotating-IP attacker could
 * otherwise create unbounded `Map` entries (auto-DoS on `apps/api`'s own
 * process memory). Mitigated inside {@link SlidingWindowLimiter} by a periodic
 * sweep and a hard cap ({@link MAX_TRACKED_IPS}) with LRU eviction.
 */

export const BURST_WINDOW_MS = 10 * 60 * 1000;
export const BURST_LIMIT = 5;

export const SUSTAINED_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SUSTAINED_LIMIT = 20;

const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_TRACKED_IPS = 50_000;

const RATE_LIMITED_BODY: ApiErrorResponse = {
  success: false,
  error: {
    code: "RATE_LIMITED",
    message: "Has realizado demasiadas solicitudes. Inténtalo de nuevo en unos minutos.",
  },
};

/**
 * Builds a public-booking rate-limit middleware with its OWN counters (the
 * production instance is {@link publicBookingRateLimit}; tests build isolated
 * ones with an injected clock).
 *
 * @param clock - Time source in ms epoch (default `Date.now`).
 * @returns Express middleware; mount ONLY on `POST /api/public/tenants/:slug/bookings`,
 *   first in the chain (appsec finding F7: cheapest check first, before any
 *   `resolvePublicTenant` database read).
 */
export function createPublicBookingRateLimit(clock: () => number = Date.now): RequestHandler {
  const limiter = new SlidingWindowLimiter({
    windows: [
      { windowMs: BURST_WINDOW_MS, max: BURST_LIMIT },
      { windowMs: SUSTAINED_WINDOW_MS, max: SUSTAINED_LIMIT },
    ],
    maxKeys: MAX_TRACKED_IPS,
  });
  limiter.startSweeper(SWEEP_INTERVAL_MS, clock);

  return (req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void => {
    const key = clientKeyFromIp(req.ip);
    const now = clock();
    const decision = limiter.check(key, now);
    if (!decision.allowed) {
      res.set("Retry-After", String(decision.retryAfterSeconds));
      res.status(429).json(RATE_LIMITED_BODY);
      return;
    }
    limiter.record(key, now);
    next();
  };
}

/** The production instance, mounted in `routes/public-booking.routes.ts`. */
export const publicBookingRateLimit: RequestHandler = createPublicBookingRateLimit();
