import type { BookingStatus } from "@prisma/client";
import { prisma } from "./prisma-client";
import { resolveBookingPrice } from "../validation/finance-analytics.rules";
import type { ResourceBookingRecord } from "../validation/resource-insights.rules";

/**
 * Read-only data access for the per-resource sheet (Hito 21b). Only module
 * of that feature that imports Prisma. The `/resources` table reuses
 * `finance-analytics.repository.ts` as-is (same rows as the Finanzas F1).
 *
 * Every booking of ONE resource, with the service and customer names the
 * sheet shows. Same "no pagination, SMB volume" tradeoff as
 * `finance-analytics.repository.ts#findBookingRecords`, scoped to a single
 * resource. `price` follows the same rule (`priceAtBooking ?? service.price`).
 */
export const resourceInsightsRepository = {
  async findBookingsOfResource(tenantId: string, resourceId: string): Promise<ResourceBookingRecord[]> {
    const rows = await prisma.booking.findMany({
      where: { tenantId, resourceId },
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
      userName: row.user.name,
      contactName: row.contactName,
    }));
  },
};
