import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { clientKeyFromIp } from "../utils/client-key";
import { SlidingWindowLimiter } from "../utils/sliding-window-limiter";

/**
 * Generic per-client (`clientKeyFromIp(req.ip)`) sliding-window limiter for
 * public READ-style routes (Hito 22a: booking link, availability). Same
 * design, key and accepted single-instance limitation as
 * `public-booking-rate-limit.ts`; read that file's doc comment for what
 * `req.ip` means behind the Next rewrite.
 */

export interface RateWindow {
  windowMs: number;
  max: number;
}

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
 * @param windows - Independent windows; any one exhausted answers `429 RATE_LIMITED` with `Retry-After`.
 * @param clock - Time source in ms epoch (default `Date.now`).
 * @returns Express middleware with its own counters; mount first in the chain (no DB access).
 */
export function createIpRateLimit(windows: readonly RateWindow[], clock: () => number = Date.now): RequestHandler {
  const limiter = new SlidingWindowLimiter({ windows: [...windows], maxKeys: MAX_TRACKED_IPS });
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
