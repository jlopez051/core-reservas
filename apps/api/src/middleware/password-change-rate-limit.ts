import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { SlidingWindowLimiter } from "../utils/sliding-window-limiter";
import type { RateWindow } from "./ip-rate-limit";

/**
 * Limit on `POST /api/auth/password` (Hito 26a), keyed by `req.auth.operatorId`
 * (mounted AFTER `authenticate`). Bounds guessing of the current password from
 * a stolen session: 5 attempts / 15 minutes per operator. Successful changes
 * give their slot back, so only failures count. Nothing is logged.
 */
export const PASSWORD_CHANGE_WINDOWS: readonly RateWindow[] = [{ windowMs: 15 * 60 * 1000, max: 5 }];

const RATE_LIMITED_BODY: ApiErrorResponse = {
  success: false,
  error: { code: "RATE_LIMITED", message: "Demasiados intentos. Inténtalo de nuevo en unos minutos." },
};

export function createPasswordChangeRateLimit(
  windows: readonly RateWindow[] = PASSWORD_CHANGE_WINDOWS,
  clock: () => number = Date.now,
): RequestHandler {
  const limiter = new SlidingWindowLimiter({ windows: [...windows], maxKeys: 10_000 });
  limiter.startSweeper(5 * 60 * 1000, clock);
  return (req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void => {
    const key = req.auth?.operatorId ?? "anonymous";
    const now = clock();
    const decision = limiter.check(key, now);
    if (!decision.allowed) {
      res.set("Retry-After", String(decision.retryAfterSeconds));
      res.status(429).json(RATE_LIMITED_BODY);
      return;
    }
    limiter.record(key, now);
    res.on("finish", () => {
      if (res.statusCode < 300) {
        limiter.release(key);
      }
    });
    next();
  };
}

/** The production instance, mounted in `routes/auth.routes.ts`. */
export const passwordChangeRateLimit: RequestHandler = createPasswordChangeRateLimit();
