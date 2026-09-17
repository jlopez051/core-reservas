"use client";

import { useForm, type FieldPath, type FieldValues, type UseFormProps } from "react-hook-form";
import type { z, ZodType } from "zod";

/**
 * Reusable form pattern (Fase 0): `react-hook-form` (state/register) +
 * `zod` (validation), WITHOUT the `@hookform/resolvers` package — it is
 * NOT installed and is not on the Hito 6 approved dependency list (root
 * CLAUDE.md section 4: no new npm dependencies this tanda). This is a
 * deliberate hand-rolled bridge, the exact same rationale already used
 * for `lib/utils.ts`'s `cn()` (replacing the `cn` package) and the
 * existing `/login` form's manual `schema.safeParse()` call
 * (`app/(auth)/login/page.tsx`) — this hook just generalizes that same
 * pattern so Resources/Services don't each re-implement it.
 *
 * These client-side schemas mirror the SHAPE/format rules of
 * `apps/api/src/schemas/{resource,service}.schema.ts` (and the same
 * predicates from `apps/api/src/validation/{resource,service}.rules.ts`)
 * for immediate UX feedback only — `apps/api` re-validates independently
 * and remains the real source of truth (this hook never replaces that).
 */
export function useZodForm<TSchema extends ZodType<FieldValues>>(
  schema: TSchema,
  formProps?: Omit<UseFormProps<z.infer<TSchema>>, "resolver">,
) {
  const form = useForm<z.infer<TSchema>>(formProps);

  /**
   * Drop-in replacement for `form.handleSubmit(onValid)`: runs
   * `schema.safeParse` first. On failure, maps every Zod issue onto its
   * matching field via `form.setError` (same end result a resolver would
   * produce) and never calls `onValid`. On success, calls `onValid` with
   * the parsed (typed) value.
   */
  function handleValidatedSubmit(onValid: (values: z.infer<TSchema>) => void | Promise<void>) {
    return form.handleSubmit(async (values) => {
      const parsed = schema.safeParse(values);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const fieldName = issue.path.join(".");
          if (fieldName.length > 0) {
            form.setError(fieldName as FieldPath<z.infer<TSchema>>, {
              type: "manual",
              message: issue.message,
            });
          }
        }
        return;
      }
      await onValid(parsed.data);
    });
  }

  return { ...form, handleValidatedSubmit };
}
