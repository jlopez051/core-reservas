import { Router } from "express";
import {
  createProduct,
  deactivateProduct,
  getProduct,
  getProductInsights,
  getProductSummaries,
  listProducts,
  recordProductSale,
  updateProduct,
  voidProductSale,
} from "../controllers/product.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { createProductSaleSchema, createProductSchema, updateProductSchema } from "../schemas/product.schema";

/**
 * `/api/products` and product sales (Hito 23a). All authenticated, none
 * public (root `CLAUDE.md` §4.4). Catalogue writes and voiding a sale are
 * `TENANT_ADMIN`; reading and recording a sale are both roles (staff sell at
 * the counter). `/insights` is registered before `/:id`.
 */
export const productRouter = Router();

const anyRole = authorize("TENANT_ADMIN", "TENANT_STAFF");
const adminOnly = authorize("TENANT_ADMIN");

productRouter.post("/api/products", authenticate, adminOnly, validateBody(createProductSchema), createProduct);
productRouter.get("/api/products", authenticate, anyRole, listProducts);
productRouter.get("/api/products/insights", authenticate, anyRole, getProductSummaries);
productRouter.get("/api/products/:id/insights", authenticate, anyRole, getProductInsights);
productRouter.get("/api/products/:id", authenticate, anyRole, getProduct);
productRouter.patch("/api/products/:id", authenticate, adminOnly, validateBody(updateProductSchema), updateProduct);
productRouter.delete("/api/products/:id", authenticate, adminOnly, deactivateProduct);
productRouter.post("/api/products/:id/sales", authenticate, anyRole, validateBody(createProductSaleSchema), recordProductSale);
productRouter.post("/api/product-sales/:saleId/void", authenticate, adminOnly, voidProductSale);
