import type { Prisma, Tenant } from "@prisma/client";
import { tenantRepository, type TenantCreateData, type TenantUpdateData } from "../repositories/tenant.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import {
  isReservedSlug,
  isUrlSafeSlug,
  isValidBusinessHoursShape,
  isValidCurrencyCode,
  isValidHexColor,
  isValidMood,
  resolveThemeFromConfigJson,
  type TenantTheme,
} from "../validation/tenant.rules";
import type { CreateTenantInput, UpdateTenantBrandingInput, UpdateTenantInput } from "../schemas/tenant.schema";
import type { BusinessClosure, LandingConfig, TenantLegalInfo, TenantWhatsAppSettingsDto } from "@core-reservas/types";
import {
  readWhatsAppSettings,
  type TenantWhatsAppAdminInput,
  type TenantWhatsAppSettings,
} from "../schemas/whatsapp.schema";
import { isWhatsAppPlatformConfigured } from "../config/whatsapp-config";
import { readClosures } from "../schemas/closures.schema";
import type { TenantProfileInput } from "../schemas/tenant-profile.schema";
import { readLandingConfig } from "../schemas/landing.schema";
import { readLegalInfo } from "../schemas/legal.schema";
import { isValidLandingSections } from "../validation/landing.rules";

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
   * `secondaryColor` for a tenant; extended in Hito 17 (gate 4.1 approved)
   * to also accept `coverImageUrl`/`currencyCode`, and in Hito 17a to also
   * accept `mood`. Scoped, narrower sibling of `updateTenant` above (not a
   * call to it): re-validates just the format rules relevant to these
   * fields (`isValidHexColor`/`isValidCurrencyCode`/`isValidMood`, same as
   * `assertValidTenantFields` would use for `updateTenant`) — defense in
   * depth for any future non-HTTP caller, same rationale as every other
   * method here. `coverImageUrl` needs no extra rule beyond the Zod
   * `.url()` check already applied at the HTTP boundary (same as
   * `logoUrl`, never re-validated here either). The caller
   * (`tenant.controller.ts#updateTenantBranding`) has already verified
   * `id` is the acting `TENANT_ADMIN`'s own tenant before this ever runs.
   *
   * `mood` is NOT a real `Tenant` column (`docs/hitos/16c_dev_technical_feasibility.md`
   * section 2: it lives inside `Tenant.configJson.mood`, chosen precisely to
   * avoid a migration). This is the ONLY place that writes it: reads the
   * tenant's CURRENT `configJson` (defensively narrowed — Prisma types it
   * `Prisma.JsonValue | null`, never trusted) and spreads `mood` into a
   * COPY of it, so any other key a future feature stores in `configJson`
   * survives this write untouched.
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
    if (input.currencyCode !== undefined && !isValidCurrencyCode(input.currencyCode)) {
      throw new ValidationError("currencyCode must be a 3-letter uppercase ISO 4217 code (e.g. 'EUR').");
    }
    if (input.mood !== undefined && !isValidMood(input.mood)) {
      throw new ValidationError("mood must be one of 'contemporaneo', 'editorial'.");
    }
    for (const key of ["dashboardBackground", "siteBackground"] as const) {
      const value = input[key];
      if (value !== undefined && value !== null && !isValidHexColor(value)) {
        throw new ValidationError(`${key} must be a valid hex color (e.g. '#1a2b3c') or null.`);
      }
    }

    // `mood` and `theme` (Hito 21f) both live in `configJson`: merge them one after the other into the same copy.
    let configJson: Prisma.InputJsonValue | undefined;
    if (input.mood !== undefined) {
      configJson = mergeIntoConfigJson(current.configJson, "mood", input.mood);
    }
    if (input.dashboardBackground !== undefined || input.siteBackground !== undefined) {
      const theme: TenantTheme = {
        ...resolveThemeFromConfigJson(current.configJson),
        ...(input.dashboardBackground !== undefined ? { dashboardBackground: input.dashboardBackground } : {}),
        ...(input.siteBackground !== undefined ? { siteBackground: input.siteBackground } : {}),
      };
      configJson = mergeIntoConfigJson((configJson ?? current.configJson) as Prisma.JsonValue, "theme", { ...theme });
    }

    const data: TenantUpdateData = {
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
      ...(input.currencyCode !== undefined ? { currencyCode: input.currencyCode } : {}),
      ...(configJson !== undefined ? { configJson } : {}),
    };

    return tenantRepository.update(id, data);
  },

  /**
   * Hito 20d — the tenant's landing config as stored in
   * `Tenant.configJson.landing`, re-validated on read (see
   * `schemas/landing.schema.ts#readLandingConfig`): a tenant that never saved
   * one, or whose stored value is invalid, gets the default UNPUBLISHED landing.
   */
  async getLanding(id: string): Promise<LandingConfig> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return readLandingConfig(tenant.configJson);
  },

  /**
   * Hito 20d — replaces `Tenant.configJson.landing` with `input` (already
   * validated by `landingConfigSchema` at the HTTP boundary; the section
   * rule is re-checked here for any non-HTTP caller). Every other
   * `configJson` key (e.g. `mood`) survives untouched. Returns the stored
   * landing, read back through the same validator the public DTO uses.
   */
  async updateLanding(id: string, input: LandingConfig): Promise<LandingConfig> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    if (!isValidLandingSections(input.sections)) {
      throw new ValidationError("sections must list every section id exactly once; 'services' and 'hours' must stay visible.");
    }

    const updated = await tenantRepository.update(id, {
      configJson: mergeIntoConfigJson(current.configJson, "landing", input as unknown as Prisma.InputJsonValue),
    });
    return readLandingConfig(updated.configJson);
  },

  /**
   * Hito 22a — the business's legal identity (`Tenant.configJson.legal`), used
   * by the portal's data-protection notice. Missing or invalid -> all `null`.
   */
  async getLegal(id: string): Promise<TenantLegalInfo> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return readLegalInfo(tenant.configJson);
  },

  /**
   * Hito 22a — replaces `Tenant.configJson.legal` with `input` (validated by
   * `tenantLegalSchema` at the HTTP boundary). Other `configJson` keys survive.
   */
  async updateLegal(id: string, input: TenantLegalInfo): Promise<TenantLegalInfo> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    const updated = await tenantRepository.update(id, {
      configJson: mergeIntoConfigJson(current.configJson, "legal", { ...input }),
    });
    return readLegalInfo(updated.configJson);
  },

  /**
   * Hito 25a (F7) — the periods the business is closed (`Tenant.configJson.closures`). Missing or invalid -> none.
   */
  async getClosures(id: string): Promise<BusinessClosure[]> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return readClosures(tenant.configJson);
  },

  /**
   * Hito 25a (F7) — replaces `Tenant.configJson.closures` with `closures` (validated and sorted by
   * `tenantClosuresSchema` at the HTTP boundary). Other `configJson` keys survive.
   */
  async updateClosures(id: string, closures: BusinessClosure[]): Promise<BusinessClosure[]> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    const updated = await tenantRepository.update(id, {
      configJson: mergeIntoConfigJson(
        current.configJson,
        "closures",
        closures.map((closure) => ({ ...closure })),
      ),
    });
    return readClosures(updated.configJson);
  },

  /**
   * WhatsApp fase 1, PR 3: the business's WhatsApp settings as its admin sees them (no number id, no token).
   *
   * @throws {NotFoundError} if the tenant doesn't exist.
   */
  async getWhatsAppSettings(id: string): Promise<TenantWhatsAppSettingsDto> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return toWhatsAppSettingsDto(readWhatsAppSettings(tenant.configJson));
  },

  /**
   * WhatsApp fase 1, PR 3: the admin turns WhatsApp notices on or off and sets the calling code. Turning them on
   * needs a sending number connected by the platform and a calling code (customers usually type local numbers).
   * The number id itself is kept as it is.
   *
   * @throws {NotFoundError} if the tenant doesn't exist.
   * @throws {ValidationError} when turning on without a connected number or without a calling code.
   */
  async updateWhatsAppSettings(id: string, input: TenantWhatsAppAdminInput): Promise<TenantWhatsAppSettingsDto> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    const settings = readWhatsAppSettings(current.configJson);
    if (input.enabled && settings.phoneNumberId === null) {
      throw new ValidationError("This business has no WhatsApp number connected yet.");
    }
    if (input.enabled && input.countryCode === null) {
      throw new ValidationError("A calling code is required to turn WhatsApp notices on.");
    }
    const next: TenantWhatsAppSettings = { ...settings, enabled: input.enabled, countryCode: input.countryCode };
    const updated = await tenantRepository.update(id, {
      configJson: mergeIntoConfigJson(current.configJson, "whatsapp", { ...next }),
    });
    return toWhatsAppSettingsDto(readWhatsAppSettings(updated.configJson));
  },

  /**
   * WhatsApp fase 1, PR 3 (platform key only): connects or disconnects the business's sending number (Meta's
   * `phoneNumberId`). Disconnecting also turns the notices off.
   *
   * @throws {NotFoundError} if the tenant doesn't exist.
   */
  async updateWhatsAppNumber(id: string, phoneNumberId: string | null): Promise<TenantWhatsAppSettingsDto> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    const settings = readWhatsAppSettings(current.configJson);
    const next: TenantWhatsAppSettings = {
      ...settings,
      phoneNumberId,
      enabled: phoneNumberId === null ? false : settings.enabled,
    };
    const updated = await tenantRepository.update(id, {
      configJson: mergeIntoConfigJson(current.configJson, "whatsapp", { ...next }),
    });
    return toWhatsAppSettingsDto(readWhatsAppSettings(updated.configJson));
  },

  /**
   * Hito 26b: the admin sets the business name and opening hours (already
   * validated by `schemas/tenant-profile.schema.ts`). Also marks
   * `configJson.onboarding.profileReviewed`, the first step of «Primeros
   * pasos» on the panel home.
   *
   * @throws {NotFoundError} if the tenant doesn't exist.
   */
  async updateProfile(id: string, input: TenantProfileInput): Promise<Tenant> {
    const current = await tenantRepository.findById(id);
    if (!current) {
      throw new NotFoundError(`Tenant '${id}' not found.`);
    }
    return tenantRepository.update(id, {
      name: input.name,
      businessHours: input.businessHours as Prisma.InputJsonValue,
      configJson: mergeIntoConfigJson(current.configJson, "onboarding", { profileReviewed: true }),
    });
  },
};

/** Narrows `Tenant.configJson` (`Prisma.JsonValue | null`, never trusted) to
 * a plain object so one key (`mood`, Hito 17a; `landing`, Hito 20d; `legal`, Hito 22a; `theme`, Hito 21f; `closures`, Hito 25a) can be
 * spread into a COPY without clobbering any other key. A non-object `configJson` (should never happen — the column
 * defaults to `"{}"` — but Prisma's type doesn't guarantee it) is treated
 * as empty rather than thrown away silently in a confusing way. */
function mergeIntoConfigJson(
  configJson: Prisma.JsonValue | null,
  key: "mood" | "landing" | "legal" | "theme" | "closures" | "onboarding" | "whatsapp",
  value: Prisma.InputJsonValue,
): Prisma.InputJsonValue {
  const currentObject =
    configJson !== null && typeof configJson === "object" && !Array.isArray(configJson)
      ? (configJson as Record<string, Prisma.JsonValue>)
      : {};
  return { ...currentObject, [key]: value } as Prisma.InputJsonValue;
}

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

/** Admin view of the WhatsApp settings: whether a number is connected, never its id. */
function toWhatsAppSettingsDto(settings: TenantWhatsAppSettings): TenantWhatsAppSettingsDto {
  return {
    enabled: settings.enabled,
    countryCode: settings.countryCode,
    numberConnected: settings.phoneNumberId !== null,
    platformReady: isWhatsAppPlatformConfigured(process.env),
  };
}
