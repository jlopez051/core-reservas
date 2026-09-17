/**
 * Pure, framework-agnostic validation rules for the `Service` domain entity.
 *
 * Shared by the Zod request DTO schema (`src/schemas/service.schema.ts`,
 * fast-fail HTTP-layer validation) and by `service.service.ts` (defense in
 * depth: the service enforces the same business rules for any caller, not
 * only HTTP requests that went through Zod first).
 */

/** A name is valid if it has at least one non-whitespace character. */
export function isNonBlankName(name: string): boolean {
  return name.trim().length > 0;
}

/** `durationMin` must be a positive (> 0) integer number of minutes. */
export function isPositiveIntegerDuration(durationMin: number): boolean {
  return Number.isInteger(durationMin) && durationMin > 0;
}

/** `price` must be a finite number >= 0. */
export function isNonNegativePrice(price: number): boolean {
  return Number.isFinite(price) && price >= 0;
}
