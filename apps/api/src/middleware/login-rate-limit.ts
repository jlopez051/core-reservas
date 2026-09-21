import { createHash } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { parseLoginRateLimitConfig, type LoginRateLimitConfig } from "../config/security-config";
import { clientKeyFromIp } from "../utils/client-key";
import { SlidingWindowLimiter } from "../utils/sliding-window-limiter";

/**
 * Login attempt limiter for `POST /api/auth/login` (Hito 12 M2, finding S-2;
 * approved by the founder for this hito — in Hito 5 it was deliberately left
 * out). In-memory like the public-booking limiter (same accepted limitation:
 * per process, lost on restart).
 *
 * TWO counters, both must have room:
 * - per client IP  (`clientKeyFromIp(req.ip)`, meaningful only if `TRUST_PROXY`
 *   is set correctly — see `public-booking-rate-limit.ts`);
 * - per identity   (`sha256(tenantSlug + "\n" + lower-cased email)`), counted
 *   whether or not that identity exists, so the limiter is not an
 *   account-existence oracle. Hashing keeps the key a fixed 64 chars (the body
 *   has no length cap on `email`, so raw keys would let a client burn memory)
 *   and keeps the address itself out of any structure that could be logged.
 *
 * WHAT COUNTS: every attempt takes a slot BEFORE the password is checked
 * (so a burst of parallel guesses cannot all slip through before the first
 * failure is recorded), and the slot is GIVEN BACK when the request ends with
 * anything other than `401` (a successful login, or a 5xx that is not the
 * caller's fault). Only real credential failures stay counted. A successful
 * login does not clear OTHER slots: otherwise an attacker holding one valid
 * account could reset an IP counter by logging into it between guesses.
 *
 * WHEN FULL: `429 RATE_LIMITED` with ONE fixed body and `Retry-After` = the
 * longest wait among the counters that are full — the response never says which
 * counter tripped nor whether the account exists. The check runs before the DB
 * and before bcrypt, so a blocked caller costs almost nothing, and a correct
 * password sent while blocked is NOT evaluated (otherwise the limiter would
 * still answer "is this the right password?").
 *
 * DoS TRADE-OFF (accepted, documented in `docs/hitos/12b_m2_prepilot_hardening.md`):
 * anyone who knows a tenant slug and an operator email can keep that operator
 * out of the panel by sending `maxPerIdentity` failing requests per window
 * (defaults: 8 / 15 min). The lock is a SLIDING window, never permanent, denied
 * requests do not extend it, other identities are unaffected, and the attacker
 * pays for it in requests that the per-IP counter also bounds. Pairing the
 * identity key with the IP would remove that DoS but would let a distributed
 * attacker guess without limit, so it was rejected.
 *
 * No PII/credentials are logged here (nothing is logged at all).
 */

const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_TRACKED_KEYS = 50_000;

/** Fixed 429 body: identical whichever counter tripped. */
const LOGIN_RATE_LIMITED_BODY: ApiErrorResponse = {
  success: false,
  error: {
    code: "RATE_LIMITED",
    message: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo en unos minutos.",
  },
};

/** Identity key for a login body: never the raw email. */
export function loginIdentityKey(tenantSlug: string, email: string): string {
  return createHash("sha256").update(`${tenantSlug}\n${email.trim().toLowerCase()}`).digest("hex");
}

/** Reads `{ tenantSlug, email }` from an already-validated login body. */
function readIdentity(body: unknown): { tenantSlug: string; email: string } | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { tenantSlug, email } = body as Record<string, unknown>;
  return typeof tenantSlug === "string" && typeof email === "string" ? { tenantSlug, email } : null;
}

/**
 * Builds a login-limit middleware with its OWN counters (production instance:
 * {@link loginRateLimit}). Mount AFTER `validateBody(loginSchema)` and BEFORE
 * the controller.
 *
 * @param config - Window and maxima (see {@link LoginRateLimitConfig}).
 * @param clock - Time source in ms epoch (default `Date.now`).
 */
export function createLoginRateLimit(config: LoginRateLimitConfig, clock: () => number = Date.now): RequestHandler {
  const ipLimiter = new SlidingWindowLimiter({
    windows: [{ windowMs: config.windowMs, max: config.maxPerIp }],
    maxKeys: MAX_TRACKED_KEYS,
  });
  const identityLimiter = new SlidingWindowLimiter({
    windows: [{ windowMs: config.windowMs, max: config.maxPerIdentity }],
    maxKeys: MAX_TRACKED_KEYS,
  });
  ipLimiter.startSweeper(SWEEP_INTERVAL_MS, clock);
  identityLimiter.startSweeper(SWEEP_INTERVAL_MS, clock);

  return (req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void => {
    const now = clock();
    const ipKey = clientKeyFromIp(req.ip);
    const identity = readIdentity(req.body);
    const identityKey = identity === null ? null : loginIdentityKey(identity.tenantSlug, identity.email);

    const ipDecision = ipLimiter.check(ipKey, now);
    const identityDecision = identityKey === null ? ({ allowed: true } as const) : identityLimiter.check(identityKey, now);

    if (!ipDecision.allowed || !identityDecision.allowed) {
      const retryAfter = Math.max(
        ipDecision.allowed ? 0 : ipDecision.retryAfterSeconds,
        identityDecision.allowed ? 0 : identityDecision.retryAfterSeconds,
      );
      res.set("Retry-After", String(retryAfter));
      res.status(429).json(LOGIN_RATE_LIMITED_BODY);
      return;
    }

    // Peek + record with no `await` in between: atomic on the event loop.
    ipLimiter.record(ipKey, now);
    if (identityKey !== null) {
      identityLimiter.record(identityKey, now);
    }

    res.on("finish", () => {
      if (res.statusCode !== 401) {
        ipLimiter.release(ipKey);
        if (identityKey !== null) {
          identityLimiter.release(identityKey);
        }
      }
    });

    next();
  };
}

/** The production instance, mounted in `routes/auth.routes.ts`. Reads its
 * policy from the environment once, at import: an unusable value makes the
 * process fail to start (`SecurityConfigError`) instead of running unlimited. */
export const loginRateLimit: RequestHandler = createLoginRateLimit(parseLoginRateLimitConfig(process.env));
