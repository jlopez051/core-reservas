import type { FinanceRevenueTrend } from "./finance";

/**
 * Hito 23a: products the business sells and their sales. Hand-written DTOs
 * mirroring `apps/api` (same convention as `types/service.ts`). `price` of a
 * raw `Product` row is a Prisma `Decimal`, so it arrives as a STRING; every
 * insight DTO already converts amounts to numbers.
 */
export interface ProductDto {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/products` / `PATCH /api/products/:id`. */
export interface ProductPayload {
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
}

/** Body of `POST /api/products/:id/sales`. The server sets the unit price. */
export interface ProductSalePayload {
  quantity: number;
  soldAt?: string;
  userId?: string | null;
  bookingId?: string | null;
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

export interface ProductSummary {
  productId: string;
  /** Current local month, today included. */
  units: number;
  income: number;
  lastSoldAt: string | null;
}

/** `GET /api/products/insights`. */
export interface ProductSummariesDto {
  currencyCode: string;
  products: ProductSummary[];
}

export interface ProductPeriodKpis {
  income: number;
  units: number;
  saleCount: number;
  averageTicket: number | null;
  uniqueCustomers: number;
}

export interface ProductKpis {
  windowDays: number;
  current: ProductPeriodKpis;
  previous: ProductPeriodKpis;
}

export interface ProductTopCustomer {
  userId: string;
  name: string;
  units: number;
  income: number;
  lastPurchaseAt: string;
}

/** `GET /api/products/:id/insights`. `revenueTrend.*.bookingCount` counts SALES. */
export interface ProductInsightsDto {
  currencyCode: string;
  timeZone: string;
  generatedAt: string;
  product: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    imageUrl: string | null;
    isActive: boolean;
    createdAt: string;
  };
  kpis: ProductKpis;
  revenueTrend: FinanceRevenueTrend;
  topCustomers: ProductTopCustomer[];
  history: { entries: ProductSaleEntry[]; truncated: boolean };
}

export interface ProductRankingEntry {
  productId: string;
  productName: string;
  units: number;
  income: number;
  share: number;
}

/** `FinanceAnalyticsDto.products` (Hito 23a). */
export interface FinanceProducts {
  kpis: ProductKpis;
  bookingIncome: { current: number; previous: number };
  ranking: { windowDays: number; entries: ProductRankingEntry[] };
  revenueTrend: FinanceRevenueTrend;
}
