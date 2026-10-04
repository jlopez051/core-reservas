import { Router } from "express";
import {
  anonymizeCrmUser,
  assignCrmUserTag,
  createCrmTag,
  createCrmUserNote,
  deleteCrmNote,
  deleteCrmTag,
  exportCrmUsersCsv,
  getCrmUserProfile,
  listCrmTags,
  listCrmUsers,
  revokeCrmUserMarketingConsent,
  revokeCrmUserWhatsAppConsent,
  unassignCrmUserTag,
  updateCrmTag,
} from "../controllers/crm.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { anonymizeUserSchema, createTagSchema, createUserNoteSchema, updateTagSchema } from "../schemas/crm.schema";

/**
 * `/api/crm/*` (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`) — CRM
 * over the AUTHENTICATED Operator's own `User`s. Same `authenticate` +
 * `authorize` gate as every other `/api/*` route behind an Operator session:
 * NOT a public endpoint (root CLAUDE.md §4.4 does not apply).
 *
 * RBAC (founder decisions, `20a` §6):
 * - Read, notes, assigning tags: both roles.
 * - Deleting a note: author or `TENANT_ADMIN` (checked in `crm.service.ts`).
 * - Managing the tag catalog and the CSV export: `TENANT_ADMIN` only.
 * - Hito 20f: withdrawing marketing consent, both roles; erasing a customer's
 *   personal data (RGPD), `TENANT_ADMIN` only.
 *
 * `GET /api/users` keeps its contract untouched (the dashboard and the
 * booking dialog depend on it). `export.csv` is declared before `:id` so it
 * is never captured as an id.
 */
export const crmRouter = Router();

const anyRole = [authenticate, authorize("TENANT_ADMIN", "TENANT_STAFF")];
const adminOnly = [authenticate, authorize("TENANT_ADMIN")];

crmRouter.get("/api/crm/users", ...anyRole, listCrmUsers);
crmRouter.get("/api/crm/users/export.csv", ...adminOnly, exportCrmUsersCsv);
crmRouter.get("/api/crm/users/:id", ...anyRole, getCrmUserProfile);

crmRouter.post("/api/crm/users/:id/notes", ...anyRole, validateBody(createUserNoteSchema), createCrmUserNote);
crmRouter.delete("/api/crm/notes/:noteId", ...anyRole, deleteCrmNote);

crmRouter.get("/api/crm/tags", ...anyRole, listCrmTags);
crmRouter.post("/api/crm/tags", ...adminOnly, validateBody(createTagSchema), createCrmTag);
crmRouter.patch("/api/crm/tags/:tagId", ...adminOnly, validateBody(updateTagSchema), updateCrmTag);
crmRouter.delete("/api/crm/tags/:tagId", ...adminOnly, deleteCrmTag);

crmRouter.put("/api/crm/users/:id/tags/:tagId", ...anyRole, assignCrmUserTag);
crmRouter.delete("/api/crm/users/:id/tags/:tagId", ...anyRole, unassignCrmUserTag);

crmRouter.delete("/api/crm/users/:id/marketing-consent", ...anyRole, revokeCrmUserMarketingConsent);
crmRouter.delete("/api/crm/users/:id/whatsapp-consent", ...anyRole, revokeCrmUserWhatsAppConsent);
crmRouter.post("/api/crm/users/:id/anonymize", ...adminOnly, validateBody(anonymizeUserSchema), anonymizeCrmUser);
