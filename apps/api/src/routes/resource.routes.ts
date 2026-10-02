import { Router } from "express";
import {
  createResource,
  createTimeOff,
  deleteTimeOff,
  getResourceById,
  listResources,
  listTimeOffs,
  softDeleteResource,
  updateResource,
} from "../controllers/resource.controller";
import { getResourceInsights, getResourceSummaries } from "../controllers/resource-insights.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createResourceSchema, createTimeOffSchema, updateResourceSchema } from "../schemas/resource.schema";

/**
 * `/api/resources` — Resource CRUD (Hito 3), auth/RBAC added in Hito 5 (see
 * root CLAUDE.md section 4 and the Hito 5 task scope's RBAC matrix):
 * `POST`/`PATCH`/`DELETE` require `TENANT_ADMIN`; `GET` (list and by id)
 * accept any authenticated role.
 */
export const resourceRouter = Router();

resourceRouter.post(
  "/api/resources",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(createResourceSchema),
  createResource,
);
resourceRouter.get("/api/resources", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), listResources);

/**
 * Hito 21b (resource sheet): read-only metrics, both roles (same as
 * `GET /api/analytics/finance`). Authenticated, so not a public endpoint
 * (root `CLAUDE.md` §4.4). `/insights` is registered before `/:id` so it is
 * never captured as an id.
 */
resourceRouter.get(
  "/api/resources/insights",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getResourceSummaries,
);
resourceRouter.get(
  "/api/resources/:id/insights",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getResourceInsights,
);
resourceRouter.get(
  "/api/resources/:id",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getResourceById,
);
resourceRouter.patch(
  "/api/resources/:id",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(updateResourceSchema),
  updateResource,
);
resourceRouter.delete("/api/resources/:id", authenticate, authorize("TENANT_ADMIN"), softDeleteResource);

/**
 * Hito 21c: time off of a resource. Authenticated (not public, root
 * `CLAUDE.md` §4.4): both roles read, only `TENANT_ADMIN` writes.
 */
resourceRouter.get(
  "/api/resources/:id/time-off",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  listTimeOffs,
);
resourceRouter.post(
  "/api/resources/:id/time-off",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(createTimeOffSchema),
  createTimeOff,
);
resourceRouter.delete(
  "/api/resources/:id/time-off/:timeOffId",
  authenticate,
  authorize("TENANT_ADMIN"),
  deleteTimeOff,
);
