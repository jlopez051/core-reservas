import { z } from "zod";
import { isHttpsUrl } from "../validation/landing.rules";
import { isNonBlankName, isNonNegativePrice } from "../validation/service.rules";
import { PRODUCT_LIMITS, isValidSaleQuantity } from "../validation/product-insights.rules";

/**
 * Request DTO schemas for `/api/products` and product sales (Hito 23a).
 * `tenantId` is never a field: it always comes from `req.auth` (same rule as
 * `service.schema.ts`). Product bodies strip unknown keys like the service
 * ones; the sale body is `.strict()` because it carries ids that are checked
 * against the tenant.
 */

/** Optional https image URL; `""` or `null` clears it. */
export const optionalImageUrl = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .refine((value) => value === null || isHttpsUrl(value), "imageUrl must be an absolute https:// URL")
  .nullable();

/** Optional long text; `""` or `null` clears it. */
export function optionalDescription(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();
}

export const createProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "name is required")
    .max(PRODUCT_LIMITS.name)
    .refine(isNonBlankName, "name must not be blank"),
  description: optionalDescription(PRODUCT_LIMITS.description).optional(),
  price: z.number().refine(isNonNegativePrice, "price must be >= 0"),
  imageUrl: optionalImageUrl.optional(),
});

export const updateProductSchema = createProductSchema.partial();

/** `POST /api/products/:id/sales`. `unitPrice` is never sent: the server takes the product's price. */
export const createProductSaleSchema = z
  .object({
    quantity: z.number().refine(isValidSaleQuantity, `quantity must be an integer between 1 and ${PRODUCT_LIMITS.quantity}`),
    /** ISO 8601; defaults to now. */
    soldAt: z.coerce.date({ error: "soldAt must be a valid ISO 8601 date-time string." }).optional(),
    userId: z.string().uuid().nullable().optional(),
    bookingId: z.string().uuid().nullable().optional(),
  })
  .strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateProductSaleInput = z.infer<typeof createProductSaleSchema>;
