import { Router } from "express";
import {
  createTenant,
  getTenantById,
  getTenantClosures,
  getTenantLanding,
  getTenantLegal,
  listTenants,
  softDeleteTenant,
  updateTenant,
  updateTenantBranding,
  updateTenantClosures,
  updateTenantLanding,
  updateTenantLegal,
  updateTenantProfile,
  updateTenantWhatsApp,
  updateTenantWhatsAppNumber,
  getTenantWhatsApp,
} from "../controllers/tenant.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { platformAuth } from "../middleware/platform-auth";
import { validateBody } from "../middleware/validate";
import { tenantProfileSchema } from "../schemas/tenant-profile.schema";
import { createTenantSchema, updateTenantBrandingSchema, updateTenantSchema } from "../schemas/tenant.schema";
import { landingConfigSchema } from "../schemas/landing.schema";
import { tenantLegalSchema } from "../schemas/legal.schema";
import { tenantClosuresSchema } from "../schemas/closures.schema";
import { tenantWhatsAppAdminSchema, tenantWhatsAppNumberSchema } from "../schemas/whatsapp.schema";

/**
 * `/api/tenants` — Tenant CRUD (Hito 2), auth added in Hito 5 (see root
 * CLAUDE.md section 4). Two DIFFERENT and UNRELATED guard mechanisms:
 *
 * - `POST`/`PATCH`/`DELETE`, and the global `GET` listing, are
 *   platform-management operations — gated by `platformAuth`
 *   (`X-Platform-Key` header), NOT by Operator/JWT auth. Managing tenants
 *   is a Core Reservas platform-staff concern, not a `Tenant`-scoped
 *   `Operator` role (explicit founder decision, see the Hito 5 task
 *   scope). `GET /api/tenants` (list) is included here rather than left
 *   public, since listing every tenant is platform information, not
 *   information about a single tenant an Operator belongs to.
 * - `GET /api/tenants/:id` uses `authenticate` (Operator/JWT auth) instead
 *   — any authenticated Operator may read their OWN tenant's details (see
 *   `tenant.controller.ts#getTenantById`'s `req.auth.tenantId` check),
 *   which has nothing to do with platform management.
 * - `PATCH /api/tenants/:id/branding` (Hito 7, Tanda 3, Fase 6; extended in
 *   Hito 17, gate 4.1 approved) is a THIRD, separate mechanism:
 *   `authenticate` + `authorize('TENANT_ADMIN')` (Operator/JWT auth, like
 *   `GET /api/tenants/:id`, never `platformAuth`) lets a `TENANT_ADMIN`
 *   self-serve edit their OWN tenant's visual branding (`logoUrl`/
 *   `coverImageUrl`/`primaryColor`/`secondaryColor`/`currencyCode` ONLY —
 *   see `updateTenantBrandingSchema`). This is a NEW route, distinct from
 *   `PATCH /api/tenants/:id` above — that existing platform-managed route
 *   is untouched by this addition, same middleware chain and behavior as
 *   before.
 */
export const tenantRouter = Router();

tenantRouter.post("/api/tenants", platformAuth, validateBody(createTenantSchema), createTenant);
tenantRouter.get("/api/tenants", platformAuth, listTenants);
tenantRouter.get("/api/tenants/:id", authenticate, getTenantById);
tenantRouter.patch("/api/tenants/:id", platformAuth, validateBody(updateTenantSchema), updateTenant);
tenantRouter.patch(
  "/api/tenants/:id/branding",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(updateTenantBrandingSchema),
  updateTenantBranding,
);
// Hito 20d — landing page editor (`docs/hitos/20d_landing_negocio_spec.md` §5).
// Authenticated, `TENANT_ADMIN` only; NOT public (the public side is the
// existing `GET /api/public/tenants/:slug`, whose DTO carries `landing`).
tenantRouter.get("/api/tenants/:id/landing", authenticate, authorize("TENANT_ADMIN"), getTenantLanding);
tenantRouter.patch(
  "/api/tenants/:id/landing",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(landingConfigSchema),
  updateTenantLanding,
);
// Hito 22a — legal identity for the portal's data-protection notice. Same access
// rule as the landing editor; the public side is `legal` in the public tenant DTO.
tenantRouter.get("/api/tenants/:id/legal", authenticate, authorize("TENANT_ADMIN"), getTenantLegal);
tenantRouter.patch(
  "/api/tenants/:id/legal",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(tenantLegalSchema),
  updateTenantLegal,
);
// Hito 25a (F7) — the periods the business is closed. Same access rule as the landing editor; the public side
// is `closures` in the public tenant DTO (upcoming only).
tenantRouter.get("/api/tenants/:id/closures", authenticate, authorize("TENANT_ADMIN"), getTenantClosures);
tenantRouter.patch(
  "/api/tenants/:id/closures",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(tenantClosuresSchema),
  updateTenantClosures,
);
// Hito 26b — name and opening hours, set by the admin (before, platform key only). Not public.
tenantRouter.patch(
  "/api/tenants/:id/profile",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(tenantProfileSchema),
  updateTenantProfile,
);
// WhatsApp fase 1, PR 3 — the admin turns notices on/off and sets the calling code; only the platform connects the
// sending number (Meta's id), so a business can never send from another one's number. Neither is public.
tenantRouter.get("/api/tenants/:id/whatsapp", authenticate, authorize("TENANT_ADMIN"), getTenantWhatsApp);
tenantRouter.patch(
  "/api/tenants/:id/whatsapp",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(tenantWhatsAppAdminSchema),
  updateTenantWhatsApp,
);
tenantRouter.patch(
  "/api/tenants/:id/whatsapp-number",
  platformAuth,
  validateBody(tenantWhatsAppNumberSchema),
  updateTenantWhatsAppNumber,
);
tenantRouter.delete("/api/tenants/:id", platformAuth, softDeleteTenant);
