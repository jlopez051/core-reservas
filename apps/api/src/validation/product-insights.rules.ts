import { getLocalParts } from "./business-hours.rules";
import type { FinanceBookingRecord } from "./finance-analytics.rules";
import {
  OCCUPANCY_WINDOW_DAYS,
  computeRevenueTrend,
  previousLocalDays,
  resolveTimeZone,
  type RevenueTrend,
  type TenantCalendar,
} from "./finance-insights.rules";

/**
 * Pure calculation layer for products (Hito 23a,
 * `docs/hitos/23a_servicios_productos_propuesta.md`): the product list, the
 * product sheet and the "Productos" block of Finanzas. Same contract as the
 * other insight rules: plain data in, a `now: Date` the caller controls, no
 * Prisma, no HTTP.
 *
 * A sale counts as income from the moment it is recorded (`soldAt`): a
 * product sale has no "pending" state. Voided sales (`voidedAt`) never count
 * in any figure; they only appear in the history, marked.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Default window of the KPIs: same 28 full local days as the resource and service sheets. */
export const PRODUCT_WINDOW_DAYS = OCCUPANCY_WINDOW_DAYS;
/** Finanzas' product ranking looks back this far (same as the services matrix). */
export const PRODUCT_RANKING_WINDOW_DAYS = 90;
export const PRODUCT_TOP_CUSTOMERS_LIMIT = 5;
/** Rows of history sent to the sheet; the page paginates them locally. */
export const PRODUCT_HISTORY_LIMIT = 200;

/** Limits shared by the Zod schema and the service (defense in depth). */
export const PRODUCT_LIMITS = {
  name: 120,
  description: 2000,
  /** Units per sale. */
  quantity: 999,
} as const;

/** One sale of a product, with the names the screens display. */
export interface ProductSaleRecord {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  soldAt: Date;
  userId: string | null;
  /** `User.name`, `null` without customer. */
  userName: string | null;
  bookingId: string | null;
  /** Who recorded it (`displayName ?? email`), `null` if unknown. */
  operatorName: string | null;
  voidedAt: Date | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 10_000 : null;
}

/** `quantity × unitPrice`, rounded to cents. */
export function saleAmount(sale: Pick<ProductSaleRecord, "quantity" | "unitPrice">): number {
  return round2(sale.quantity * sale.unitPrice);
}

/** A sale that counts in the figures (not voided). */
export function isCountedSale(sale: Pick<ProductSaleRecord, "voidedAt">): boolean {
  return sale.voidedAt === null;
}

/**
 * `quantity` is a whole number of units between 1 and {@link PRODUCT_LIMITS}.quantity.
 */
export function isValidSaleQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= PRODUCT_LIMITS.quantity;
}

/** How far ahead of the server clock a `soldAt` may be (device clocks drift). */
export const SOLD_AT_CLOCK_TOLERANCE_MS = 5 * 60 * 1000;

/** A sale cannot be recorded in the future (a booking can; a sale already happened). */
export function isValidSoldAt(soldAt: Date, now: Date): boolean {
  return Number.isFinite(soldAt.getTime()) && soldAt.getTime() <= now.getTime() + SOLD_AT_CLOCK_TOLERANCE_MS;
}

// --- KPIs ------------------------------------------------------------------------

export interface ProductPeriodKpis {
  income: number;
  units: number;
  saleCount: number;
  /** Income per sale. */
  averageTicket: number | null;
  /** Distinct customers among the sales that have one. */
  uniqueCustomers: number;
}

export interface ProductKpis {
  windowDays: number;
  current: ProductPeriodKpis;
  previous: ProductPeriodKpis;
}

function periodKpis(sales: readonly ProductSaleRecord[], timeZone: string, reference: Date, windowDays: number): ProductPeriodKpis {
  const days = previousLocalDays(reference, timeZone, windowDays);
  let income = 0;
  let units = 0;
  let saleCount = 0;
  const customers = new Set<string>();
  for (const sale of sales) {
    if (!isCountedSale(sale) || !days.has(getLocalParts(sale.soldAt, timeZone).dateKey)) continue;
    income += saleAmount(sale);
    units += sale.quantity;
    saleCount += 1;
    if (sale.userId !== null) customers.add(sale.userId);
  }
  return {
    income: round2(income),
    units,
    saleCount,
    averageTicket: saleCount > 0 ? round2(income / saleCount) : null,
    uniqueCustomers: customers.size,
  };
}

/**
 * Sales figures over the last `windowDays` full local days and the
 * `windowDays` before (for the deltas). Pass the sales of one product for
 * its sheet, or every sale of the tenant for Finanzas.
 */
export function computeProductKpis(
  sales: readonly ProductSaleRecord[],
  calendar: TenantCalendar,
  now: Date,
  windowDays: number = PRODUCT_WINDOW_DAYS,
): ProductKpis {
  const timeZone = resolveTimeZone(calendar.timeZone);
  return {
    windowDays,
    current: periodKpis(sales, timeZone, now, windowDays),
    previous: periodKpis(sales, timeZone, new Date(now.getTime() - windowDays * MS_PER_DAY), windowDays),
  };
}

/**
 * `COMPLETED` booking income over the same two windows as
 * {@link computeProductKpis}, so Finanzas can show the weight of products in
 * the total income without mixing both series anywhere else.
 */
export function computeBookingIncomeWindows(
  bookings: readonly Pick<FinanceBookingRecord, "status" | "startTime" | "price">[],
  calendar: TenantCalendar,
  now: Date,
  windowDays: number = PRODUCT_WINDOW_DAYS,
): { current: number; previous: number } {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const sum = (reference: Date) => {
    const days = previousLocalDays(reference, timeZone, windowDays);
    let total = 0;
    for (const booking of bookings) {
      if (booking.status === "COMPLETED" && days.has(getLocalParts(booking.startTime, timeZone).dateKey)) total += booking.price;
    }
    return round2(total);
  };
  return { current: sum(now), previous: sum(new Date(now.getTime() - windowDays * MS_PER_DAY)) };
}

/** Monthly and weekly product income, same buckets as Finanzas F3. `bookingCount` counts sales. */
export function computeProductRevenueTrend(sales: readonly ProductSaleRecord[], calendar: TenantCalendar, now: Date): RevenueTrend {
  return computeRevenueTrend(
    sales.filter(isCountedSale).map((sale) => ({ status: "COMPLETED" as const, startTime: sale.soldAt, price: saleAmount(sale) })),
    calendar,
    now,
  );
}

// --- Ranking and list summaries ------------------------------------------------------------

export interface ProductRankingEntry {
  productId: string;
  productName: string;
  units: number;
  income: number;
  /** Share of the product income of the window. */
  share: number;
}

/**
 * Products by income over the last `windowDays` (trailing, from `now`),
 * highest first. Products without sales in the window are left out.
 */
export function computeProductRanking(
  sales: readonly ProductSaleRecord[],
  now: Date,
  windowDays: number = PRODUCT_RANKING_WINDOW_DAYS,
): { windowDays: number; entries: ProductRankingEntry[] } {
  const from = now.getTime() - windowDays * MS_PER_DAY;
  const byProduct = new Map<string, ProductRankingEntry>();
  let total = 0;
  for (const sale of sales) {
    const at = sale.soldAt.getTime();
    if (!isCountedSale(sale) || at < from || at > now.getTime()) continue;
    const amount = saleAmount(sale);
    total += amount;
    const entry = byProduct.get(sale.productId) ?? {
      productId: sale.productId,
      productName: sale.productName,
      units: 0,
      income: 0,
      share: 0,
    };
    entry.units += sale.quantity;
    entry.income = round2(entry.income + amount);
    byProduct.set(sale.productId, entry);
  }
  return {
    windowDays,
    entries: [...byProduct.values()]
      .map((entry) => ({ ...entry, share: ratio(entry.income, total) ?? 0 }))
      .sort((a, b) => b.income - a.income || b.units - a.units),
  };
}

export interface ProductSummary {
  productId: string;
  /** Units sold in the current local month (today included). */
  units: number;
  /** Income of the current local month (today included). */
  income: number;
  lastSoldAt: string | null;
}

/**
 * One row per product for the `/products` cards: units and income of the
 * current local month so far (a shop wants to see this morning's sales), and
 * the last sale ever.
 */
export function computeProductSummaries(
  sales: readonly ProductSaleRecord[],
  productIds: readonly string[],
  calendar: TenantCalendar,
  now: Date,
): ProductSummary[] {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const currentMonth = Math.floor(getLocalParts(now, timeZone).dateKey / 100);
  const byId = new Map<string, { units: number; income: number; last: number | null }>(
    productIds.map((id) => [id, { units: 0, income: 0, last: null }]),
  );
  for (const sale of sales) {
    const entry = byId.get(sale.productId);
    if (!entry || !isCountedSale(sale) || sale.soldAt.getTime() > now.getTime()) continue;
    const at = sale.soldAt.getTime();
    entry.last = entry.last === null ? at : Math.max(entry.last, at);
    if (Math.floor(getLocalParts(sale.soldAt, timeZone).dateKey / 100) === currentMonth) {
      entry.units += sale.quantity;
      entry.income = round2(entry.income + saleAmount(sale));
    }
  }
  return productIds.map((id) => {
    const entry = byId.get(id) ?? { units: 0, income: 0, last: null };
    return {
      productId: id,
      units: entry.units,
      income: entry.income,
      lastSoldAt: entry.last === null ? null : new Date(entry.last).toISOString(),
    };
  });
}

// --- Customers and history -------------------------------------------------------------

export interface ProductTopCustomer {
  userId: string;
  name: string;
  units: number;
  income: number;
  lastPurchaseAt: string;
}

/** Customers who bought the most of these sales (all time, by income). Anonymous sales are left out. */
export function computeProductTopCustomers(
  sales: readonly ProductSaleRecord[],
  limit: number = PRODUCT_TOP_CUSTOMERS_LIMIT,
): ProductTopCustomer[] {
  const byUser = new Map<string, { name: string; units: number; income: number; last: number }>();
  for (const sale of sales) {
    if (!isCountedSale(sale) || sale.userId === null) continue;
    const entry = byUser.get(sale.userId) ?? { name: sale.userName ?? "", units: 0, income: 0, last: 0 };
    entry.units += sale.quantity;
    entry.income = round2(entry.income + saleAmount(sale));
    entry.last = Math.max(entry.last, sale.soldAt.getTime());
    byUser.set(sale.userId, entry);
  }
  return [...byUser.entries()]
    .map(([userId, entry]) => ({
      userId,
      name: entry.name,
      units: entry.units,
      income: entry.income,
      lastPurchaseAt: new Date(entry.last).toISOString(),
    }))
    .sort((a, b) => b.income - a.income || b.units - a.units)
    .slice(0, limit);
}

export interface ProductSaleEntry {
  saleId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  soldAt: string;
  userId: string | null;
  customerName: string | null;
  bookingId: string | null;
  operatorName: string | null;
  voidedAt: string | null;
}

export function toSaleEntry(sale: ProductSaleRecord): ProductSaleEntry {
  return {
    saleId: sale.id,
    productId: sale.productId,
    productName: sale.productName,
    quantity: sale.quantity,
    unitPrice: sale.unitPrice,
    amount: saleAmount(sale),
    soldAt: sale.soldAt.toISOString(),
    userId: sale.userId,
    customerName: sale.userName,
    bookingId: sale.bookingId,
    operatorName: sale.operatorName,
    voidedAt: sale.voidedAt === null ? null : sale.voidedAt.toISOString(),
  };
}

/** Most recent sales first (voided included, marked), capped at `limit`. */
export function computeProductSaleHistory(
  sales: readonly ProductSaleRecord[],
  limit: number = PRODUCT_HISTORY_LIMIT,
): { entries: ProductSaleEntry[]; truncated: boolean } {
  const sorted = [...sales].sort((a, b) => b.soldAt.getTime() - a.soldAt.getTime());
  return { entries: sorted.slice(0, limit).map(toSaleEntry), truncated: sorted.length > limit };
}
