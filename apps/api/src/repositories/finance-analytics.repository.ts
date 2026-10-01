import type { BookingStatus } from "@prisma/client";
import { prisma } from "./prisma-client";
import {
  resolveBookingPrice,
  type FinanceActiveService,
  type FinanceBookingRecord,
  type FinanceCustomerRecord,
} from "../validation/finance-analytics.rules";
import type { FinanceExportRow, FinanceResourceRecord } from "../validation/finance-insights.rules";

/**
 * Read-only data access for the "Finanzas" panel (Hito 17b). This is the
 * only module allowed to import `@prisma/client` for finance analytics —
 * `services/finance-analytics.service.ts` depends on this module, never on
 * Prisma directly (see `src/repositories/README.md`).
 *
 * Deliberately does NOT reuse `booking.repository.ts#findMany` (that method
 * has no date-window support and always includes the `Tenant`-wide list —
 * fine for the dashboard's Agenda, wasteful here where every metric needs
 * its own slice) or `service.repository.ts`/`user.repository.ts`: those ARE
 * reused as-is (read-only) below, per the task's file-ownership rule ("no
 * toques las rutas de tenant/booking existentes salvo para leer" — this
 * reuses their REPOSITORY layer, never their routes/controllers/services).
 *
 * `findBookingRecords` fetches EVERY `Booking` row of the tenant, once, and
 * hands it to the pure calculators in `validation/finance-analytics.rules.ts`,
 * which slice it into whatever date windows each metric needs in plain JS.
 * Same "no pagination anywhere in this monorepo" precedent as
 * `booking.repository.ts#findMany`/`GET /api/bookings` (see
 * `apps/api/CLAUDE.md`) — acceptable for an SMB tenant's booking volume,
 * explicitly flagged as a scaling limitation in
 * `docs/hitos/17c_finanzas_panel.md`, "Pendientes" (a large, long-lived
 * tenant would eventually need date-scoped Prisma queries per metric
 * instead of one full-table fetch).
 *
 * `price` is `priceAtBooking` when set (Hito 20c), else the service's
 * current price, converted from Prisma's `Decimal` to a plain `number` HERE,
 * once, at the repository boundary — same pattern already established by
 * `apps/web/lib/booking-lookups.ts` (`Number(service.price)`) for the
 * client-side dashboard KPIs. This is a display aggregate, not a payments
 * ledger, so float precision is an accepted tradeoff (see `16d` §1's own
 * "unidad de precio" honesty framing).
 */
export const financeAnalyticsRepository = {
  async findBookingRecords(tenantId: string): Promise<FinanceBookingRecord[]> {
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
        service: { select: { price: true } },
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
    }));
  },

  async findCustomerRecords(tenantId: string): Promise<FinanceCustomerRecord[]> {
    const rows = await prisma.user.findMany({
      where: { tenantId },
      select: { id: true, name: true, createdAt: true },
    });
    return rows;
  },

  async findActiveServices(tenantId: string): Promise<FinanceActiveService[]> {
    const rows = await prisma.service.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
    });
    return rows;
  },

  async findActiveResources(tenantId: string): Promise<FinanceResourceRecord[]> {
    return prisma.resource.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  },

  /**
   * Rows for the accountant CSV (Hito 20b, F10), with a start time inside
   * `[from, to)`. The caller widens the UTC bounds by a day on each side and
   * the pure `buildBookingsCsv` trims to the exact local dates. Selects no
   * customer field on purpose: the export carries no personal data.
   */
  async findExportRows(tenantId: string, from: Date, to: Date): Promise<FinanceExportRow[]> {
    const rows = await prisma.booking.findMany({
      where: { tenantId, startTime: { gte: from, lt: to } },
      select: {
        startTime: true,
        status: true,
        priceAtBooking: true,
        service: { select: { name: true, price: true } },
        resource: { select: { name: true } },
      },
    });
    return rows.map((row) => ({
      startTime: row.startTime,
      status: row.status as BookingStatus,
      serviceName: row.service.name,
      resourceName: row.resource.name,
      price: resolveBookingPrice(
        row.priceAtBooking === null ? null : Number(row.priceAtBooking),
        Number(row.service.price),
      ),
    }));
  },
};
