import type { BookingStatus } from "./booking";
import type { FinanceRevenueTrend } from "./finance";
import type { ResourceTopCustomer } from "./resource";

/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH/DELETE
 * /api/services` returns (mirrors `prisma/schema.prisma#Service`).
 * Deliberately NOT importing `@prisma/client`'s `Service` type into
 * `apps/web` — same convention `lib/api-server.ts#TenantBrandingInfo`
 * already established in Hito 6.
 *
 * IMPORTANT: `price` is a Postgres `Decimal` column
 * (`prisma/schema.prisma#Service.price`). Prisma's `Decimal` class
 * implements `toJSON()` returning a STRING, so `res.json()` on the
 * backend serializes it as a JSON string, never a JSON number — this
 * type reflects that (`price: string`), not `number`. The
 * Resources/Services forms parse it to a `number` for editing and send a
 * `number` back on submit (the Zod schema on both sides —
 * `apps/api/src/schemas/service.schema.ts` and this app's mirrored form
 * schema — expects `z.number()`).
 */
export interface ServiceDto {
  id: string;
  tenantId: string;
  name: string;
  durationMin: number;
  price: string;
  /** Hito 23a: optional text and https photo shown on the service sheet. */
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
}

/** Figures of one service over one period (Hito 23a, `GET /api/services/:id/insights`). */
export interface ServicePeriodKpis {
  income: number;
  completedCount: number;
  averageTicket: number | null;
  /** Share of the tenant's completed income that came from this service. */
  incomeShare: number | null;
  noShowRate: number | null;
  cancellationRate: number | null;
  uniqueCustomers: number;
  returningCustomerRate: number | null;
}

export interface ServiceResourceMixEntry {
  resourceId: string;
  resourceName: string;
  bookingCount: number;
  share: number;
  income: number;
}

export interface ServiceAgendaEntry {
  bookingId: string;
  userId: string;
  customerName: string;
  resourceName: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  price: number;
}

/** `GET /api/services/:id/insights` (Hito 23a): everything the service sheet shows. */
export interface ServiceInsightsDto {
  currencyCode: string;
  timeZone: string;
  generatedAt: string;
  service: {
    id: string;
    name: string;
    durationMin: number;
    price: number;
    description: string | null;
    imageUrl: string | null;
    isActive: boolean;
    createdAt: string;
  };
  kpis: { windowDays: number; current: ServicePeriodKpis; previous: ServicePeriodKpis };
  revenueTrend: FinanceRevenueTrend;
  resourceMix: { windowDays: number; entries: ServiceResourceMixEntry[] };
  topCustomers: ResourceTopCustomer[];
  upcoming: ServiceAgendaEntry[];
  history: { entries: ServiceAgendaEntry[]; truncated: boolean };
}
