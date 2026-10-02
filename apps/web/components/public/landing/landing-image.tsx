"use client";

import { useRef, useState } from "react";

/**
 * Tenant-provided external image for the landing (Hito 20d): `https://` only (validated by the API),
 * lazy-loaded, no referrer sent to the image host. A URL that fails to load removes the image instead of
 * showing the browser's broken-image icon — same pattern (including the pre-hydration
 * `naturalWidth === 0` check) as `portal-header.tsx#TenantLogo`.
 */
export function LandingImage({
  src,
  alt,
  className,
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  /** `true` only for the above-the-fold cover. */
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const failedRef = useRef(false);

  if (failed) {
    return null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as portal-header.tsx#TenantLogo
    <img
      src={src}
      alt={alt}
      className={className}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      ref={(img) => {
        if (img && !failedRef.current && img.complete && img.naturalWidth === 0) {
          failedRef.current = true;
          setFailed(true);
        }
      }}
    />
  );
}
