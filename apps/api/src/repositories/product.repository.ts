import type { Prisma, Product } from "@prisma/client";
import { prisma } from "./prisma-client";
import type { ProductSaleRecord } from "../validation/product-insights.rules";
import type { ProductSaleExportRow } from "../validation/finance-insights.rules";

export type ProductCreateData = Omit<Prisma.ProductUncheckedCreateInput, "sales">;
export type ProductUpdateData = Omit<Prisma.ProductUncheckedUpdateInput, "sales">;

export interface ProductSaleCreateData {
  tenantId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  soldAt: Date;
  userId: string | null;
  bookingId: string | null;
  operatorId: string;
}

const SALE_SELECT = {
  id: true,
  productId: true,
  quantity: true,
  unitPrice: true,
  soldAt: true,
  userId: true,
  bookingId: true,
  voidedAt: true,
  product: { select: { name: true } },
  user: { select: { name: true } },
  operator: { select: { displayName: true, email: true } },
} satisfies Prisma.ProductSaleSelect;

type SaleRow = Prisma.ProductSaleGetPayload<{ select: typeof SALE_SELECT }>;

function toSaleRecord(row: SaleRow): ProductSaleRecord {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.product.name,
    quantity: row.quantity,
    unitPrice: Number(row.unitPrice),
    soldAt: row.soldAt,
    userId: row.userId,
    userName: row.user?.name ?? null,
    bookingId: row.bookingId,
    operatorName: row.operator ? (row.operator.displayName ?? row.operator.email) : null,
    voidedAt: row.voidedAt,
  };
}

/**
 * Data access for `Product` and `ProductSale` (Hito 23a). The only module of
 * the products feature that imports Prisma. Every query is scoped by
 * `tenantId` here, not only in the service: a product or sale id of another
 * tenant simply is not found. `Decimal` becomes `number` at this boundary,
 * same as `finance-analytics.repository.ts` (display aggregate, not a ledger).
 */
export const productRepository = {
  create(data: ProductCreateData): Promise<Product> {
    return prisma.product.create({ data });
  },

  findOwn(tenantId: string, id: string): Promise<Product | null> {
    return prisma.product.findFirst({ where: { id, tenantId } });
  },

  /** Active products of the tenant, by name. */
  findActive(tenantId: string): Promise<Product[]> {
    return prisma.product.findMany({ where: { tenantId, isActive: true }, orderBy: { name: "asc" } });
  },

  /** Updates a product of the tenant; `null` if it is not the tenant's. */
  async updateOwn(tenantId: string, id: string, data: ProductUpdateData): Promise<Product | null> {
    const { count } = await prisma.product.updateMany({ where: { id, tenantId }, data });
    return count === 0 ? null : prisma.product.findUnique({ where: { id } });
  },

  createSale(data: ProductSaleCreateData): Promise<ProductSaleRecord> {
    return prisma.productSale.create({ data, select: SALE_SELECT }).then(toSaleRecord);
  },

  /** Every sale of the tenant (optionally of one product), voided included. Same "SMB volume, no pagination" tradeoff as Finanzas. */
  async findSales(tenantId: string, productId?: string): Promise<ProductSaleRecord[]> {
    const rows = await prisma.productSale.findMany({
      where: { tenantId, ...(productId !== undefined ? { productId } : {}) },
      select: SALE_SELECT,
    });
    return rows.map(toSaleRecord);
  },

  /**
   * Marks a sale of the tenant as voided, only if it is not already
   * (compare-and-swap). `null` when the sale is not the tenant's or was
   * already voided.
   */
  async voidSale(tenantId: string, saleId: string, at: Date): Promise<ProductSaleRecord | null> {
    const { count } = await prisma.productSale.updateMany({
      where: { id: saleId, tenantId, voidedAt: null },
      data: { voidedAt: at },
    });
    if (count === 0) return null;
    const row = await prisma.productSale.findUnique({ where: { id: saleId }, select: SALE_SELECT });
    return row === null ? null : toSaleRecord(row);
  },

  findSaleOwn(tenantId: string, saleId: string): Promise<{ id: string; voidedAt: Date | null } | null> {
    return prisma.productSale.findFirst({ where: { id: saleId, tenantId }, select: { id: true, voidedAt: true } });
  },

  /** Rows for the accountant CSV with `soldAt` in `[from, to)`. No customer field. */
  async findExportRows(tenantId: string, from: Date, to: Date): Promise<ProductSaleExportRow[]> {
    const rows = await prisma.productSale.findMany({
      where: { tenantId, soldAt: { gte: from, lt: to } },
      select: { soldAt: true, quantity: true, unitPrice: true, voidedAt: true, product: { select: { name: true } } },
    });
    return rows.map((row) => ({
      soldAt: row.soldAt,
      productName: row.product.name,
      quantity: row.quantity,
      amount: Math.round(row.quantity * Number(row.unitPrice) * 100) / 100,
      voided: row.voidedAt !== null,
    }));
  },
};
