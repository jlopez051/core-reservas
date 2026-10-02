/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH /api/users`
 * returns (mirrors `prisma/schema.prisma#User`). Deliberately NOT
 * importing `@prisma/client`'s `User` type into `apps/web` — same
 * convention `types/resource.ts`/`types/service.ts` already established
 * in Hito 7 Tanda 1.
 *
 * No `isActive` field: `User` has none in `prisma/schema.prisma` (unlike
 * `Resource`/`Service`) — there is no `DELETE /api/users/:id` at all
 * (verified in `apps/api/src/routes/user.routes.ts`), so every `User` a
 * tenant has ever created stays listed forever.
 */
export interface UserDto {
  id: string;
  tenantId: string;
  name: string;
  /** E.164-ish, optional leading `+`, 6-15 digits (`apps/api/src/validation/user.rules.ts`).
   * Immutable after creation — `PATCH /api/users/:id` only accepts `{ name }`;
   * a body containing `phoneNumber` is rejected with `400` because
   * `updateUserSchema` is `.strict()` (`apps/api/src/schemas/user.schema.ts`). */
  phoneNumber: string;
  /** Hito 9, Fase A/B — optional contact email the end customer may leave in
   * the public portal's Paso 3 (`User.email String?` in
   * `prisma/schema.prisma`, nullable, not unique). `null` when never given.
   * PII: never log it (root `CLAUDE.md` section 4). Read-only in this UI —
   * `PATCH /api/users/:id` accepts it (`updateUserSchema`) but no screen
   * edits it yet. */
  email: string | null;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
  /** Hito 20f (A4): set when an admin erased this customer's personal data.
   * `phoneNumber` then holds a non-personal placeholder that is never shown.
   * Optional so older fixtures and narrowed `Pick`s keep compiling. */
  anonymizedAt?: string | null;
}
