import type { BookingStatus } from "./booking";
import type { FinanceOccupancyByWeekday, FinanceWeekday } from "./finance";

/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH/DELETE
 * /api/resources` returns (mirrors `prisma/schema.prisma#Resource`).
 * Deliberately NOT importing `@prisma/client`'s `Resource` type into
 * `apps/web` — same convention `lib/api-server.ts#TenantBrandingInfo`
 * already established in Hito 6.
 */
export interface ResourceDto {
  id: string;
  tenantId: string;
  name: string;
  isActive: boolean;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
  /** Hito 21c: a member of staff or a room/equipment. */
  kind: ResourceKind;
  /** Hito 21c: own weekly hours; `null` = the business hours. */
  workingHours: WeeklyHoursDto | null;
  /** Hito 21c: services it offers; `[]` = every service. */
  serviceIds: string[];
}

// --- Hito 21c: availability of a resource --------------------------------------

export type ResourceKind = "PERSON" | "SPACE";

/** One day's window, `"HH:mm"` on the tenant's clock. */
export interface WeeklyHoursWindow {
  open: string;
  close: string;
}

/** Same shape as `Tenant.businessHours`: a day absent or `null` is closed. */
export type WeeklyHoursDto = Partial<Record<FinanceWeekday, WeeklyHoursWindow | null>>;

/** `GET /api/resources/:id/time-off` element. */
export interface ResourceTimeOffDto {
  id: string;
  tenantId: string;
  resourceId: string;
  startTime: string;
  endTime: string;
  reason: string | null;
  createdAt: string;
}

/** `POST /api/resources/:id/time-off` response. */
export interface CreatedTimeOffDto {
  timeOff: ResourceTimeOffDto;
  /** Pending/confirmed bookings already inside the period (kept, not cancelled). */
  overlappingBookingCount: number;
}

// --- Hito 21b: resource sheet (`GET /api/resources/:id/insights`) ------------
// Mirrors `apps/api/src/services/resource-insights.service.ts#ResourceInsightsDto`
// and the rule types it embeds (`validation/resource-insights.rules.ts`).


export type ResourceOccupancyStatus = "ok" | "no_business_hours" | "no_resources";

export interface ResourcePeriodKpis {
  occupancyRate: number | null;
  bookedHours: number;
  income: number;
  completedCount: number;
  averageTicket: number | null;
  noShowRate: number | null;
  uniqueCustomers: number;
  returningCustomerRate: number | null;
}

export interface ResourceKpis {
  windowDays: number;
  occupancyStatus: ResourceOccupancyStatus;
  current: ResourcePeriodKpis;
  previous: ResourcePeriodKpis;
  byWeekday: FinanceOccupancyByWeekday[];
}

export interface ResourceServiceMixEntry {
  serviceId: string;
  serviceName: string;
  bookingCount: number;
  share: number;
  income: number;
}

export interface ResourceTopCustomer {
  userId: string;
  name: string;
  visitCount: number;
  income: number;
  lastVisitAt: string;
}

export interface ResourceAgendaEntry {
  bookingId: string;
  userId: string;
  customerName: string;
  serviceName: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  price: number;
}

export interface ResourceDayAvailability {
  /** `YYYY-MM-DD`, local to the tenant. */
  date: string;
  weekday: FinanceWeekday;
  isOpen: boolean;
  openMinutes: number;
  freeMinutes: number;
  slots: { startTime: string; endTime: string }[];
}

export interface ResourceInsightsDto {
  currencyCode: string;
  timeZone: string;
  generatedAt: string;
  resource: {
    id: string;
    name: string;
    isActive: boolean;
    createdAt: string;
    kind: ResourceKind;
    workingHours: WeeklyHoursDto | null;
    serviceIds: string[];
  };
  /** Hito 21c: time off ending in the future, earliest first. */
  upcomingTimeOff: { id: string; startTime: string; endTime: string; reason: string | null }[];
  kpis: ResourceKpis;
  serviceMix: { windowDays: number; entries: ResourceServiceMixEntry[] };
  topCustomers: ResourceTopCustomer[];
  upcoming: ResourceAgendaEntry[];
  freeSlots: ResourceDayAvailability[];
  history: { entries: ResourceAgendaEntry[]; truncated: boolean };
}

/** `GET /api/resources/insights`: one row per active resource. */
export interface ResourceSummary {
  resourceId: string;
  occupancyRate: number | null;
  income: number;
  nextBookingAt: string | null;
  upcomingCount: number;
}

export interface ResourceSummariesDto {
  currencyCode: string;
  timeZone: string;
  windowDays: number;
  occupancyStatus: ResourceOccupancyStatus;
  resources: ResourceSummary[];
}
