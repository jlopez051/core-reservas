import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import type {
  ProductDto,
  ProductInsightsDto,
  ProductPayload,
  ProductSaleEntry,
  ProductSalePayload,
  ProductSummariesDto,
} from "@/types/product";

/** Client calls of the products feature (Hito 23a). All authenticated. */

export function fetchProducts(): Promise<ProductDto[]> {
  return apiGet<ProductDto[]>("/api/products");
}

export function fetchProductSummaries(): Promise<ProductSummariesDto> {
  return apiGet<ProductSummariesDto>("/api/products/insights");
}

export function fetchProduct(id: string): Promise<ProductDto> {
  return apiGet<ProductDto>(`/api/products/${encodeURIComponent(id)}`);
}

export function fetchProductInsights(id: string): Promise<ProductInsightsDto> {
  return apiGet<ProductInsightsDto>(`/api/products/${encodeURIComponent(id)}/insights`);
}

export function saveProduct(id: string | null, payload: ProductPayload): Promise<ProductDto> {
  return id === null
    ? apiPost<ProductDto>("/api/products", payload)
    : apiPatch<ProductDto>(`/api/products/${encodeURIComponent(id)}`, payload);
}

export function deactivateProduct(id: string): Promise<ProductDto> {
  return apiDelete<ProductDto>(`/api/products/${encodeURIComponent(id)}`);
}

export function recordProductSale(productId: string, payload: ProductSalePayload): Promise<ProductSaleEntry> {
  return apiPost<ProductSaleEntry>(`/api/products/${encodeURIComponent(productId)}/sales`, payload);
}

export function voidProductSale(saleId: string): Promise<ProductSaleEntry> {
  return apiPost<ProductSaleEntry>(`/api/product-sales/${encodeURIComponent(saleId)}/void`, {});
}
