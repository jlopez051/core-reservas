import { z } from "zod";
import type { TenantLegalInfo } from "@core-reservas/types";

/** Max lengths of the legal fields (Hito 22a). */
export const LEGAL_LIMITS = {
  legalName: 160,
  taxId: 32,
  address: 240,
  contactEmail: 254,
} as const;

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value === null || value.length === 0 ? null : value));
}

/**
 * Body of `PATCH /api/tenants/:id/legal` and shape of `Tenant.configJson.legal`
 * (Hito 22a). The whole object is sent every time; an empty string clears a field.
 */
export const tenantLegalSchema = z
  .object({
    legalName: optionalText(LEGAL_LIMITS.legalName),
    taxId: optionalText(LEGAL_LIMITS.taxId),
    address: optionalText(LEGAL_LIMITS.address),
    contactEmail: z.preprocess(
      (value) => (typeof value === "string" && value.trim().length === 0 ? null : value),
      z.string().trim().max(LEGAL_LIMITS.contactEmail).pipe(z.email()).nullable(),
    ),
  })
  .strict();

export type TenantLegalInput = z.infer<typeof tenantLegalSchema>;

export const EMPTY_TENANT_LEGAL: TenantLegalInfo = {
  legalName: null,
  taxId: null,
  address: null,
  contactEmail: null,
};

/**
 * Reads `configJson.legal`, re-validated: a tenant that never saved it, or whose
 * stored value is invalid, gets every field `null`.
 */
export function readLegalInfo(configJson: unknown): TenantLegalInfo {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return { ...EMPTY_TENANT_LEGAL };
  }
  const parsed = tenantLegalSchema.safeParse((configJson as Record<string, unknown>).legal);
  return parsed.success ? parsed.data : { ...EMPTY_TENANT_LEGAL };
}
