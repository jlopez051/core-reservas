/**
 * Public origin of the portal (Hito 24a), for the absolute URLs search engines want: canonical links,
 * `metadataBase` and the breadcrumb JSON-LD of the detail pages. Same variable the API already uses for the
 * links in its emails (`PORTAL_BASE_URL`, see `.env.example`). SERVER ONLY.
 *
 * `null` when unset or malformed: the pages then omit canonical links and breadcrumb URLs rather than
 * publishing a wrong host.
 */
export function parseSiteOrigin(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function getSiteOrigin(): string | null {
  return parseSiteOrigin(process.env.PORTAL_BASE_URL);
}

/** Absolute URL of a site path (`/acme/servicios/1`), or `null` without a configured origin. */
export function absoluteUrl(path: string): string | null {
  const origin = getSiteOrigin();
  return origin ? `${origin}${path}` : null;
}
