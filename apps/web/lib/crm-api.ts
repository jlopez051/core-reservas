import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api-client";
import type { CrmTagColorKey } from "@core-reservas/types";
import type { CrmListParams, CrmNote, CrmTag, CrmUserListDto, CrmUserProfileDto } from "@/types/crm";

/**
 * Client-side fetchers for the CRM (Hito 20). Same-origin relative URLs
 * through the `next.config.ts` rewrite, so the `httpOnly` session cookie
 * rides along (same as `lib/finanzas-api.ts`).
 */

/** Builds the query string for `GET /api/crm/users`, omitting empty values. */
export function buildCrmListQuery(params: CrmListParams): string {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim().length > 0) qs.set("search", params.search.trim());
  if (params.segment) qs.set("segment", params.segment);
  if (params.tagId) qs.set("tagId", params.tagId);
  if (params.sort) qs.set("sort", params.sort);
  if (params.order) qs.set("order", params.order);
  if (params.page !== undefined) qs.set("page", String(params.page));
  if (params.pageSize !== undefined) qs.set("pageSize", String(params.pageSize));
  const s = qs.toString();
  return s.length > 0 ? `?${s}` : "";
}

export function fetchCrmUsers(params: CrmListParams): Promise<CrmUserListDto> {
  return apiGet<CrmUserListDto>(`/api/crm/users${buildCrmListQuery(params)}`);
}

export function fetchCrmUserProfile(id: string): Promise<CrmUserProfileDto> {
  return apiGet<CrmUserProfileDto>(`/api/crm/users/${encodeURIComponent(id)}`);
}

/** URL of the CSV export for the current filters (page/pageSize ignored).
 * Opened as a plain link so the browser downloads it with the session cookie. */
export function crmExportUrl(params: CrmListParams): string {
  return `/api/crm/users/export.csv${buildCrmListQuery({ ...params, page: undefined, pageSize: undefined })}`;
}

export function addCrmNote(userId: string, body: string): Promise<CrmNote> {
  return apiPost<CrmNote>(`/api/crm/users/${encodeURIComponent(userId)}/notes`, { body });
}

export function deleteCrmNote(noteId: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/crm/notes/${encodeURIComponent(noteId)}`);
}

export function fetchCrmTags(): Promise<CrmTag[]> {
  return apiGet<CrmTag[]>("/api/crm/tags");
}

export function createCrmTag(name: string, colorKey: CrmTagColorKey): Promise<CrmTag> {
  return apiPost<CrmTag>("/api/crm/tags", { name, colorKey });
}

export function updateCrmTag(tagId: string, data: { name?: string; colorKey?: CrmTagColorKey }): Promise<CrmTag> {
  return apiPatch<CrmTag>(`/api/crm/tags/${encodeURIComponent(tagId)}`, data);
}

export function deleteCrmTag(tagId: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/crm/tags/${encodeURIComponent(tagId)}`);
}

export function assignCrmTag(userId: string, tagId: string): Promise<{ id: string }> {
  return apiPut<{ id: string }>(`/api/crm/users/${encodeURIComponent(userId)}/tags/${encodeURIComponent(tagId)}`, {});
}

export function unassignCrmTag(userId: string, tagId: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/crm/users/${encodeURIComponent(userId)}/tags/${encodeURIComponent(tagId)}`);
}

/** Hito 20f, A3: withdraws marketing consent (the dashboard can never give it). */
export function revokeCrmMarketingConsent(userId: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/crm/users/${encodeURIComponent(userId)}/marketing-consent`);
}

/** WhatsApp fase 1, PR 3: withdraws the WhatsApp notices consent (the dashboard can never give it). */
export function revokeCrmWhatsAppConsent(userId: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/crm/users/${encodeURIComponent(userId)}/whatsapp-consent`);
}

/** Typed confirmation the erase endpoint requires (`crm.service.ts#ANONYMIZE_CONFIRMATION`). */
export const CRM_ANONYMIZE_CONFIRMATION = "ELIMINAR";

/** Hito 20f, A4: irreversible erasure of the customer's personal data (admin only). */
export function anonymizeCrmUser(userId: string, confirmation: string): Promise<{ id: string }> {
  return apiPost<{ id: string }>(`/api/crm/users/${encodeURIComponent(userId)}/anonymize`, { confirmation });
}
