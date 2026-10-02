import { Router } from "express";
import {
  createOperator,
  getOperatorActivity,
  getOperatorById,
  listOperators,
  updateOperator,
} from "../controllers/operator.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createOperatorSchema, updateOperatorSchema } from "../schemas/operator.schema";

/**
 * `/api/operators` — Operator CRUD (Hito 5). Every route requires
 * `authenticate` (valid Operator session) AND `authorize('TENANT_ADMIN')`
 * (only a `TENANT_ADMIN` can manage operators in their own tenant) — see
 * root CLAUDE.md section 4 and the Hito 5 task scope's RBAC matrix.
 *
 * No `DELETE /api/operators/:id` — same "no DELETE" criterion the founder
 * applied to `User` in Hito 4.
 */
export const operatorRouter = Router();

operatorRouter.post(
  "/api/operators",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(createOperatorSchema),
  createOperator,
);
operatorRouter.get("/api/operators", authenticate, authorize("TENANT_ADMIN"), listOperators);
operatorRouter.get("/api/operators/:id/activity", authenticate, authorize("TENANT_ADMIN"), getOperatorActivity);
operatorRouter.get("/api/operators/:id", authenticate, authorize("TENANT_ADMIN"), getOperatorById);
operatorRouter.patch(
  "/api/operators/:id",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(updateOperatorSchema),
  updateOperator,
);
