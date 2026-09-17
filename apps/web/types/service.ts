/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH/DELETE
 * /api/services` returns (mirrors `prisma/schema.prisma#Service`).
 * Deliberately NOT importing `@prisma/client`'s `Service` type into
 * `apps/web` — same convention `lib/api-server.ts#TenantBrandingInfo`
 * already established in Hito 6.
 *
 * IMPORTANT: `price` is a Postgres `Decimal` column
 * (`prisma/schema.prisma#Service.price`). Prisma's `Decimal` class
 * implements `toJSON()` returning a STRING, so `res.json()` on the
 * backend serializes it as a JSON string, never a JSON number — this
 * type reflects that (`price: string`), not `number`. The
 * Resources/Services forms parse it to a `number` for editing and send a
 * `number` back on submit (the Zod schema on both sides —
 * `apps/api/src/schemas/service.schema.ts` and this app's mirrored form
 * schema — expects `z.number()`).
 */
export interface ServiceDto {
  id: string;
  tenantId: string;
  name: string;
  durationMin: number;
  price: string;
  isActive: boolean;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
}
