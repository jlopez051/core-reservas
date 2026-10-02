import type { BookingStatus, CrmTagColorKey } from "@core-reservas/types";

/**
 * Hand-picked DTOs mirroring `GET /api/crm/users` and `GET /api/crm/users/:id`
 * (`apps/api/src/services/crm.service.ts`, rules in
 * `apps/api/src/validation/crm.rules.ts`). Kept in sync BY HAND with the
 * backend, same convention as `types/finance.ts`. Dates arrive as ISO strings.
 */

export const CRM_SEGMENTS = ["lost", "at_risk", "vip", "recurring", "new", "occasional", "no_visits"] as const;
export type CrmSegment = (typeof CRM_SEGMENTS)[number];

export type CrmSortField = "name" | "lastVisitAt" | "visitCount" | "totalSpent" | "createdAt";
export type CrmSortOrder = "asc" | "desc";

export interface CrmTagRef {
  id: string;
  name: string;
  colorKey: CrmTagColorKey;
}

/** Catalog entry from `GET /api/crm/tags`. */
export interface CrmTag extends CrmTagRef {
  userCount: number;
}

export interface CrmNote {
  id: string;
  userId: string;
  operatorId: string;
  operatorEmail: string;
  body: string;
  createdAt: string;
}

export interface CrmListRow {
  id: string;
  name: string;
  /** PII: never log it (root CLAUDE.md §4). */
  phoneNumber: string;
  email: string | null;
  createdAt: string;
  segment: CrmSegment;
  visitCount: number;
  lastVisitAt: string | null;
  nextBookingAt: string | null;
  totalSpent: number;
  tags: CrmTagRef[];
}

export interface CrmUserListDto {
  currencyCode: string;
  items: CrmListRow[];
  total: number;
  page: number;
  pageSize: number;
  segmentCounts: Record<CrmSegment, number>;
}

export interface CrmNamedCount {
  id: string;
  name: string;
  count: number;
}

export interface CrmCustomerStats {
  bookingCounts: Record<BookingStatus, number> & { total: number };
  visitCount: number;
  firstVisitAt: string | null;
  lastVisitAt: string | null;
  nextBookingAt: string | null;
  totalSpent: number;
  averageTicket: number | null;
  averageDaysBetweenVisits: number | null;
  cancellationRate: number | null;
  topService: CrmNamedCount | null;
  topResource: CrmNamedCount | null;
  daysInactive: number;
}

export interface CrmBookingHistoryEntry {
  id: string;
  serviceId: string;
  serviceName: string;
  resourceId: string;
  resourceName: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  price: number;
  contactName: string | null;
}

export interface CrmUserProfileDto {
  currencyCode: string;
  user: {
    id: string;
    name: string;
    phoneNumber: string;
    email: string | null;
    createdAt: string;
  };
  segment: CrmSegment;
  stats: CrmCustomerStats;
  bookings: CrmBookingHistoryEntry[];
  tags: CrmTagRef[];
  notes: CrmNote[];
}

export interface CrmListParams {
  search?: string;
  segment?: CrmSegment;
  tagId?: string;
  sort?: CrmSortField;
  order?: CrmSortOrder;
  page?: number;
  pageSize?: number;
}
