/**
 * Pure helpers of the products screens (Hito 23a). Limits mirror
 * `apps/api/src/validation/product-insights.rules.ts#PRODUCT_LIMITS` (keep in
 * sync by hand, same as the landing limits).
 */
export const PRODUCT_FORM_LIMITS = { name: 120, description: 2000, quantity: 999 } as const;

/** Same check as the API's `isHttpsUrl`: absolute `https://` with a host. */
export function isHttpsImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Trimmed text, or `null` when empty. */
export function toNullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`) for an instant,
 * in the BROWSER's zone: the operator types the time they see on their clock.
 */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Back from a `datetime-local` value to ISO 8601, or `null` if it is not a date. */
export function fromDateTimeLocalValue(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** `"3 uds."` / `"1 ud."`. */
export function formatUnits(units: number): string {
  return `${units.toLocaleString("es-ES")} ${units === 1 ? "ud." : "uds."}`;
}
