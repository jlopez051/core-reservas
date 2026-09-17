/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH/DELETE
 * /api/resources` returns (mirrors `prisma/schema.prisma#Resource`).
 * Deliberately NOT importing `@prisma/client`'s `Resource` type into
 * `apps/web` — same convention `lib/api-server.ts#TenantBrandingInfo`
 * already established in Hito 6.
 */
export interface ResourceDto {
  id: string;
  tenantId: string;
  name: string;
  isActive: boolean;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
}
