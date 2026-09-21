import { Router } from "express";
import { login, logout, me } from "../controllers/auth.controller";
import { authenticate } from "../middleware/authenticate";
import { loginRateLimit } from "../middleware/login-rate-limit";
import { validateBody } from "../middleware/validate";
import { loginSchema } from "../schemas/auth.schema";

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
 */
export const authRouter = Router();

authRouter.post("/api/auth/login", validateBody(loginSchema), loginRateLimit, login);
authRouter.post("/api/auth/logout", logout);
authRouter.get("/api/auth/me", authenticate, me);
