/**
 * Pure, framework-agnostic validation rules for the `Resource` domain entity.
 *
 * Shared by the Zod request DTO schema (`src/schemas/resource.schema.ts`,
 * fast-fail HTTP-layer validation) and by `resource.service.ts` (defense in
 * depth: the service enforces the same business rules for any caller, not
 * only HTTP requests that went through Zod first).
 */

/** A name is valid if it has at least one non-whitespace character. */
export function isNonBlankName(name: string): boolean {
  return name.trim().length > 0;
}
