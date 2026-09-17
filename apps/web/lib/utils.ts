import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Standard shadcn/ui class-name helper: merges conditional class lists
 * (`clsx`) and then resolves conflicting Tailwind utility classes
 * (`tailwind-merge`), e.g. `cn("px-2", condition && "px-4")` → `"px-4"`.
 *
 * Hand-rolled from the two individually-approved dependencies (`clsx`,
 * `tailwind-merge` — see root CLAUDE.md section 4 / Hito 6 approved
 * dependency list) instead of the `cn` npm package that `shadcn init`
 * wires up by default, which is not on the approved list.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
