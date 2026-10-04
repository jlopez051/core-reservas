import type { Request, Response } from "express";
import type { ApiSuccessResponse, BusinessClosure, LandingConfig, TenantLegalInfo } from "@core-reservas/types";
import { readClosures } from "../schemas/closures.schema";
import { localDateIn, upcomingClosures } from "../validation/closure.rules";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";
import { readLandingConfig } from "../schemas/landing.schema";
import { readLegalInfo } from "../schemas/legal.schema";
import { isWhatsAppReady, readWhatsAppSettings } from "../schemas/whatsapp.schema";
import { isWhatsAppPlatformConfigured } from "../config/whatsapp-config";
import { resolveMoodFromConfigJson, resolveThemeFromConfigJson, type Mood } from "../validation/tenant.rules";

/**
 * Public branding DTO for `GET /api/public/tenants/:slug` (Hito 8, Fase 1).
 * Deliberately narrower than the full `Tenant` Prisma model:
 * - NEVER the internal `id` — the public portal always addresses a tenant
 *   by `:slug` in the URL, never its UUID (Fase 2's future booking-write
 *   endpoint will still only ever see the slug at this layer).
 * - NEVER `whatsappNumber` or `configJson` — platform/internal data, not
 *   public branding.
 * - NEVER `isActive`/`createdAt`/`updatedAt` — internal bookkeeping fields
 *   with no reason to be public.
 *
 * `coverImageUrl` (Hito 18, gate 4.1 already approved in Hito 17a for this
 * column) was added here to close the blocker `18c` (`docs/hitos/18c_portal_splitscreen.md`,
 * section "BLOQUEO declarado") left open: the split-screen portal's
 * `PortalCoverPanel` (`apps/web/components/public/portal-cover-panel.tsx`) was already built to
 * consume it, but this DTO never sent it, so no real tenant could ever show its real cover photo.
 * Same pattern as the already-public `logoUrl`: an optional external URL, `null` when unset, host
 * NOT validated here (already true for `logoUrl`, and the Hito 17a migration that added the
 * column didn't validate it either — validating an external image host is a decision for a future
 * hito, not implied by exposing the existing column on the wire).
 *
 * Hito 20d (gate 4.4 approved by Juan, 2026-10-01): two keys read from
 * `configJson` — never `configJson` itself:
 * - `mood`: the tenant's Mood, so the public portal renders with it.
 * - `landing`: the landing page content, re-validated through
 *   `landingConfigSchema` on every read, and `null` unless the tenant
 *   PUBLISHED it (`enabled: true`) — a draft never reaches the public wire.
 */
export interface PublicTenantDto {
  slug: string;
  name: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  timezone: string;
  businessHours: unknown;
  /** Hito 20a: ONLY the validated Mood is derived from `configJson`; `configJson` itself stays private. */
  mood: Mood;
  landing: LandingConfig | null;
  /** Hito 22a: the business's legal identity for the data-protection notice (public data by nature). */
  legal: TenantLegalInfo;
  /** Hito 21f: background colour of the public pages (`configJson.theme.siteBackground`); `null` = the Mood's. */
  siteBackground: string | null;
  /**
   * Hito 25a (F7): the periods the business is closed, ongoing or ahead only (past ones are history, not
   * information a customer needs). The portal offers no slot on them and the landing announces the next one.
   */
  closures: BusinessClosure[];
  /**
   * WhatsApp fase 1: the business sends booking notices by WhatsApp (`configJson.whatsapp` on and with a sending
   * number). Only a yes/no: the number id and the rest of the settings stay private. The portal offers the consent
   * box only when it is `true`.
   */
  whatsappNotices: boolean;
}

/**
 * GET /api/public/tenants/:slug — public, unauthenticated (Hito 8, Fase 1).
 * `req.publicTenant` is populated by `middleware/resolve-public-tenant.ts`
 * (mounted in `public-tenant.routes.ts`), which has already mapped both
 * "tenant doesn't exist" and "tenant is deactivated" to the same generic
 * `404` before this handler ever runs. Maps the full `Tenant` row down to
 * exactly the {@link PublicTenantDto} shape — see that type's doc for what
 * is (and isn't) exposed.
 */
export function getPublicTenant(req: Request, res: Response<ApiSuccessResponse<PublicTenantDto>>): void {
  const tenant = requirePublicTenant(req);

  const dto: PublicTenantDto = {
    slug: tenant.slug,
    name: tenant.name,
    logoUrl: tenant.logoUrl,
    coverImageUrl: tenant.coverImageUrl,
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor,
    timezone: tenant.timezone,
    businessHours: tenant.businessHours,
    mood: resolveMoodFromConfigJson(tenant.configJson),
    landing: readPublishedLanding(tenant.configJson),
    legal: readLegalInfo(tenant.configJson),
    siteBackground: resolveThemeFromConfigJson(tenant.configJson).siteBackground,
    closures: publicClosures(tenant.configJson, tenant.timezone),
    whatsappNotices: isWhatsAppPlatformConfigured(process.env) && isWhatsAppReady(readWhatsAppSettings(tenant.configJson)),
  };

  res.status(200).json({ success: true, data: dto });
}

/** The validated landing, or `null` while it is unpublished (or invalid). */
function readPublishedLanding(configJson: unknown): LandingConfig | null {
  const landing = readLandingConfig(configJson);
  return landing.enabled ? landing : null;
}

/** Upcoming closures for the public DTO; with an unknown zone, read on UTC (at most a day early or late). */
function publicClosures(configJson: unknown, timeZone: string): BusinessClosure[] {
  const today = localDateIn(new Date(), timeZone) ?? new Date().toISOString().slice(0, 10);
  return upcomingClosures(readClosures(configJson), today);
}
