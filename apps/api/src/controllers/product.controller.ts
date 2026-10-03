import type { Request, Response } from "express";
import type { Product } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import {
  productService,
  type ProductInsightsDto,
  type ProductSummariesDto,
} from "../services/product.service";
import type { ProductSaleEntry } from "../validation/product-insights.rules";
import type { CreateProductInput, CreateProductSaleInput, UpdateProductInput } from "../schemas/product.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/products` and product sales (Hito 23a). `tenantId`
 * (and the recording `operatorId`) always from `req.auth`; bodies were
 * validated by `validateBody`. Express 5 forwards rejected promises to the
 * global error handler.
 */

function getParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new ValidationError(`A single, non-empty '${name}' path parameter is required.`);
  }
  return value;
}

/** POST /api/products */
export async function createProduct(req: Request, res: Response<ApiSuccessResponse<Product>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const product = await productService.createProduct(tenantId, req.body as CreateProductInput);
  res.status(201).json({ success: true, data: product });
}

/** GET /api/products — active products of the tenant. */
export async function listProducts(req: Request, res: Response<ApiSuccessResponse<Product[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const products = await productService.listProducts(tenantId);
  res.status(200).json({ success: true, data: products });
}

/** GET /api/products/insights */
export async function getProductSummaries(req: Request, res: Response<ApiSuccessResponse<ProductSummariesDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await productService.getSummaries(tenantId);
  res.status(200).json({ success: true, data });
}

/** GET /api/products/:id — 404 if the id belongs to another tenant. */
export async function getProduct(req: Request, res: Response<ApiSuccessResponse<Product>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const product = await productService.getProduct(tenantId, getParam(req, "id"));
  res.status(200).json({ success: true, data: product });
}

/** GET /api/products/:id/insights */
export async function getProductInsights(req: Request, res: Response<ApiSuccessResponse<ProductInsightsDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await productService.getInsights(tenantId, getParam(req, "id"));
  res.status(200).json({ success: true, data });
}

/** PATCH /api/products/:id */
export async function updateProduct(req: Request, res: Response<ApiSuccessResponse<Product>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const product = await productService.updateProduct(tenantId, getParam(req, "id"), req.body as UpdateProductInput);
  res.status(200).json({ success: true, data: product });
}

/** DELETE /api/products/:id — soft-delete (isActive=false, row and sales kept). */
export async function deactivateProduct(req: Request, res: Response<ApiSuccessResponse<Product>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const product = await productService.deactivateProduct(tenantId, getParam(req, "id"));
  res.status(200).json({ success: true, data: product });
}

/** POST /api/products/:id/sales */
export async function recordProductSale(req: Request, res: Response<ApiSuccessResponse<ProductSaleEntry>>): Promise<void> {
  const { tenantId, operatorId } = getAuth(req);
  const sale = await productService.recordSale(tenantId, operatorId, getParam(req, "id"), req.body as CreateProductSaleInput);
  res.status(201).json({ success: true, data: sale });
}

/** POST /api/product-sales/:saleId/void */
export async function voidProductSale(req: Request, res: Response<ApiSuccessResponse<ProductSaleEntry>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const sale = await productService.voidSale(tenantId, getParam(req, "saleId"));
  res.status(200).json({ success: true, data: sale });
}
