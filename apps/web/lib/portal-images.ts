import type { LandingConfig } from "@core-reservas/types";

/** How many photos the portal's image panel composes at most (one large, two small). */
export const PORTAL_IMAGES_MAX = 3;

/**
 * The photos the booking portal shows beside the form (Hito 21a, `docs/hitos/21a_rediseno_shell_propuesta.md`
 * §3.4): the cover first (`Tenant.coverImageUrl`), then the PUBLISHED landing gallery, in the tenant's order.
 * No new storage: both are https URLs the tenant already manages in Ajustes and Ajustes > Página web. A draft
 * landing never reaches the public DTO, so unpublished photos never show here.
 *
 * @param tenant the public tenant DTO (`PublicTenantDto`), or any object with the same two fields
 * @returns up to {@link PORTAL_IMAGES_MAX} distinct URLs; empty when the tenant has none
 */
export function getPortalImages(tenant: { coverImageUrl: string | null; landing: Pick<LandingConfig, "gallery"> | null }): string[] {
  const candidates = [tenant.coverImageUrl, ...(tenant.landing?.gallery ?? []).map((item) => item.url)];
  const urls: string[] = [];
  for (const url of candidates) {
    if (url && !urls.includes(url)) urls.push(url);
    if (urls.length === PORTAL_IMAGES_MAX) break;
  }
  return urls;
}
