import { serviceInsightsRepository } from "../repositories/service-insights.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { NotFoundError } from "../errors/domain-error";
import { serviceService } from "./service.service";
import type { RevenueTrend, TenantCalendar } from "../validation/finance-insights.rules";
import type { ResourceTopCustomer } from "../validation/resource-insights.rules";
import {
  computeServiceHistory,
  computeServiceKpis,
  computeServiceResourceMix,
  computeServiceRevenueTrend,
  computeServiceTopCustomers,
  computeServiceUpcoming,
  type ServiceAgendaEntry,
  type ServiceKpis,
  type ServiceResourceMix,
} from "../validation/service-insights.rules";

/** `GET /api/services/:id/insights`: everything the service sheet shows. */
export interface ServiceInsightsDto {
  currencyCode: string;
  timeZone: string;
  generatedAt: string;
  service: {
    id: string;
    name: string;
    durationMin: number;
    /** Current price as a plain number. */
    price: number;
    /** Hito 23a. */
    description: string | null;
    imageUrl: string | null;
    isActive: boolean;
    createdAt: string;
  };
  kpis: ServiceKpis;
  revenueTrend: RevenueTrend;
  resourceMix: ServiceResourceMix;
  topCustomers: ResourceTopCustomer[];
  upcoming: ServiceAgendaEntry[];
  history: { entries: ServiceAgendaEntry[]; truncated: boolean };
}

/**
 * Business logic of the service sheet (Hito 23a). Framework-agnostic: loads
 * tenant-scoped rows and hands them to the pure rules in
 * `validation/service-insights.rules.ts`. `tenantId` is always the
 * authenticated Operator's own tenant; a service of another tenant is a
 * `404` (via `serviceService.getServiceById`), never a leak.
 */
export const serviceInsightsService = {
  /**
   * @param tenantId - From `req.auth`.
   * @param serviceId - Path param; must belong to `tenantId`.
   * @returns KPIs (4 weeks vs previous 4), income trend, who delivers it, top
   *   customers, upcoming bookings (14 days) and the recent history.
   * @throws NotFoundError when the service is not the tenant's.
   */
  async getServiceInsights(tenantId: string, serviceId: string): Promise<ServiceInsightsDto> {
    const service = await serviceService.getServiceById(tenantId, serviceId);
    const [tenant, bookings] = await Promise.all([
      tenantRepository.findById(tenantId),
      serviceInsightsRepository.findBookingsOfTenant(tenantId),
    ]);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${tenantId}' not found.`);
    }
    const now = new Date();
    const calendar: TenantCalendar = { timeZone: tenant.timezone, businessHours: tenant.businessHours };
    const own = bookings.filter((booking) => booking.serviceId === service.id);

    return {
      currencyCode: tenant.currencyCode,
      timeZone: calendar.timeZone,
      generatedAt: now.toISOString(),
      service: {
        id: service.id,
        name: service.name,
        durationMin: service.durationMin,
        price: Number(service.price),
        description: service.description,
        imageUrl: service.imageUrl,
        isActive: service.isActive,
        createdAt: service.createdAt.toISOString(),
      },
      kpis: computeServiceKpis(bookings, service.id, calendar, now),
      revenueTrend: computeServiceRevenueTrend(own, calendar, now),
      resourceMix: computeServiceResourceMix(own, now),
      topCustomers: computeServiceTopCustomers(own),
      upcoming: computeServiceUpcoming(own, now),
      history: computeServiceHistory(own),
    };
  },
};
