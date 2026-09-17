import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../errors/domain-error";

/**
 * Express middleware guarding platform-level `Tenant` management endpoints
 * (`POST/PATCH/DELETE /api/tenants`, and the global `GET /api/tenants`
 * listing — see `routes/tenant.routes.ts`). This is intentionally NOT part
 * of the Operator/JWT auth system: managing tenants is a platform-operator
 * concern (Core Reservas' own staff), not a `Tenant`-scoped `Operator`
 * role, per the founder's explicit design decision (root CLAUDE.md
 * section 4 / Hito 5 task scope).
 *
 * Compares the `X-Platform-Key` request header against
 * `process.env.PLATFORM_API_KEY`. Missing header, missing env var, or a
 * mismatch all map to `401 UnauthorizedError` — deliberately not `403`,
 * since there is no prior "authenticated but insufficient role" state
 * here, only "presented a valid platform key or didn't".
 *
 * Never logs the header value or the configured key (root CLAUDE.md
 * section 4).
 */
export function platformAuth(req: Request, _res: Response, next: NextFunction): void {
  const expectedKey = process.env.PLATFORM_API_KEY;
  const providedKey = req.headers["x-platform-key"];

  if (!expectedKey || expectedKey.length === 0) {
    next(new UnauthorizedError("Platform authentication is not configured."));
    return;
  }

  if (typeof providedKey !== "string" || providedKey.length === 0 || providedKey !== expectedKey) {
    next(new UnauthorizedError("Invalid or missing platform API key."));
    return;
  }

  next();
}
