import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { SlidingWindowLimiter } from "../utils/sliding-window-limiter";
import type { RateWindow } from "./ip-rate-limit";

/**
 * Per-business limit on image uploads (Hito 25c), keyed by `req.auth.tenantId`: mounted AFTER `authenticate`, so
 * it counts per business and not per IP (behind the Next rewrite every admin would otherwise share one counter).
 * Caps what one session can push into the free storage quota:
 * - Burst: 30 uploads / 10 minutes.
 * - Sustained: 200 uploads / 24 hours.
 */
export const UPLOAD_WINDOWS: readonly RateWindow[] = [
  { windowMs: 10 * 60 * 1000, max: 30 },
  { windowMs: 24 * 60 * 60 * 1000, max: 200 },
];

const RATE_LIMITED_BODY: ApiErrorResponse = {
  success: false,
  error: { code: "RATE_LIMITED", message: "Has subido muchas imágenes seguidas. Inténtalo de nuevo más tarde." },
};

export function createUploadRateLimit(windows: readonly RateWindow[] = UPLOAD_WINDOWS, clock: () => number = Date.now): RequestHandler {
  const limiter = new SlidingWindowLimiter({ windows: [...windows], maxKeys: 10_000 });
  limiter.startSweeper(5 * 60 * 1000, clock);
  return (req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void => {
    const key = req.auth?.tenantId ?? "anonymous";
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

/** The production instance, mounted in `routes/upload.routes.ts`. */
export const uploadRateLimit: RequestHandler = createUploadRateLimit();
