import type { BookingStatus } from "@prisma/client";
import { prisma } from "./prisma-client";
import { resolveBookingPrice } from "../validation/finance-analytics.rules";
import type { ServiceBookingRecord } from "../validation/service-insights.rules";

/**
 * Read-only data access for the per-service sheet (Hito 23a). Only module of
 * that feature that imports Prisma.
 *
 * Every booking of the TENANT (not only of one service): the sheet needs the
 * tenant's total income for `incomeShare`. Same "no pagination, SMB volume"
 * tradeoff as `finance-analytics.repository.ts#findBookingRecords`. `price`
 * follows the same rule (`priceAtBooking ?? service.price`).
 */
export const serviceInsightsRepository = {
  async findBookingsOfTenant(tenantId: string): Promise<ServiceBookingRecord[]> {
    const rows = await prisma.booking.findMany({
      where: { tenantId },
      select: {
        id: true,
        serviceId: true,
        userId: true,
        resourceId: true,
        status: true,
        startTime: true,
        endTime: true,
        createdAt: true,
        priceAtBooking: true,
        contactName: true,
        service: { select: { name: true, price: true } },
        resource: { select: { name: true } },
        user: { select: { name: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      serviceId: row.serviceId,
      userId: row.userId,
      resourceId: row.resourceId,
      status: row.status as BookingStatus,
      startTime: row.startTime,
      endTime: row.endTime,
      createdAt: row.createdAt,
      price: resolveBookingPrice(
        row.priceAtBooking === null ? null : Number(row.priceAtBooking),
        Number(row.service.price),
      ),
      serviceName: row.service.name,
      resourceName: row.resource.name,
      userName: row.user.name,
      contactName: row.contactName,
    }));
  },
};
