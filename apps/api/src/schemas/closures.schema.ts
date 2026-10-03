import { z } from "zod";
import type { BusinessClosure } from "@core-reservas/types";
import { CLOSURE_LIMITS, closureSpanDays, isClosureDate } from "../validation/closure.rules";

const closureDate = z.string().refine(isClosureDate, "Must be a real date as YYYY-MM-DD.");

const closureSchema = z
  .object({
    startsOn: closureDate,
    endsOn: closureDate,
    label: z
      .string()
      .trim()
      .max(CLOSURE_LIMITS.label)
      .nullable()
      .transform((value) => (value === null || value.length === 0 ? null : value)),
  })
  .strict()
  .superRefine((closure, ctx) => {
    if (closure.endsOn < closure.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "endsOn must be on or after startsOn." });
    } else if (closureSpanDays(closure.startsOn, closure.endsOn) > CLOSURE_LIMITS.spanDays) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: `A closure may last at most ${CLOSURE_LIMITS.spanDays} days.` });
    }
  });

/**
 * Body of `PATCH /api/tenants/:id/closures` and shape of `Tenant.configJson.closures` (Hito 25a, F7). The whole
 * list is sent every time; it is stored sorted by start date. Overlapping periods are allowed (they simply add up).
 */
export const tenantClosuresSchema = z
  .object({
    closures: z
      .array(closureSchema)
      .max(CLOSURE_LIMITS.count)
      .transform((closures) => [...closures].sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.endsOn.localeCompare(b.endsOn))),
  })
  .strict();

export type TenantClosuresInput = z.infer<typeof tenantClosuresSchema>;

/**
 * Reads `configJson.closures`, re-validated: a tenant that never saved any, or whose stored value is invalid, has
 * none (an invalid list must not close the business by accident).
 */
export function readClosures(configJson: unknown): BusinessClosure[] {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return [];
  }
  const parsed = tenantClosuresSchema.safeParse({ closures: (configJson as Record<string, unknown>).closures });
  return parsed.success ? parsed.data.closures : [];
}
