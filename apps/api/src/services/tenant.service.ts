import type { Prisma, Tenant } from "@prisma/client";
import { tenantRepository, type TenantCreateData, type TenantUpdateData } from "../repositories/tenant.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import { isReservedSlug, isUrlSafeSlug, isValidBusinessHoursShape, isValidHexColor } from "../validation/tenant.rules";
import type { CreateTenantInput, UpdateTenantBrandingInput, UpdateTenantInput } from "../schemas/tenant.schema";

/**
 * Business logic for the `Tenant` entity. Framework-agnostic: knows nothing
 * about Express or HTTP status codes, only about {@link ConflictError} /
 * {@link NotFoundError} / {@link ValidationError}, which the controller's
 * error handler maps to the right response.
 *
 * Re-checks the format rules (slug/hex/businessHours) that the Zod DTO
 * schema already enforced at the HTTP boundary — defense in depth, so the
 * same invariants hold for any future non-HTTP caller (e.g. the WhatsApp
 * bot's admin flows).
 */
export const tenantService = {
  async createTenant(input: CreateTenantInput): Promise<Tenant> {
    assertValidTenantFields(input);

    const existing = await tenantRepository.findBySlug(input.slug);
    if (existing) {
      throw new ConflictError(`A tenant with slug '${input.slug}' already exists.`);
    }

    const data: TenantCreateData = {
      name: input.name,
      slug: input.slug,
      logoUrl: input.logoUrl ?? null,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      timezone: input.timezone,
      businessHours: input.businessHours as Prisma.InputJsonValue,
      whatsappNumber: input.whatsappNumber,
      ...(input.configJson !== undefined ? { configJson: input.configJson as Prisma.InputJsonValue } : {}),
    };

    return tenantRepository.create(data);
  },

  async listTenants(): Promise<Tenant[]> {
    return tenantRepository.findMany();
  },

  async getTenantById(id: string): Promise<Tenant> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return tenant;
  },

  async updateTenant(id: string, input: UpdateTenantInput): Promise<Tenant> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }

    assertValidTenantFields(input);

    if (input.slug !== undefined && input.slug !== current.slug) {
      const existing = await tenantRepository.findBySlug(input.slug);
      if (existing) {
        throw new ConflictError(`A tenant with slug '${input.slug}' already exists.`);
      }
    }

    const data: TenantUpdateData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.businessHours !== undefined
        ? { businessHours: input.businessHours as Prisma.InputJsonValue }
        : {}),
      ...(input.configJson !== undefined ? { configJson: input.configJson as Prisma.InputJsonValue } : {}),
      ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber } : {}),
    };

    return tenantRepository.update(id, data);
  },

  /** Soft-delete: sets `isActive = false`. Does not remove the row. */
  async softDeleteTenant(id: string): Promise<Tenant> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return tenantRepository.softDelete(id);
  },

  /**
   * Hito 7, Tanda 3, Fase 6 — persists ONLY `logoUrl`/`primaryColor`/
   * `secondaryColor` for a tenant. Scoped, narrower sibling of
   * `updateTenant` above (not a call to it): re-validates just the 2
   * format rules relevant to these 3 fields (`isValidHexColor`, same as
   * `assertValidTenantFields` uses for `updateTenant`) — defense in depth
   * for any future non-HTTP caller, same rationale as every other method
   * here. The caller (`tenant.controller.ts#updateTenantBranding`) has
   * already verified `id` is the acting `TENANT_ADMIN`'s own tenant before
   * this ever runs.
   */
  async updateTenantBranding(id: string, input: UpdateTenantBrandingInput): Promise<Tenant> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }

    if (input.primaryColor !== undefined && !isValidHexColor(input.primaryColor)) {
      throw new ValidationError("primaryColor must be a valid hex color (e.g. '#1a2b3c').");
    }
    if (input.secondaryColor !== undefined && !isValidHexColor(input.secondaryColor)) {
      throw new ValidationError("secondaryColor must be a valid hex color (e.g. '#1a2b3c').");
    }

    const data: TenantUpdateData = {
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
    };

    return tenantRepository.update(id, data);
  },
};

/** Re-validates the format-level business rules (slug/hex/businessHours)
 * for whichever fields are present on the input. Throws
 * {@link ValidationError} (400) on the first violation found. */
function assertValidTenantFields(input: CreateTenantInput | UpdateTenantInput): void {
  if (input.slug !== undefined && !isUrlSafeSlug(input.slug)) {
    throw new ValidationError("slug must be lowercase alphanumeric with single hyphens (e.g. 'acme-salon').");
  }
  if (input.slug !== undefined && isReservedSlug(input.slug)) {
    throw new ValidationError("slug is reserved and cannot be used (conflicts with an existing dashboard route).");
  }
  if (input.primaryColor !== undefined && !isValidHexColor(input.primaryColor)) {
    throw new ValidationError("primaryColor must be a valid hex color (e.g. '#1a2b3c').");
  }
  if (input.secondaryColor !== undefined && !isValidHexColor(input.secondaryColor)) {
    throw new ValidationError("secondaryColor must be a valid hex color (e.g. '#1a2b3c').");
  }
  if (input.businessHours !== undefined && !isValidBusinessHoursShape(input.businessHours)) {
    throw new ValidationError(
      "businessHours must map weekdays (mon..sun) to either null or { open: 'HH:mm', close: 'HH:mm' }.",
    );
  }
}
