import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { crmService, type CrmTagRef, type CrmUserListDto, type CrmUserProfileDto } from "../services/crm.service";
import type { CrmNoteRecord, CrmTagRecord } from "../repositories/crm.repository";
import type { AnonymizeUserInput, CreateTagInput, CreateUserNoteInput, UpdateTagInput } from "../schemas/crm.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for the CRM (Hito 20). `tenantId` is ALWAYS read from
 * `req.auth`, never from query/body. Express 5 forwards rejected promises
 * to the global error handler, so no try/catch here. Deletes answer `200 { id }`,
 * never `204`, because `apps/web/lib/api-client.ts` always parses JSON. Value/range checks
 * live in `crm.service.ts`; this layer only reads raw strings.
 */
export async function listCrmUsers(req: Request, res: Response<ApiSuccessResponse<CrmUserListDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await crmService.listUsers(tenantId, readListParams(req));
  res.status(200).json({ success: true, data });
}

/** `GET /api/crm/users/export.csv` — same filters as the listing, as a file.
 * `Cache-Control: no-store`: the body is personal data. */
export async function exportCrmUsersCsv(req: Request, res: Response): Promise<void> {
  const { tenantId } = getAuth(req);
  const csv = await crmService.exportUsersCsv(tenantId, readListParams(req));
  const date = new Date().toISOString().slice(0, 10);
  res
    .status(200)
    .set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-${date}.csv"`,
      "Cache-Control": "no-store",
    })
    .send(csv);
}

export async function createCrmUserNote(
  req: Request<{ id: string }, unknown, CreateUserNoteInput>,
  res: Response<ApiSuccessResponse<CrmNoteRecord>>,
): Promise<void> {
  const data = await crmService.addNote(getAuth(req), req.params.id, req.body.body);
  res.status(201).json({ success: true, data });
}

export async function deleteCrmNote(
  req: Request<{ noteId: string }>,
  res: Response<ApiSuccessResponse<{ id: string }>>,
): Promise<void> {
  await crmService.deleteNote(getAuth(req), req.params.noteId);
  res.status(200).json({ success: true, data: { id: req.params.noteId } });
}

export async function listCrmTags(req: Request, res: Response<ApiSuccessResponse<CrmTagRecord[]>>): Promise<void> {
  const data = await crmService.listTags(getAuth(req).tenantId);
  res.status(200).json({ success: true, data });
}

export async function createCrmTag(
  req: Request<Record<string, string>, unknown, CreateTagInput>,
  res: Response<ApiSuccessResponse<CrmTagRecord>>,
): Promise<void> {
  const data = await crmService.createTag(getAuth(req).tenantId, req.body);
  res.status(201).json({ success: true, data });
}

export async function updateCrmTag(
  req: Request<{ tagId: string }, unknown, UpdateTagInput>,
  res: Response<ApiSuccessResponse<CrmTagRecord>>,
): Promise<void> {
  const data = await crmService.updateTag(getAuth(req).tenantId, req.params.tagId, req.body);
  res.status(200).json({ success: true, data });
}

export async function deleteCrmTag(
  req: Request<{ tagId: string }>,
  res: Response<ApiSuccessResponse<{ id: string }>>,
): Promise<void> {
  await crmService.deleteTag(getAuth(req).tenantId, req.params.tagId);
  res.status(200).json({ success: true, data: { id: req.params.tagId } });
}

export async function assignCrmUserTag(
  req: Request<{ id: string; tagId: string }>,
  res: Response<ApiSuccessResponse<Pick<CrmTagRef, "id">>>,
): Promise<void> {
  await crmService.assignTag(getAuth(req).tenantId, req.params.id, req.params.tagId);
  res.status(200).json({ success: true, data: { id: req.params.tagId } });
}

export async function unassignCrmUserTag(
  req: Request<{ id: string; tagId: string }>,
  res: Response<ApiSuccessResponse<Pick<CrmTagRef, "id">>>,
): Promise<void> {
  await crmService.unassignTag(getAuth(req).tenantId, req.params.id, req.params.tagId);
  res.status(200).json({ success: true, data: { id: req.params.tagId } });
}

/** Hito 20f, A3: the dashboard can only withdraw consent, never give it. */
export async function revokeCrmUserMarketingConsent(
  req: Request<{ id: string }>,
  res: Response<ApiSuccessResponse<{ id: string }>>,
): Promise<void> {
  await crmService.revokeMarketingConsent(getAuth(req).tenantId, req.params.id);
  res.status(200).json({ success: true, data: { id: req.params.id } });
}

/** WhatsApp fase 1, PR 3: the dashboard can only withdraw the WhatsApp consent, never give it. */
export async function revokeCrmUserWhatsAppConsent(
  req: Request<{ id: string }>,
  res: Response<ApiSuccessResponse<{ id: string }>>,
): Promise<void> {
  await crmService.revokeWhatsAppConsent(getAuth(req).tenantId, req.params.id);
  res.status(200).json({ success: true, data: { id: req.params.id } });
}

/** Hito 20f, A4: irreversible erasure of the customer's personal data. */
export async function anonymizeCrmUser(
  req: Request<{ id: string }, unknown, AnonymizeUserInput>,
  res: Response<ApiSuccessResponse<{ id: string }>>,
): Promise<void> {
  await crmService.anonymizeUser(getAuth(req).tenantId, req.params.id, req.body.confirmation);
  res.status(200).json({ success: true, data: { id: req.params.id } });
}

function readListParams(req: Request) {
  return {
    search: readOptionalString(req, "search"),
    segment: readOptionalString(req, "segment"),
    tagId: readOptionalString(req, "tagId"),
    sort: readOptionalString(req, "sort"),
    order: readOptionalString(req, "order"),
    page: readOptionalNumber(req, "page"),
    pageSize: readOptionalNumber(req, "pageSize"),
  };
}

export async function getCrmUserProfile(
  req: Request<{ id: string }>,
  res: Response<ApiSuccessResponse<CrmUserProfileDto>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await crmService.getUserProfile(tenantId, req.params.id);
  res.status(200).json({ success: true, data });
}

/** Reads `?key=` as a single string; `undefined` if absent. A repeated
 * param (`?key=a&key=b`) is rejected rather than silently picking one. */
function readOptionalString(req: Request, key: string): string | undefined {
  const raw = req.query[key];
  if (raw === undefined) return undefined;
  if (typeof raw !== "string") {
    throw new ValidationError(`Query parameter '${key}' must be a single string.`);
  }
  return raw;
}

function readOptionalNumber(req: Request, key: string): number | undefined {
  const raw = readOptionalString(req, key);
  if (raw === undefined || raw.length === 0) return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new ValidationError(`Query parameter '${key}' must be a valid number.`);
  }
  return parsed;
}
