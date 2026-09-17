import { Router } from "express";
import {
  createResource,
  getResourceById,
  listResources,
  softDeleteResource,
  updateResource,
} from "../controllers/resource.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createResourceSchema, updateResourceSchema } from "../schemas/resource.schema";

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
