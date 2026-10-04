import { z } from "zod";
import { isNonBlankName, isValidPhoneNumber } from "../validation/user.rules";

/**
 * Hito 9, Fase A: `email` is a THIRD, OPTIONAL datum — the portal's "solo 2
 * datos" (name + phoneNumber) promise (08c) is never touched: a request
 * without `email` is exactly as valid as before this hito, and `email`
 * never becomes required. See
 * `docs/hitos/cto-memo-hito9-blueprint-architecture.md` (founder approval,
 * 2026-09-18, point 1) and `docs/hitos/09b_blueprint_marketing.md` section
 * 0.2 for the copy this field's presence enables downstream (the
 * PENDING -> CONFIRMED / PENDING -> CANCELLED notification emails).
 */

/**
 * Request DTO schema for `POST /api/public/tenants/:slug/bookings` (Hito 8,
 * Fase 2 — the first public, unauthenticated WRITE endpoint of the system).
 * Accepts EXACTLY `{name, phoneNumber, resourceId, serviceId, startTime,
 * website}` — `.strict()` rejects any other field with `400`.
 *
 * Reuses `isValidPhoneNumber` (the same `/^\+?[0-9]{6,15}$/` pattern already
 * used by `schemas/user.schema.ts`) and `isNonBlankName` from
 * `validation/user.rules.ts` rather than duplicating either rule.
 *
 * `website` — the honeypot field (appsec finding F1) — is deliberately
 * `z.unknown().optional()`, NEVER a strict type/length. If it were declared
 * as e.g. `z.string().max(0)`, Zod would reject a filled-in value with a
 * `400` here, before `services/public-booking.service.ts` ever gets a
 * chance to decide "fake success, do not touch the database" — which would
 * both break the intended honeypot behavior and leak its existence via a
 * distinguishable error response. The "is it filled?" decision is made by
 * `validation/public-booking.rules.ts#isHoneypotFilled`, called from the
 * service, strictly AFTER this schema has already passed.
 *
 * `startTime` is validated here ONLY for being a parseable date — the
 * separate "not further in the past than 5 minutes" business rule is
 * intentionally NOT a `.refine()` on this schema (see
 * `validation/public-booking.rules.ts#isNotBeforeClockTolerance`'s doc
 * comment for why: it needs to produce a byte-exact error message that
 * `middleware/validate.ts`'s generic Zod-issue wrapping cannot produce).
 *
 * `resourceId`/`serviceId` existence/tenant-ownership is NOT checked here —
 * that is `services/booking.service.ts`'s job (reused, unmodified), which
 * already maps "doesn't exist" and "exists in another tenant" to the same
 * uniform `404`.
 */
export const createPublicBookingSchema = z
  .object({
    name: z.string().refine(isNonBlankName, { message: "name must not be blank." }),
    phoneNumber: z
      .string()
      .refine(isValidPhoneNumber, {
        message: "phoneNumber must be digits only, optionally prefixed with '+' (6-15 digits).",
      }),
    resourceId: z.string().uuid("resourceId must be a valid UUID."),
    serviceId: z.string().uuid("serviceId must be a valid UUID."),
    startTime: z.coerce.date({ error: "startTime must be a valid ISO 8601 date-time string." }),
    email: z.string().email("email must be a valid email address.").optional(),
    /** Optional marketing opt-in (Hito 20f, A3). Absent or `false` never
     * withdraws an existing consent: an unticked box is not a refusal. */
    marketingConsent: z.boolean().optional(),
    /** Optional WhatsApp notices opt-in (WhatsApp fase 1). Recorded only when the
     * business has WhatsApp ready; absent or `false` never withdraws it. */
    whatsappConsent: z.boolean().optional(),
    website: z.unknown().optional(),
  })
  .strict();

export type CreatePublicBookingInput = z.infer<typeof createPublicBookingSchema>;
