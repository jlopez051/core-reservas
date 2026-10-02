import { financeAnalyticsRepository } from "../repositories/finance-analytics.repository";
import { resourceInsightsRepository } from "../repositories/resource-insights.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { NotFoundError } from "../errors/domain-error";
import { resourceService } from "./resource.service";
import type { TenantCalendar } from "../validation/finance-insights.rules";
import {
  computeResourceFreeSlots,
  computeResourceHistory,
  computeResourceKpis,
  computeResourceServiceMix,
  computeResourceSummaries,
  computeResourceTopCustomers,
  computeResourceUpcoming,
  type ResourceAgendaEntry,
  type ResourceDayAvailability,
  type ResourceKpis,
  type ResourceServiceMix,
  type ResourceSummary,
  type ResourceTopCustomer,
} from "../validation/resource-insights.rules";

/** `GET /api/resources/:id/insights`: everything the resource sheet shows. */
export interface ResourceInsightsDto {
  currencyCode: string;
  timeZone: string;
  generatedAt: string;
  resource: { id: string; name: string; isActive: boolean; createdAt: string };
  kpis: ResourceKpis;
  serviceMix: ResourceServiceMix;
  topCustomers: ResourceTopCustomer[];
  upcoming: ResourceAgendaEntry[];
  freeSlots: ResourceDayAvailability[];
  history: { entries: ResourceAgendaEntry[]; truncated: boolean };
}

/** `GET /api/resources/insights`: one row per active resource for `/resources`. */
export interface ResourceSummariesDto {
  currencyCode: string;
  timeZone: string;
  windowDays: number;
  occupancyStatus: ResourceKpis["occupancyStatus"];
  resources: ResourceSummary[];
}

async function loadTenantCalendar(tenantId: string): Promise<{ currencyCode: string; calendar: TenantCalendar }> {
  const tenant = await tenantRepository.findById(tenantId);
  if (!tenant) {
    throw new NotFoundError(`Tenant '${tenantId}' not found.`);
  }
  return { currencyCode: tenant.currencyCode, calendar: { timeZone: tenant.timezone, businessHours: tenant.businessHours } };
}

/**
 * Business logic of the resource sheet (Hito 21b). Framework-agnostic: loads
 * tenant-scoped rows and hands them to the pure rules in
 * `validation/resource-insights.rules.ts`. `tenantId` is always the
 * authenticated Operator's own tenant; a resource of another tenant is a
 * `404` (via `resourceService.getResourceById`), never a leak.
 */
export const resourceInsightsService = {
  /**
   * @param tenantId - From `req.auth`.
   * @param resourceId - Path param; must belong to `tenantId`.
   * @returns KPIs (4 weeks vs previous 4), services mix, top customers,
   *   upcoming bookings, free slots for 7 days and the recent history.
   * @throws NotFoundError when the resource is not the tenant's.
   */
  async getResourceInsights(tenantId: string, resourceId: string): Promise<ResourceInsightsDto> {
    const resource = await resourceService.getResourceById(tenantId, resourceId);
    const [{ currencyCode, calendar }, bookings] = await Promise.all([
      loadTenantCalendar(tenantId),
      resourceInsightsRepository.findBookingsOfResource(tenantId, resourceId),
    ]);
    const now = new Date();

    return {
      currencyCode,
      timeZone: calendar.timeZone,
      generatedAt: now.toISOString(),
      resource: {
        id: resource.id,
        name: resource.name,
        isActive: resource.isActive,
        createdAt: resource.createdAt.toISOString(),
      },
      kpis: computeResourceKpis(bookings, { id: resource.id, name: resource.name }, calendar, now),
      serviceMix: computeResourceServiceMix(bookings, now),
      topCustomers: computeResourceTopCustomers(bookings),
      upcoming: computeResourceUpcoming(bookings, now),
      freeSlots: computeResourceFreeSlots(bookings, calendar, now),
      history: computeResourceHistory(bookings),
    };
  },

  /** Occupancy, income and next booking of every active resource. */
  async getResourceSummaries(tenantId: string): Promise<ResourceSummariesDto> {
    const [{ currencyCode, calendar }, bookings, activeResources] = await Promise.all([
      loadTenantCalendar(tenantId),
      financeAnalyticsRepository.findBookingRecords(tenantId),
      financeAnalyticsRepository.findActiveResources(tenantId),
    ]);
    const summary = computeResourceSummaries(bookings, activeResources, calendar, new Date());
    return { currencyCode, timeZone: calendar.timeZone, ...summary };
  },
};
