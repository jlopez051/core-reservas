import { Router } from "express";
import { createUser, getUserById, listUsers, updateUser } from "../controllers/user.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createUserSchema, updateUserSchema } from "../schemas/user.schema";

/**
 * `/api/users` — User CRUD (Hito 4), auth/RBAC added in Hito 5 (see root
 * CLAUDE.md section 4 and the Hito 5 task scope's RBAC matrix): every verb
 * accepts any authenticated role (`TENANT_ADMIN` or `TENANT_STAFF`) — no
 * per-verb role restriction for this entity, unlike `Resource`/`Service`.
 *
 * No `DELETE /api/users/:id` — founder decision for this hito.
 */
export const userRouter = Router();

userRouter.post(
  "/api/users",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  validateBody(createUserSchema),
  createUser,
);
userRouter.get("/api/users", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), listUsers);
userRouter.get("/api/users/:id", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), getUserById);
userRouter.patch(
  "/api/users/:id",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  validateBody(updateUserSchema),
  updateUser,
);
