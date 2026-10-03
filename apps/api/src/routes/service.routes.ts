import { Router } from "express";
import {
  createService,
  getServiceById,
  getServiceInsights,
  listServices,
  softDeleteService,
  updateService,
} from "../controllers/service.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createServiceSchema, updateServiceSchema } from "../schemas/service.schema";

/**
 * `/api/services` — Service CRUD (Hito 3), auth/RBAC added in Hito 5 (see
 * root CLAUDE.md section 4 and the Hito 5 task scope's RBAC matrix):
 * `POST`/`PATCH`/`DELETE` require `TENANT_ADMIN`; `GET` (list and by id)
 * accept any authenticated role.
 */
export const serviceRouter = Router();

serviceRouter.post(
  "/api/services",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(createServiceSchema),
  createService,
);
serviceRouter.get("/api/services", authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF"), listServices);
/**
 * Hito 23a (service sheet): read-only metrics, both roles. Authenticated, so
 * not a public endpoint (root `CLAUDE.md` §4.4).
 */
serviceRouter.get(
  "/api/services/:id/insights",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getServiceInsights,
);
serviceRouter.get(
  "/api/services/:id",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getServiceById,
);
serviceRouter.patch(
  "/api/services/:id",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(updateServiceSchema),
  updateService,
);
serviceRouter.delete("/api/services/:id", authenticate, authorize("TENANT_ADMIN"), softDeleteService);
