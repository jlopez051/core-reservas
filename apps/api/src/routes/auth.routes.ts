import { Router } from "express";
import { changePassword, login, logout, me } from "../controllers/auth.controller";
import { authenticate } from "../middleware/authenticate";
import { loginRateLimit } from "../middleware/login-rate-limit";
import { passwordChangeRateLimit } from "../middleware/password-change-rate-limit";
import { validateBody } from "../middleware/validate";
import { changePasswordSchema, loginSchema } from "../schemas/auth.schema";

/**
 * `/api/auth` — Operator session endpoints (Hito 5). `login` is the only
 * entrypoint that does NOT require `authenticate` (it's how a session is
 * obtained in the first place). `logout` also skips `authenticate` — it
 * only clears a cookie, which is safe even without an active session.
 * `me` requires `authenticate`.
 *
 * Hito 12 M2: `login` runs `validateBody` -> `loginRateLimit` -> controller. The limiter
 * needs the parsed `tenantSlug`/`email` (hence after validation) and must run
 * before any DB read or bcrypt comparison (see `middleware/login-rate-limit.ts`).
 *
 * Hito 26a: `password` lets the signed-in operator change their own password
 * (authenticated, not public; gate 4.3 approved 2026-10-04).
 */
export const authRouter = Router();

authRouter.post("/api/auth/login", validateBody(loginSchema), loginRateLimit, login);
authRouter.post("/api/auth/logout", logout);
authRouter.get("/api/auth/me", authenticate, me);
authRouter.post(
  "/api/auth/password",
  authenticate,
  validateBody(changePasswordSchema),
  passwordChangeRateLimit,
  changePassword,
);
