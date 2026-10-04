import type { Request, Response } from "express";
import type { ApiSuccessResponse, AuthenticatedOperator } from "@core-reservas/types";
import { authService } from "../services/auth.service";
import type { ChangePasswordInput, LoginInput } from "../schemas/auth.schema";
import { clearSessionCookie, setSessionCookie } from "../utils/cookies";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/auth/*` (Hito 5). Delegates all business logic to
 * `auth.service.ts`. Never logs or echoes back a password, password hash,
 * or the raw JWT string (root CLAUDE.md section 4) — the JWT only ever
 * travels inside the `httpOnly` session cookie, never in a JSON body.
 */

/** POST /api/auth/login — sets the `httpOnly` session cookie on success. */
export async function login(req: Request, res: Response<ApiSuccessResponse<AuthenticatedOperator>>): Promise<void> {
  const input = req.body as LoginInput;
  const { token, auth } = await authService.login(input);
  setSessionCookie(res, token);
  res.status(200).json({ success: true, data: auth });
}

/** POST /api/auth/logout — clears the session cookie. Safe to call even
 * without an active session (idempotent). */
export function logout(_req: Request, res: Response<ApiSuccessResponse<null>>): void {
  clearSessionCookie(res);
  res.status(200).json({ success: true, data: null });
}

/** GET /api/auth/me — requires `authenticate`. Returns exactly
 * `{ operatorId, tenantId, role }`, sourced from the verified JWT payload,
 * never the database row (so it can never accidentally include
 * `passwordHash`). */
export function me(req: Request, res: Response<ApiSuccessResponse<AuthenticatedOperator>>): void {
  const auth = getAuth(req);
  res.status(200).json({ success: true, data: auth });
}

/** POST /api/auth/password — requires `authenticate`. Changes the operator's
 * own password, closes their other sessions and re-issues this session's
 * cookie (Hito 26a). Passwords are never echoed or logged. */
export async function changePassword(
  req: Request,
  res: Response<ApiSuccessResponse<AuthenticatedOperator>>,
): Promise<void> {
  const input = req.body as ChangePasswordInput;
  const { token, auth } = await authService.changePassword(getAuth(req), input);
  setSessionCookie(res, token);
  res.status(200).json({ success: true, data: auth });
}
