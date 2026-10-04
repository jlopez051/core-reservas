import { z } from "zod";

/**
 * Per-tenant WhatsApp settings (WhatsApp fase 1), stored in `Tenant.configJson.whatsapp`. Nothing about WhatsApp is
 * hard-coded per business: each one sends from its own number of the platform's WhatsApp Business account.
 *
 * - `enabled`: the business turned WhatsApp notices on.
 * - `phoneNumberId`: Meta's id of the business's sending number (digits; not the phone number itself).
 * - `countryCode`: calling code (digits, no `+`) used for customer phones typed without one, e.g. `34`.
 *
 * `enabled` and `countryCode` are edited by the business admin (`PATCH /api/tenants/:id/whatsapp`); `phoneNumberId`
 * only by the platform (`PATCH /api/tenants/:id/whatsapp-number`, platform key), so a business can never send from
 * another one's number.
 */
const phoneNumberIdSchema = z.string().regex(/^\d{5,20}$/);
const countryCodeSchema = z.string().regex(/^[1-9]\d{0,2}$/);

export const tenantWhatsAppSettingsSchema = z
  .object({
    enabled: z.boolean(),
    phoneNumberId: phoneNumberIdSchema.nullable(),
    countryCode: countryCodeSchema.nullable(),
  })
  .strict();

/** Body of `PATCH /api/tenants/:id/whatsapp` (business admin, WhatsApp fase 1 PR 3). */
export const tenantWhatsAppAdminSchema = z
  .object({
    enabled: z.boolean(),
    countryCode: countryCodeSchema.nullable(),
  })
  .strict();

export type TenantWhatsAppAdminInput = z.infer<typeof tenantWhatsAppAdminSchema>;

/** Body of `PATCH /api/tenants/:id/whatsapp-number` (platform key only, WhatsApp fase 1 PR 3). */
export const tenantWhatsAppNumberSchema = z
  .object({
    phoneNumberId: phoneNumberIdSchema.nullable(),
  })
  .strict();

export type TenantWhatsAppNumberInput = z.infer<typeof tenantWhatsAppNumberSchema>;

export type TenantWhatsAppSettings = z.infer<typeof tenantWhatsAppSettingsSchema>;

export const DISABLED_WHATSAPP_SETTINGS: TenantWhatsAppSettings = {
  enabled: false,
  phoneNumberId: null,
  countryCode: null,
};

/**
 * Reads `configJson.whatsapp`, re-validated: a tenant that never saved it, or whose stored value is invalid, has
 * WhatsApp off.
 */
export function readWhatsAppSettings(configJson: unknown): TenantWhatsAppSettings {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return { ...DISABLED_WHATSAPP_SETTINGS };
  }
  const parsed = tenantWhatsAppSettingsSchema.safeParse((configJson as Record<string, unknown>).whatsapp);
  return parsed.success ? parsed.data : { ...DISABLED_WHATSAPP_SETTINGS };
}

/**
 * Whether the business can send WhatsApp notices at all: turned on and with a sending number. The portal only offers
 * the consent box when this is true, so no customer is asked for a consent that would never be used.
 */
export function isWhatsAppReady(settings: TenantWhatsAppSettings): boolean {
  return settings.enabled && settings.phoneNumberId !== null;
}
