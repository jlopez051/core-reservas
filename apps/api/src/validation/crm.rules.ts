import type { BookingStatus } from "@prisma/client";
import {
  CHURN_RED_WINDOW_MULTIPLIER,
  CHURN_YELLOW_WINDOW_MULTIPLIER,
  DEFAULT_RECURRENCE_WINDOW_DAYS,
} from "./finance-analytics.rules";

/**
 * Pure calculation layer for the CRM (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`).
 * Same "pure rule + test" pattern as `finance-analytics.rules.ts`: every
 * function takes already-fetched, tenant-scoped plain data and a `now: Date`
 * the caller controls, never Prisma/HTTP.
 *
 * Single source of truth with "Finanzas": the recurrence window and the
 * churn multipliers are IMPORTED from `finance-analytics.rules.ts`, never
 * redefined here, so "En riesgo"/"Perdido" in the CRM and the yellow/red
 * churn alerts in Finanzas use the same thresholds (`16d` §3-4.1).
 *
 * Same exception as Finanzas' churn alerts: a customer with an upcoming
 * `PENDING`/`CONFIRMED` booking is never "En riesgo" or "Perdido" — they
 * have already come back.
 *
 * Date math is UTC-based, the same stated approximation as
 * `finance-analytics.rules.ts`.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** VIP = top {@link VIP_TOP_FRACTION} by `COMPLETED` spend over the trailing
 * {@link VIP_WINDOW_DAYS}, among customers with >= {@link VIP_MIN_VISITS}
 * visits in that span. Below {@link VIP_MIN_POOL} eligible customers nobody
 * is VIP: a "top 10 %" of 3 people is noise, not a segment. */
export const VIP_WINDOW_DAYS = 365;
export const VIP_TOP_FRACTION = 0.1;
export const VIP_MIN_VISITS = 2;
export const VIP_MIN_POOL = 10;

/** "Poco fiable" (Hito 20f, A1, approved by the founder on 2026-10-02): at
 * least {@link UNRELIABLE_NO_SHOW_THRESHOLD} `NO_SHOW` bookings in the
 * trailing {@link NO_SHOW_WINDOW_DAYS}. */
export const UNRELIABLE_NO_SHOW_THRESHOLD = 2;
export const NO_SHOW_WINDOW_DAYS = 365;

export const CRM_DEFAULT_PAGE_SIZE = 25;
export const CRM_MAX_PAGE_SIZE = 100;
export const CRM_MAX_SEARCH_LENGTH = 100;

/** Segment keys, in display order (classification rules: {@link classifyCustomer}). */
export const CRM_SEGMENTS = ["lost", "at_risk", "vip", "recurring", "new", "occasional", "no_visits"] as const;
export type CrmSegment = (typeof CRM_SEGMENTS)[number];

export const CRM_SORT_FIELDS = ["name", "lastVisitAt", "visitCount", "totalSpent", "createdAt"] as const;
export type CrmSortField = (typeof CRM_SORT_FIELDS)[number];
export type CrmSortOrder = "asc" | "desc";

// --- Input shapes -----------------------------------------------------------

/** One `Booking` row joined with the CURRENT name/price of its `Service`
 * and the name of its `Resource` (same "current price" approximation as
 * `FinanceBookingRecord`, `16d` §1). */
export interface CrmBookingRecord {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  resourceId: string;
  resourceName: string;
  status: BookingStatus;
  startTime: Date;
  endTime: Date;
  price: number;
  contactName: string | null;
  /** When the booking entered the agenda (lead time, Hito 20g). */
  createdAt: Date;
  /** Last change of the booking; for a `CANCELLED` one it approximates when
   * it was cancelled (Hito 20g, there is no `cancelledAt` column). */
  updatedAt: Date;
}

export interface CrmCustomerRecord {
  id: string;
  name: string;
  phoneNumber: string;
  email: string | null;
  createdAt: Date;
  /** Marketing consent (Hito 20f, A3). */
  marketingConsent: boolean;
  marketingConsentAt: Date | null;
  /** WhatsApp notices consent (WhatsApp fase 1); see `validation/whatsapp.rules.ts#hasWhatsAppConsent`. */
  whatsappOptInAt: Date | null;
  whatsappOptOutAt: Date | null;
  /** Set once an admin erased the customer's personal data (Hito 20f, A4). */
  anonymizedAt: Date | null;
}

// --- Output shapes ----------------------------------------------------------

export interface CrmNamedCount {
  id: string;
  name: string;
  count: number;
}

export interface CrmCustomerStats {
  bookingCounts: Record<BookingStatus, number> & { total: number };
  /** Number of `COMPLETED` bookings. */
  visitCount: number;
  firstVisitAt: Date | null;
  lastVisitAt: Date | null;
  /** Earliest `PENDING`/`CONFIRMED` booking starting at or after `now`. */
  nextBookingAt: Date | null;
  totalSpent: number;
  /** `null` with zero visits (never a misleading `0`). */
  averageTicket: number | null;
  /** Mean gap between distinct visit dates; `null` with fewer than 2. */
  averageDaysBetweenVisits: number | null;
  /** `CANCELLED / total`; `null` with zero bookings. */
  cancellationRate: number | null;
  /** `NO_SHOW` bookings in the trailing {@link NO_SHOW_WINDOW_DAYS}. */
  noShowCountLast12Months: number;
  /** `NO_SHOW / (COMPLETED + NO_SHOW)` over all time; `null` when both are 0. */
  noShowRate: number | null;
  /** "Poco fiable": {@link UNRELIABLE_NO_SHOW_THRESHOLD}+ no-shows in 12 months. */
  unreliable: boolean;
  /** Most booked `Service`/`Resource`, ignoring `CANCELLED` bookings. */
  topService: CrmNamedCount | null;
  topResource: CrmNamedCount | null;
  /** Days since the last visit, or since the customer was created if they
   * never had one — same anchor as Finanzas' churn alerts. */
  daysInactive: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function utcDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function topByCount(entries: { id: string; name: string }[]): CrmNamedCount | null {
  const counts = new Map<string, CrmNamedCount>();
  for (const e of entries) {
    const current = counts.get(e.id) ?? { id: e.id, name: e.name, count: 0 };
    current.count += 1;
    counts.set(e.id, current);
  }
  let best: CrmNamedCount | null = null;
  for (const c of counts.values()) {
    if (!best || c.count > best.count || (c.count === best.count && c.name.localeCompare(best.name) < 0)) {
      best = c;
    }
  }
  return best;
}

/**
 * Derives the per-customer KPIs of the CRM profile (`20a` §2.1) from that
 * customer's own bookings.
 *
 * @param customer The `User` the bookings belong to (for `createdAt`).
 * @param bookings ONLY this customer's bookings (any order).
 * @param now Reference instant.
 */
export function computeCustomerStats(
  customer: Pick<CrmCustomerRecord, "createdAt">,
  bookings: CrmBookingRecord[],
  now: Date,
): CrmCustomerStats {
  const bookingCounts = { PENDING: 0, CONFIRMED: 0, CANCELLED: 0, COMPLETED: 0, NO_SHOW: 0, total: bookings.length };
  for (const b of bookings) bookingCounts[b.status] += 1;

  const completed = bookings.filter((b) => b.status === "COMPLETED");
  const completedTimes = completed.map((b) => b.startTime.getTime());
  const firstVisitAt = completedTimes.length > 0 ? new Date(Math.min(...completedTimes)) : null;
  const lastVisitAt = completedTimes.length > 0 ? new Date(Math.max(...completedTimes)) : null;

  const upcoming = bookings
    .filter((b) => (b.status === "PENDING" || b.status === "CONFIRMED") && b.startTime >= now)
    .map((b) => b.startTime.getTime());
  const nextBookingAt = upcoming.length > 0 ? new Date(Math.min(...upcoming)) : null;

  const totalSpent = round2(completed.reduce((sum, b) => sum + b.price, 0));

  const visitDates = [...new Set(completed.map((b) => utcDateKey(b.startTime)))].sort();
  let averageDaysBetweenVisits: number | null = null;
  if (visitDates.length >= 2) {
    const first = Date.parse(visitDates[0]!);
    const last = Date.parse(visitDates[visitDates.length - 1]!);
    averageDaysBetweenVisits = round2((last - first) / MS_PER_DAY / (visitDates.length - 1));
  }

  const notCancelled = bookings.filter((b) => b.status !== "CANCELLED");
  const anchor = lastVisitAt ?? customer.createdAt;

  const noShowFrom = now.getTime() - NO_SHOW_WINDOW_DAYS * MS_PER_DAY;
  const noShowCountLast12Months = bookings.filter(
    (b) => b.status === "NO_SHOW" && b.startTime.getTime() >= noShowFrom && b.startTime < now,
  ).length;
  const attended = bookingCounts.COMPLETED + bookingCounts.NO_SHOW;

  return {
    bookingCounts,
    visitCount: completed.length,
    firstVisitAt,
    lastVisitAt,
    nextBookingAt,
    totalSpent,
    averageTicket: completed.length > 0 ? round2(totalSpent / completed.length) : null,
    averageDaysBetweenVisits,
    cancellationRate: bookings.length > 0 ? round2(bookingCounts.CANCELLED / bookings.length) : null,
    noShowCountLast12Months,
    noShowRate: attended > 0 ? round2(bookingCounts.NO_SHOW / attended) : null,
    unreliable: noShowCountLast12Months >= UNRELIABLE_NO_SHOW_THRESHOLD,
    topService: topByCount(notCancelled.map((b) => ({ id: b.serviceId, name: b.serviceName }))),
    topResource: topByCount(notCancelled.map((b) => ({ id: b.resourceId, name: b.resourceName }))),
    daysInactive: Math.max(0, Math.floor((now.getTime() - anchor.getTime()) / MS_PER_DAY)),
  };
}

/** Groups bookings by `userId` once, so callers never filter the whole
 * tenant list per customer (O(n) instead of O(n·m)). */
export function groupBookingsByUser(bookings: CrmBookingRecord[]): Map<string, CrmBookingRecord[]> {
  const map = new Map<string, CrmBookingRecord[]>();
  for (const b of bookings) {
    const list = map.get(b.userId);
    if (list) list.push(b);
    else map.set(b.userId, [b]);
  }
  return map;
}

/**
 * Returns the set of VIP `userId`s (`20a` §2.3): top
 * {@link VIP_TOP_FRACTION} (rounded up) by `COMPLETED` spend in the trailing
 * {@link VIP_WINDOW_DAYS}, among customers with >= {@link VIP_MIN_VISITS}
 * visits in that span. Empty when fewer than {@link VIP_MIN_POOL} customers
 * qualify.
 */
export function computeVipUserIds(bookingsByUser: Map<string, CrmBookingRecord[]>, now: Date): Set<string> {
  const from = new Date(now.getTime() - VIP_WINDOW_DAYS * MS_PER_DAY);
  const eligible: { userId: string; spent: number }[] = [];
  for (const [userId, list] of bookingsByUser) {
    const inWindow = list.filter((b) => b.status === "COMPLETED" && b.startTime >= from && b.startTime < now);
    if (inWindow.length >= VIP_MIN_VISITS) {
      eligible.push({ userId, spent: inWindow.reduce((s, b) => s + b.price, 0) });
    }
  }
  if (eligible.length < VIP_MIN_POOL) return new Set();
  eligible.sort((a, b) => b.spent - a.spent);
  const take = Math.ceil(eligible.length * VIP_TOP_FRACTION);
  return new Set(eligible.slice(0, take).map((e) => e.userId));
}

/**
 * Classifies one customer into exactly one segment (`20a` §2.3), first match
 * wins in {@link CRM_SEGMENTS} order. `stats` must come from
 * {@link computeCustomerStats} over the same `bookings` and `now`.
 *
 * - `lost` / `at_risk`: inactive for >= 3x / 2x the recurrence window (the
 *   Finanzas churn thresholds), unless they have an upcoming booking.
 * - `vip`: in the VIP set.
 * - `recurring`: visits on >= 2 distinct dates inside the window.
 * - `new`: first-ever visit inside the window.
 * - `occasional`: has visited, but none of the above.
 * - `no_visits`: never had a `COMPLETED` booking (and not yet inactive long
 *   enough to count as `at_risk`/`lost`).
 */
export function classifyCustomer(
  customerId: string,
  stats: CrmCustomerStats,
  bookings: CrmBookingRecord[],
  vipUserIds: Set<string>,
  now: Date,
  windowDays: number = DEFAULT_RECURRENCE_WINDOW_DAYS,
): CrmSegment {
  const hasUpcoming = stats.nextBookingAt !== null;

  if (!hasUpcoming) {
    if (stats.daysInactive >= windowDays * CHURN_RED_WINDOW_MULTIPLIER) return "lost";
    if (stats.daysInactive >= windowDays * CHURN_YELLOW_WINDOW_MULTIPLIER) return "at_risk";
  }
  if (vipUserIds.has(customerId)) return "vip";
  if (stats.visitCount === 0) return "no_visits";

  const from = new Date(now.getTime() - windowDays * MS_PER_DAY);
  const datesInWindow = new Set(
    bookings
      .filter((b) => b.status === "COMPLETED" && b.startTime >= from && b.startTime < now)
      .map((b) => utcDateKey(b.startTime)),
  );
  if (datesInWindow.size >= 2) return "recurring";
  if (stats.firstVisitAt && stats.firstVisitAt >= from && stats.firstVisitAt < now) return "new";
  return "occasional";
}

// --- Listing ----------------------------------------------------------------

export interface CrmListRow {
  id: string;
  name: string;
  phoneNumber: string;
  email: string | null;
  createdAt: Date;
  segment: CrmSegment;
  visitCount: number;
  lastVisitAt: Date | null;
  nextBookingAt: Date | null;
  totalSpent: number;
  /** Ids of the CRM tags assigned to this customer (Hito 20, parte B). */
  tagIds: string[];
  /** Hito 20f: "Poco fiable" flag, marketing consent and erasure marker. */
  unreliable: boolean;
  noShowCountLast12Months: number;
  marketingConsent: boolean;
  marketingConsentAt: Date | null;
  anonymized: boolean;
}

export interface CrmListQuery {
  search?: string;
  segment?: CrmSegment;
  tagId?: string;
  sort: CrmSortField;
  order: CrmSortOrder;
  page: number;
  pageSize: number;
}

export interface CrmListPage {
  items: CrmListRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Counts per segment over the WHOLE base (before search/segment filters),
   * so the filter chips always show the real size of each segment. */
  segmentCounts: Record<CrmSegment, number>;
}

/** Builds one listing row per customer (stats + segment + tag ids). */
export function buildCrmRows(
  customers: CrmCustomerRecord[],
  bookings: CrmBookingRecord[],
  now: Date,
  tagIdsByUser: Map<string, string[]> = new Map(),
): CrmListRow[] {
  const byUser = groupBookingsByUser(bookings);
  const vip = computeVipUserIds(byUser, now);
  return customers.map((c) => {
    const own = byUser.get(c.id) ?? [];
    const stats = computeCustomerStats(c, own, now);
    return {
      id: c.id,
      name: c.name,
      // An erased customer keeps a placeholder phone only to satisfy the
      // per-tenant unique index; it is never shown or searchable.
      phoneNumber: c.anonymizedAt ? "" : c.phoneNumber,
      email: c.email,
      createdAt: c.createdAt,
      segment: classifyCustomer(c.id, stats, own, vip, now),
      visitCount: stats.visitCount,
      lastVisitAt: stats.lastVisitAt,
      nextBookingAt: stats.nextBookingAt,
      totalSpent: stats.totalSpent,
      tagIds: tagIdsByUser.get(c.id) ?? [],
      unreliable: stats.unreliable,
      noShowCountLast12Months: stats.noShowCountLast12Months,
      marketingConsent: c.marketingConsent,
      marketingConsentAt: c.marketingConsentAt,
      anonymized: c.anonymizedAt !== null,
    };
  });
}

/** Lowercases and strips diacritics so "jose" matches "José". */
export function normalizeSearchText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Case/accent-insensitive match on name and email; phone matches on digits
 * only, so "600 123" finds "+34600123456". */
export function matchesSearch(row: Pick<CrmListRow, "name" | "phoneNumber" | "email">, search: string): boolean {
  const term = normalizeSearchText(search);
  if (term.length === 0) return true;
  if (normalizeSearchText(row.name).includes(term)) return true;
  if (row.email && normalizeSearchText(row.email).includes(term)) return true;
  const digits = term.replace(/\D/g, "");
  return digits.length > 0 && row.phoneNumber.replace(/\D/g, "").includes(digits);
}

function compareRows(a: CrmListRow, b: CrmListRow, sort: CrmSortField): number {
  switch (sort) {
    case "name":
      return a.name.localeCompare(b.name, "es");
    case "visitCount":
      return a.visitCount - b.visitCount;
    case "totalSpent":
      return a.totalSpent - b.totalSpent;
    case "createdAt":
      return a.createdAt.getTime() - b.createdAt.getTime();
    case "lastVisitAt":
      // Never-visited customers sort as "oldest".
      return (a.lastVisitAt?.getTime() ?? 0) - (b.lastVisitAt?.getTime() ?? 0);
  }
}

/** Filters and sorts (ties broken by name), without paginating — shared by
 * the paginated listing and the CSV export. */
export function filterAndSortCrmRows(rows: CrmListRow[], query: Omit<CrmListQuery, "page" | "pageSize">): CrmListRow[] {
  const filtered = rows.filter(
    (r) =>
      (query.segment === undefined || r.segment === query.segment) &&
      (query.tagId === undefined || r.tagIds.includes(query.tagId)) &&
      (query.search === undefined || matchesSearch(r, query.search)),
  );
  const direction = query.order === "asc" ? 1 : -1;
  return filtered.sort((a, b) => compareRows(a, b, query.sort) * direction || a.name.localeCompare(b.name, "es"));
}

/** Filters, sorts (stable, ties broken by name) and paginates the rows. A
 * page past the end returns an empty `items` with the real `total`. */
export function queryCrmRows(rows: CrmListRow[], query: CrmListQuery): CrmListPage {
  const segmentCounts = Object.fromEntries(CRM_SEGMENTS.map((s) => [s, 0])) as Record<CrmSegment, number>;
  for (const r of rows) segmentCounts[r.segment] += 1;

  const filtered = filterAndSortCrmRows(rows, query);
  const start = (query.page - 1) * query.pageSize;
  return {
    items: filtered.slice(start, start + query.pageSize),
    total: filtered.length,
    page: query.page,
    pageSize: query.pageSize,
    segmentCounts,
  };
}

export function isCrmSegment(value: string): value is CrmSegment {
  return (CRM_SEGMENTS as readonly string[]).includes(value);
}

export function isCrmSortField(value: string): value is CrmSortField {
  return (CRM_SORT_FIELDS as readonly string[]).includes(value);
}
