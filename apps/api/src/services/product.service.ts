import type { Product } from "@prisma/client";
import { productRepository, type ProductUpdateData } from "../repositories/product.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { userRepository } from "../repositories/user.repository";
import { bookingRepository } from "../repositories/booking.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import { isNonBlankName, isNonNegativePrice } from "../validation/service.rules";
import {
  computeProductKpis,
  computeProductRevenueTrend,
  computeProductSaleHistory,
  computeProductSummaries,
  computeProductTopCustomers,
  isValidSaleQuantity,
  isValidSoldAt,
  toSaleEntry,
  type ProductKpis,
  type ProductSaleEntry,
  type ProductSummary,
  type ProductTopCustomer,
} from "../validation/product-insights.rules";
import type { RevenueTrend, TenantCalendar } from "../validation/finance-insights.rules";
import type { CreateProductInput, CreateProductSaleInput, UpdateProductInput } from "../schemas/product.schema";

/** `GET /api/products/insights`: figures for each card of `/products`. */
export interface ProductSummariesDto {
  currencyCode: string;
  products: ProductSummary[];
}

/** `GET /api/products/:id/insights`: everything the product sheet shows. */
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
  revenueTrend: RevenueTrend;
  topCustomers: ProductTopCustomer[];
  history: { entries: ProductSaleEntry[]; truncated: boolean };
}

async function loadTenant(tenantId: string): Promise<{ currencyCode: string; calendar: TenantCalendar }> {
  const tenant = await tenantRepository.findById(tenantId);
  if (!tenant) {
    throw new NotFoundError(`Tenant '${tenantId}' not found.`);
  }
  return { currencyCode: tenant.currencyCode, calendar: { timeZone: tenant.timezone, businessHours: tenant.businessHours } };
}

async function findOwnProductOrThrow(tenantId: string, id: string): Promise<Product> {
  const product = await productRepository.findOwn(tenantId, id);
  if (!product) {
    throw new NotFoundError(`Product '${id}' not found.`);
  }
  return product;
}

function assertValidProductFields(input: CreateProductInput | UpdateProductInput): void {
  if (input.name !== undefined && !isNonBlankName(input.name)) {
    throw new ValidationError("name must not be blank.");
  }
  if (input.price !== undefined && !isNonNegativePrice(input.price)) {
    throw new ValidationError("price must be >= 0.");
  }
}

/**
 * Business logic of products and their sales (Hito 23a). Framework-agnostic.
 * `tenantId` always comes from the authenticated Operator; a product, sale,
 * customer or booking of another tenant is a `404`, never a leak.
 */
export const productService = {
  async createProduct(tenantId: string, input: CreateProductInput): Promise<Product> {
    assertValidProductFields(input);
    return productRepository.create({
      tenantId,
      name: input.name,
      description: input.description ?? null,
      price: input.price,
      imageUrl: input.imageUrl ?? null,
    });
  },

  listProducts(tenantId: string): Promise<Product[]> {
    return productRepository.findActive(tenantId);
  },

  getProduct(tenantId: string, id: string): Promise<Product> {
    return findOwnProductOrThrow(tenantId, id);
  },

  async updateProduct(tenantId: string, id: string, input: UpdateProductInput): Promise<Product> {
    assertValidProductFields(input);
    const data: ProductUpdateData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    };
    const updated = await productRepository.updateOwn(tenantId, id, data);
    if (!updated) {
      throw new NotFoundError(`Product '${id}' not found.`);
    }
    return updated;
  },

  /** Soft-delete: `isActive = false`. Its sales stay and keep counting in Finanzas. */
  async deactivateProduct(tenantId: string, id: string): Promise<Product> {
    const updated = await productRepository.updateOwn(tenantId, id, { isActive: false });
    if (!updated) {
      throw new NotFoundError(`Product '${id}' not found.`);
    }
    return updated;
  },

  /**
   * Records a sale at the product's CURRENT price (`unitPrice` is never taken
   * from the client).
   *
   * @param operatorId - The Operator recording it (from `req.auth`).
   * @throws NotFoundError when the product, customer or booking is not the tenant's.
   * @throws ConflictError when the product is deactivated, the customer was
   *   anonymized, or the booking belongs to another customer than `userId`.
   * @throws ValidationError for a bad quantity or a `soldAt` in the future.
   */
  async recordSale(tenantId: string, operatorId: string, productId: string, input: CreateProductSaleInput): Promise<ProductSaleEntry> {
    const product = await findOwnProductOrThrow(tenantId, productId);
    if (!product.isActive) {
      throw new ConflictError("This product is deactivated and cannot be sold.");
    }
    if (!isValidSaleQuantity(input.quantity)) {
      throw new ValidationError("quantity must be a whole number of units.");
    }
    const now = new Date();
    const soldAt = input.soldAt ?? now;
    if (!isValidSoldAt(soldAt, now)) {
      throw new ValidationError("soldAt cannot be in the future.");
    }

    let userId = input.userId ?? null;
    const bookingId = input.bookingId ?? null;
    if (bookingId !== null) {
      const booking = await bookingRepository.findById(bookingId);
      if (!booking || booking.tenantId !== tenantId) {
        throw new NotFoundError(`Booking '${bookingId}' not found.`);
      }
      if (userId !== null && booking.userId !== userId) {
        throw new ConflictError("The booking belongs to another customer.");
      }
      userId = booking.userId;
    }
    if (userId !== null) {
      const user = await userRepository.findById(userId);
      if (!user || user.tenantId !== tenantId) {
        throw new NotFoundError(`User '${userId}' not found.`);
      }
      if (user.anonymizedAt !== null) {
        throw new ConflictError("This customer's data was deleted.");
      }
    }

    const sale = await productRepository.createSale({
      tenantId,
      productId,
      quantity: input.quantity,
      unitPrice: Number(product.price),
      soldAt,
      userId,
      bookingId,
      operatorId,
    });
    return toSaleEntry(sale);
  },

  /**
   * Voids a sale (never deletes it). Idempotence is NOT silent: voiding an
   * already voided sale is a `409`, so two operators never think they both did it.
   */
  async voidSale(tenantId: string, saleId: string): Promise<ProductSaleEntry> {
    const voided = await productRepository.voidSale(tenantId, saleId, new Date());
    if (voided) return toSaleEntry(voided);
    const existing = await productRepository.findSaleOwn(tenantId, saleId);
    if (!existing) {
      throw new NotFoundError(`Sale '${saleId}' not found.`);
    }
    throw new ConflictError("This sale was already voided.");
  },

  /** Units and income of the current month and last sale, per active product. */
  async getSummaries(tenantId: string): Promise<ProductSummariesDto> {
    const [{ currencyCode, calendar }, products, sales] = await Promise.all([
      loadTenant(tenantId),
      productRepository.findActive(tenantId),
      productRepository.findSales(tenantId),
    ]);
    return {
      currencyCode,
      products: computeProductSummaries(
        sales,
        products.map((product) => product.id),
        calendar,
        new Date(),
      ),
    };
  },

  /**
   * @returns KPIs (4 weeks vs previous 4), income trend, top buyers and the
   *   sales history of one product (deactivated ones included).
   * @throws NotFoundError when the product is not the tenant's.
   */
  async getInsights(tenantId: string, productId: string): Promise<ProductInsightsDto> {
    const product = await findOwnProductOrThrow(tenantId, productId);
    const [{ currencyCode, calendar }, sales] = await Promise.all([
      loadTenant(tenantId),
      productRepository.findSales(tenantId, productId),
    ]);
    const now = new Date();
    return {
      currencyCode,
      timeZone: calendar.timeZone,
      generatedAt: now.toISOString(),
      product: {
        id: product.id,
        name: product.name,
        description: product.description,
        price: Number(product.price),
        imageUrl: product.imageUrl,
        isActive: product.isActive,
        createdAt: product.createdAt.toISOString(),
      },
      kpis: computeProductKpis(sales, calendar, now),
      revenueTrend: computeProductRevenueTrend(sales, calendar, now),
      topCustomers: computeProductTopCustomers(sales),
      history: computeProductSaleHistory(sales),
    };
  },
};
