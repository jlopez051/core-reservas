import type { AuthenticatedOperator, CrmTagColorKey } from "@core-reservas/types";
import { hasWhatsAppConsent } from "../validation/whatsapp.rules";
import {
  crmRepository,
  type CrmCommunicationRecord,
  type CrmNoteRecord,
  type CrmTagRecord,
  type CrmUserTagLink,
} from "../repositories/crm.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors/domain-error";
import {
  buildCrmCsv,
  CRM_SEGMENT_CSV_LABELS,
  isValidNoteBody,
  isValidTagColorKey,
  isValidTagName,
  MAX_TAGS_PER_TENANT,
} from "../validation/crm-records.rules";
import type { CreateTagInput, UpdateTagInput } from "../schemas/crm.schema";
import { computeCustomerInsights, type CrmCustomerInsights } from "../validation/crm-insights.rules";
import {
  buildCrmRows,
  classifyCustomer,
  computeCustomerStats,
  computeVipUserIds,
  CRM_DEFAULT_PAGE_SIZE,
  filterAndSortCrmRows,
  CRM_MAX_PAGE_SIZE,
  CRM_MAX_SEARCH_LENGTH,
  groupBookingsByUser,
  isCrmSegment,
  isCrmSortField,
  queryCrmRows,
  type CrmBookingRecord,
  type CrmCustomerRecord,
  type CrmCustomerStats,
  type CrmListRow,
  type CrmListQuery,
  type CrmSegment,
  type CrmSortOrder,
} from "../validation/crm.rules";

/** Raw, unvalidated listing params as the controller read them from the
 * query string (every field optional, strings as received). */
export interface CrmListParams {
  search?: string;
  segment?: string;
  tagId?: string;
  sort?: string;
  order?: string;
  page?: number;
  pageSize?: number;
}

/** A tag as embedded in listing rows and profiles. */
export interface CrmTagRef {
  id: string;
  name: string;
  colorKey: CrmTagColorKey;
}

export type CrmListItemDto = Omit<CrmListRow, "tagIds"> & { tags: CrmTagRef[] };

/** `GET /api/crm/users` payload: one page plus the currency every monetary
 * field is expressed in (`Tenant.currencyCode`). */
export interface CrmUserListDto {
  currencyCode: string;
  items: CrmListItemDto[];
  total: number;
  page: number;
  pageSize: number;
  segmentCounts: Record<CrmSegment, number>;
}

/** One entry of the profile's booking history, newest first. */
export type CrmBookingHistoryEntry = Omit<CrmBookingRecord, "userId" | "createdAt" | "updatedAt">;

/** `GET /api/crm/users/:id` payload. */
export interface CrmUserProfileDto {
  currencyCode: string;
  /** `whatsappConsent`: WhatsApp notices accepted now (opt-in with no later opt-out; WhatsApp fase 1). */
  user: CrmCustomerRecord & { whatsappConsent: boolean };
  segment: CrmSegment;
  stats: CrmCustomerStats;
  /** Analytics of the "Resumen" and "Análisis" tabs (Hito 20g). */
  insights: CrmCustomerInsights;
  bookings: CrmBookingHistoryEntry[];
  tags: CrmTagRef[];
  notes: CrmNoteRecord[];
  /** Customer-facing emails sent, newest first (Hito 20f, A2). */
  communications: CrmCommunicationRecord[];
}

/** Typed confirmation the erase endpoint requires (Hito 20f, A4). */
export const ANONYMIZE_CONFIRMATION = "ELIMINAR";

/**
 * Business logic for the CRM (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`).
 * Framework-agnostic: fetches tenant-scoped rows from `crm.repository.ts`,
 * hands them to the pure rules in `validation/crm.rules.ts`, returns DTOs.
 * `tenantId` is always the AUTHENTICATED Operator's (`crm.controller.ts`
 * reads it from `req.auth`), so a customer of another tenant is a `404`
 * by construction.
 *
 * PII: no error message here includes a phone number, name or email —
 * customers are referenced by `id` only (root CLAUDE.md §4).
 */
export const crmService = {
  /**
   * Lists the tenant's customers with stats and segment, filtered, sorted
   * and paginated.
   *
   * @throws {ValidationError} on an unknown segment/sort/order, a search
   *   longer than {@link CRM_MAX_SEARCH_LENGTH}, or out-of-range paging.
   */
  async listUsers(tenantId: string, params: CrmListParams): Promise<CrmUserListDto> {
    const query = parseListParams(params);
    const { currencyCode, rows, tagsById } = await loadRows(tenantId);
    const page = queryCrmRows(rows, query);
    return { currencyCode, ...page, items: page.items.map((r) => toListItem(r, tagsById)) };
  },

  /**
   * CSV export of the customers matching the same filters as the listing
   * (`20a` §2.5), unpaginated. `TENANT_ADMIN` only (enforced in the route).
   */
  async exportUsersCsv(tenantId: string, params: CrmListParams): Promise<string> {
    const filters = parseListParams({ ...params, page: undefined, pageSize: undefined });
    const { currencyCode, rows, tagsById } = await loadRows(tenantId);
    const selected = filterAndSortCrmRows(rows, filters).map((r) => ({
      ...r,
      tagNames: r.tagIds.map((id) => tagsById.get(id)?.name).filter((n): n is string => n !== undefined),
    }));
    return buildCrmCsv(selected, currencyCode, CRM_SEGMENT_CSV_LABELS);
  },

  /**
   * Full CRM profile of one customer: contact data, KPIs, segment,
   * analytics (Hito 20g: value, expected visit, comparison with the rest of
   * the base, monthly series, habits, mix, reliability) and booking history
   * (newest first).
   *
   * @throws {NotFoundError} if the customer doesn't exist in this tenant.
   */
  async getUserProfile(tenantId: string, userId: string): Promise<CrmUserProfileDto> {
    const user = await crmRepository.findCustomerById(tenantId, userId);
    if (!user) {
      throw new NotFoundError(`User '${userId}' not found.`);
    }
    const tenant = await getTenantOrThrow(tenantId);
    // The whole tenant's bookings are needed for the VIP ranking and the
    // spend comparison.
    const [bookings, tags, links, notes, communications] = await Promise.all([
      crmRepository.findBookings(tenantId),
      crmRepository.findTags(tenantId),
      crmRepository.findUserTagLinks(tenantId),
      crmRepository.findNotes(tenantId, userId),
      crmRepository.findCommunications(tenantId, userId),
    ]);
    const byUser = groupBookingsByUser(bookings);
    const own = byUser.get(userId) ?? [];
    const now = new Date();
    const stats = computeCustomerStats(user, own, now);
    const segment = classifyCustomer(userId, stats, own, computeVipUserIds(byUser, now), now);
    const insights = computeCustomerInsights({
      userId,
      own,
      stats,
      bookingsByUser: byUser,
      calendar: { timeZone: tenant.timezone, businessHours: tenant.businessHours },
      now,
    });

    const history = [...own]
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
      .map(({ userId: _user, createdAt: _created, updatedAt: _updated, ...rest }) => rest);

    const ownTagIds = new Set(links.filter((l) => l.userId === userId).map((l) => l.tagId));
    const ownTags = tags.filter((t) => ownTagIds.has(t.id)).map(toTagRef);

    // An erased customer's placeholder phone is never exposed.
    const safeUser = { ...user, ...(user.anonymizedAt ? { phoneNumber: "" } : {}), whatsappConsent: hasWhatsAppConsent(user) };
    return {
      currencyCode: tenant.currencyCode,
      user: safeUser,
      segment,
      stats,
      insights,
      bookings: history,
      tags: ownTags,
      notes,
      communications,
    };
  },

  // --- Consent and erasure (Hito 20f, A3-A4) --------------------------------

  /**
   * Withdraws the customer's marketing consent (e.g. they asked by phone).
   * The dashboard can only withdraw it: consent is only ever GIVEN by the
   * customer, in the public portal.
   *
   * @throws {NotFoundError} if the customer isn't in this tenant.
   */
  async revokeMarketingConsent(tenantId: string, userId: string): Promise<void> {
    await findOwnCustomerOrThrow(tenantId, userId);
    await crmRepository.revokeMarketingConsent(tenantId, userId, new Date());
  },

  /**
   * WhatsApp fase 1, PR 3: withdraws the customer's WhatsApp notices consent (e.g. they asked by phone). Like
   * marketing, the dashboard can only withdraw it; the customer gives it in the portal. Idempotent.
   *
   * @throws {NotFoundError} if the customer isn't in this tenant.
   */
  async revokeWhatsAppConsent(tenantId: string, userId: string): Promise<void> {
    await findOwnCustomerOrThrow(tenantId, userId);
    await crmRepository.revokeWhatsAppConsent(tenantId, userId, new Date());
  },

  /**
   * Erases the customer's personal data (RGPD art. 17). `TENANT_ADMIN` only
   * (enforced in the route). Irreversible: see
   * `crmRepository.anonymizeCustomer` for exactly what changes.
   *
   * @param confirmation Must equal {@link ANONYMIZE_CONFIRMATION}; a second
   *   check besides the UI's typed confirmation.
   * @throws {NotFoundError} if the customer isn't in this tenant.
   * @throws {ValidationError} on a wrong confirmation.
   * @throws {ConflictError} if the customer was already erased.
   */
  async anonymizeUser(tenantId: string, userId: string, confirmation: string): Promise<void> {
    if (confirmation !== ANONYMIZE_CONFIRMATION) {
      throw new ValidationError(`confirmation must be '${ANONYMIZE_CONFIRMATION}'.`);
    }
    await findActiveCustomerOrThrow(tenantId, userId);
    await crmRepository.anonymizeCustomer(tenantId, userId, new Date());
  },

  // --- Notes -----------------------------------------------------------------

  /**
   * Adds an internal note to a customer, authored by the acting Operator.
   *
   * @throws {NotFoundError} if the customer isn't in this tenant.
   * @throws {ValidationError} on a blank or oversized body.
   */
  async addNote(auth: AuthenticatedOperator, userId: string, body: string): Promise<CrmNoteRecord> {
    await findActiveCustomerOrThrow(auth.tenantId, userId);
    if (!isValidNoteBody(body)) {
      throw new ValidationError("body must not be blank or too long.");
    }
    return crmRepository.createNote(auth.tenantId, userId, auth.operatorId, body.trim());
  },

  /**
   * Deletes a note. Allowed for its author or any `TENANT_ADMIN`
   * (founder decision, `20a` §6.2).
   *
   * @throws {NotFoundError} if the note isn't in this tenant.
   * @throws {ForbiddenError} for a `TENANT_STAFF` who isn't the author.
   */
  async deleteNote(auth: AuthenticatedOperator, noteId: string): Promise<void> {
    const note = await crmRepository.findNoteById(auth.tenantId, noteId);
    if (!note) {
      throw new NotFoundError(`Note '${noteId}' not found.`);
    }
    if (auth.role !== "TENANT_ADMIN" && note.operatorId !== auth.operatorId) {
      throw new ForbiddenError("Only the author or an administrator can delete this note.");
    }
    await crmRepository.deleteNote(auth.tenantId, noteId);
  },

  // --- Tags ------------------------------------------------------------------

  listTags(tenantId: string): Promise<CrmTagRecord[]> {
    return crmRepository.findTags(tenantId);
  },

  /**
   * Creates a tag in the tenant's catalog.
   *
   * @throws {ConflictError} if a tag with the same name (any case) exists, or
   *   the catalog already has {@link MAX_TAGS_PER_TENANT} tags.
   */
  async createTag(tenantId: string, input: CreateTagInput): Promise<CrmTagRecord> {
    const name = assertTagName(input.name);
    assertTagColor(input.colorKey);
    if ((await crmRepository.countTags(tenantId)) >= MAX_TAGS_PER_TENANT) {
      throw new ConflictError(`A tenant can have at most ${MAX_TAGS_PER_TENANT} tags.`);
    }
    if (await crmRepository.findTagByName(tenantId, name)) {
      throw new ConflictError("A tag with this name already exists.");
    }
    return crmRepository.createTag(tenantId, name, input.colorKey);
  },

  /** Renames and/or recolors a tag. Same conflict rule as {@link createTag}. */
  async updateTag(tenantId: string, tagId: string, input: UpdateTagInput): Promise<CrmTagRecord> {
    await findOwnTagOrThrow(tenantId, tagId);
    const data: { name?: string; colorKey?: CrmTagColorKey } = {};
    if (input.name !== undefined) {
      data.name = assertTagName(input.name);
      const existing = await crmRepository.findTagByName(tenantId, data.name);
      if (existing && existing.id !== tagId) {
        throw new ConflictError("A tag with this name already exists.");
      }
    }
    if (input.colorKey !== undefined) {
      assertTagColor(input.colorKey);
      data.colorKey = input.colorKey;
    }
    await crmRepository.updateTag(tenantId, tagId, data);
    return findOwnTagOrThrow(tenantId, tagId);
  },

  /** Deletes a tag and removes it from every customer. */
  async deleteTag(tenantId: string, tagId: string): Promise<void> {
    await findOwnTagOrThrow(tenantId, tagId);
    await crmRepository.deleteTag(tenantId, tagId);
  },

  /** Assigns a tag to a customer (idempotent). Both must be in this tenant. */
  async assignTag(tenantId: string, userId: string, tagId: string): Promise<void> {
    await Promise.all([findActiveCustomerOrThrow(tenantId, userId), findOwnTagOrThrow(tenantId, tagId)]);
    await crmRepository.assignTag(userId, tagId);
  },

  /** Removes a tag from a customer (idempotent). Both must be in this tenant. */
  async unassignTag(tenantId: string, userId: string, tagId: string): Promise<void> {
    await Promise.all([findOwnCustomerOrThrow(tenantId, userId), findOwnTagOrThrow(tenantId, tagId)]);
    await crmRepository.unassignTag(tenantId, userId, tagId);
  },
};

async function loadRows(tenantId: string): Promise<{
  currencyCode: string;
  rows: CrmListRow[];
  tagsById: Map<string, CrmTagRecord>;
}> {
  const currencyCode = await getCurrencyCode(tenantId);
  const [customers, bookings, tags, links] = await Promise.all([
    crmRepository.findCustomers(tenantId),
    crmRepository.findBookings(tenantId),
    crmRepository.findTags(tenantId),
    crmRepository.findUserTagLinks(tenantId),
  ]);
  const rows = buildCrmRows(customers, bookings, new Date(), groupTagIdsByUser(links));
  return { currencyCode, rows, tagsById: new Map(tags.map((t) => [t.id, t])) };
}

function groupTagIdsByUser(links: CrmUserTagLink[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const l of links) {
    const list = map.get(l.userId);
    if (list) list.push(l.tagId);
    else map.set(l.userId, [l.tagId]);
  }
  return map;
}

function toTagRef(t: CrmTagRecord): CrmTagRef {
  return { id: t.id, name: t.name, colorKey: t.colorKey };
}

function toListItem(row: CrmListRow, tagsById: Map<string, CrmTagRecord>): CrmListItemDto {
  const { tagIds, ...rest } = row;
  const tags = tagIds
    .map((id) => tagsById.get(id))
    .filter((t): t is CrmTagRecord => t !== undefined)
    .map(toTagRef)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { ...rest, tags };
}

async function findOwnCustomerOrThrow(tenantId: string, userId: string): Promise<CrmCustomerRecord> {
  const user = await crmRepository.findCustomerById(tenantId, userId);
  if (!user) {
    throw new NotFoundError(`User '${userId}' not found.`);
  }
  return user;
}

/** Same as {@link findOwnCustomerOrThrow}, but an erased customer can't get
 * new notes, tags or a second erasure (`409`). */
async function findActiveCustomerOrThrow(tenantId: string, userId: string): Promise<CrmCustomerRecord> {
  const user = await findOwnCustomerOrThrow(tenantId, userId);
  if (user.anonymizedAt) {
    throw new ConflictError(`User '${userId}' was erased.`);
  }
  return user;
}

async function findOwnTagOrThrow(tenantId: string, tagId: string): Promise<CrmTagRecord> {
  const tag = await crmRepository.findTagById(tenantId, tagId);
  if (!tag) {
    throw new NotFoundError(`Tag '${tagId}' not found.`);
  }
  return tag;
}

function assertTagName(name: string): string {
  if (!isValidTagName(name)) {
    throw new ValidationError("name must not be blank or too long.");
  }
  return name.trim();
}

function assertTagColor(colorKey: string): void {
  if (!isValidTagColorKey(colorKey)) {
    throw new ValidationError("colorKey is not a valid palette key.");
  }
}

async function getTenantOrThrow(tenantId: string) {
  const tenant = await tenantRepository.findById(tenantId);
  if (!tenant) {
    throw new NotFoundError(`Tenant '${tenantId}' not found.`);
  }
  return tenant;
}

async function getCurrencyCode(tenantId: string): Promise<string> {
  return (await getTenantOrThrow(tenantId)).currencyCode;
}

function parseListParams(params: CrmListParams): CrmListQuery {
  const search = params.search?.trim();
  if (search !== undefined && search.length > CRM_MAX_SEARCH_LENGTH) {
    throw new ValidationError(`Query parameter 'search' must be at most ${CRM_MAX_SEARCH_LENGTH} characters.`);
  }
  if (params.segment !== undefined && !isCrmSegment(params.segment)) {
    throw new ValidationError("Query parameter 'segment' is not a valid segment.");
  }
  if (params.tagId !== undefined && params.tagId.length === 0) {
    throw new ValidationError("Query parameter 'tagId' must not be empty.");
  }
  if (params.sort !== undefined && !isCrmSortField(params.sort)) {
    throw new ValidationError("Query parameter 'sort' is not a valid sort field.");
  }
  if (params.order !== undefined && params.order !== "asc" && params.order !== "desc") {
    throw new ValidationError("Query parameter 'order' must be 'asc' or 'desc'.");
  }
  const page = params.page ?? 1;
  if (!Number.isInteger(page) || page < 1) {
    throw new ValidationError("Query parameter 'page' must be a positive integer.");
  }
  const pageSize = params.pageSize ?? CRM_DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > CRM_MAX_PAGE_SIZE) {
    throw new ValidationError(`Query parameter 'pageSize' must be an integer between 1 and ${CRM_MAX_PAGE_SIZE}.`);
  }
  const sort = params.sort ?? "name";
  return {
    search: search === undefined || search.length === 0 ? undefined : search,
    segment: params.segment as CrmSegment | undefined,
    tagId: params.tagId,
    sort,
    order: (params.order as CrmSortOrder | undefined) ?? (sort === "name" ? "asc" : "desc"),
    page,
    pageSize,
  };
}
