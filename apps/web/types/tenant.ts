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

/** Weekday keys of `Tenant.businessHours` (`mon`..`sun`), mirroring
 * `apps/api/src/validation/tenant.rules.ts`. Dashboard-side twin of
 * `types/public.ts#Weekday`, kept separate on purpose: `types/public.ts` is
 * the public portal's only DTO source and must not be imported from
 * dashboard code (see `CLAUDE.md`, "Límites de import"). */
export type TenantWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** One day's opening window, `"HH:mm"` 24h strings, in the tenant's wall clock. */
export interface TenantBusinessHoursWindow {
  open: string;
  close: string;
}

/** `Tenant.businessHours` narrowed from Prisma's `Json`: every weekday is
 * optional and `null` means closed. Only ever produced by
 * `lib/calendar-range.ts#parseBusinessHours`, which validates the untrusted
 * runtime value first. */
export type TenantBusinessHours = Partial<Record<TenantWeekday, TenantBusinessHoursWindow | null>>;

/**
 * What the dashboard Calendario needs from the tenant to size its time grid
 * (Hito 9, `docs/hitos/09f_fix_calendar_range.md`). `GET /api/tenants/:id`
 * already returns the whole `Tenant` row, so `app/(dashboard)/layout.tsx`
 * reads `businessHours` off the same response it already fetches for the
 * branding — no extra request and no `apps/api` change. `businessHours` is
 * `unknown` because Prisma types it `Json`: the value is validated at the
 * point of use, never trusted.
 */
export interface TenantScheduleDto {
  businessHours: unknown;
  /** `Tenant.timezone` (IANA name): the clock `businessHours` is expressed in.
   * Hito 9 fix (`09h`): the create-booking dialog compares against it. */
  timezone: string;
}
