import { getAccessibleBrandColors } from "@/lib/contrast";

/**
 * Browser-tab icon of a business's public pages (Hito 24a) when it has no logo: its initial on its brand
 * colour, as an inline SVG data URI. No route, no image service and no request to any tenant URL: the icon is
 * built from data the page already has.
 */
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** First character of the business name, uppercased (`"?"` for a blank name). */
export function tenantInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase("es") : "?";
}

export function tenantIconDataUri(name: string, primaryColor: string): string {
  let fill = "#1f2937";
  let ink = "#ffffff";
  try {
    // A tab strip is light by default: keep the square visible against white.
    const colors = getAccessibleBrandColors(primaryColor, "#ffffff");
    fill = colors.brandPrimary;
    ink = colors.brandOnPrimary;
  } catch {
    // Malformed stored colour: keep the neutral square.
  }
  const letter = tenantInitial(name).replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${fill}"/>` +
    `<text x="32" y="44" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="36" font-weight="700" fill="${ink}">${letter}</text>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
