import type { BookingStatus, CrmTagColorKey } from "@core-reservas/types";
import type { WeekHourGrid } from "@/types/charts";
import type { FinanceWeekday } from "@/types/finance";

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
  /** Hito 20f. */
  unreliable: boolean;
  noShowCountLast12Months: number;
  marketingConsent: boolean;
  marketingConsentAt: string | null;
  /** Personal data erased; `phoneNumber` is then `""`. */
  anonymized: boolean;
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
  noShowCountLast12Months: number;
  noShowRate: number | null;
  unreliable: boolean;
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
    marketingConsent: boolean;
    marketingConsentAt: string | null;
    /** WhatsApp fase 1: notices accepted now (opt-in with no later opt-out). */
    whatsappConsent: boolean;
    whatsappOptInAt: string | null;
    whatsappOptOutAt: string | null;
    anonymizedAt: string | null;
  };
  segment: CrmSegment;
  stats: CrmCustomerStats;
  /** Hito 20g. */
  insights: CrmCustomerInsights;
  bookings: CrmBookingHistoryEntry[];
  tags: CrmTagRef[];
  notes: CrmNote[];
  communications: CrmCommunication[];
}

// --- Hito 20g: per-customer analytics (`apps/api/src/validation/crm-insights.rules.ts`) ---

export type CrmDayBand = "morning" | "midday" | "afternoon" | "evening";

export interface CrmExpectedVisit {
  status: "booked" | "on_time" | "late" | "unknown";
  expectedAt: string | null;
  daysUntil: number | null;
  daysLate: number | null;
}

export interface CrmSpendComparison {
  customersCompared: number;
  /** 0..1 of the other customers with visits who spent less. */
  spendPercentile: number | null;
  businessAverageTicket: number | null;
  /** `(own - business) / business`. */
  ticketDifferenceRate: number | null;
}

export interface CrmMonthPoint {
  month: string;
  visits: number;
  amount: number;
  isCurrent: boolean;
}

export interface CrmShare {
  id: string;
  name: string;
  count: number;
  share: number;
}

export interface CrmCustomerInsights {
  spentLast12Months: number;
  /** An estimate; `null` below 3 visits. */
  estimatedAnnualValue: number | null;
  estimatedVisitsPerYear: number | null;
  expectedVisit: CrmExpectedVisit;
  comparison: CrmSpendComparison;
  months: CrmMonthPoint[];
  habits: {
    heatmap: WeekHourGrid;
    preferredWeekday: FinanceWeekday | null;
    preferredDayBand: CrmDayBand | null;
    averageLeadDays: number | null;
  };
  mix: {
    services: CrmShare[];
    resources: CrmShare[];
    latestNewService: { id: string; name: string; firstVisitAt: string } | null;
  };
  reliability: {
    averageCancellationLeadHours: number | null;
    cancellationsMeasured: number;
  };
}

export type CrmCommunicationKind =
  | "BOOKING_CONFIRMED"
  | "BOOKING_REJECTED"
  | "BOOKING_CANCELLED_AFTER_CONFIRMED"
  /** Hito 22a: receipt to the customer who cancelled from their booking link. */
  | "BOOKING_CANCELLED_BY_CUSTOMER"
  | "BOOKING_REMINDER";
export type CrmCommunicationStatus = "SENT" | "FAILED" | "SKIPPED_NO_EMAIL";
/** WhatsApp fase 1. */
export type CrmCommunicationChannel = "EMAIL" | "WHATSAPP";

/** One customer-facing notice attempt (Hito 20f, A2), by email or WhatsApp. */
export interface CrmCommunication {
  id: string;
  bookingId: string | null;
  kind: CrmCommunicationKind;
  status: CrmCommunicationStatus;
  channel: CrmCommunicationChannel;
  createdAt: string;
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
