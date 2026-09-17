/**
 * Hand-picked DTO matching the JSON shape `GET /api/tenants/:id` returns
 * (mirrors `prisma/schema.prisma#Tenant`). Deliberately NOT importing
 * `@prisma/client`'s `Tenant` type into `apps/web` — same convention every
 * other `types/*.ts` DTO in this app already established. Only the fields
 * `/settings` (Hito 7, Tanda 3, Fase 6 frontend) actually needs — the full
 * `Tenant` also has `slug`/`isActive`/`timezone`/`businessHours`/
 * `configJson`/`whatsappNumber`/`createdAt`/`updatedAt`, none of which this
 * screen reads or writes, so they're intentionally left off this DTO
 * (same "hand-picked, not 1:1" convention as
 * `lib/api-server.ts#TenantBrandingInfo`, this type's server-only sibling
 * used by `app/(dashboard)/layout.tsx` for the initial SSR theming pass —
 * see `settings/page.tsx`'s doc comment for why both exist).
 */
export interface TenantBrandingDto {
  id: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}
