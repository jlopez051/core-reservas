"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The tenant's logo on a white plate of fixed size (reserved space: no layout shift while the image loads or
 * fails). A logo that fails to load hides the plate instead of showing the browser's broken-image icon
 * (`10a` 3.2). Decorative (`alt=""`): the tenant name is always the adjacent text. Moved out of
 * `portal-header.tsx` in Hito 21e so every Mood's header and the Artesanal rail share it.
 *
 * @param url `Tenant.logoUrl` (https, per tenant)
 * @param className size and corner of the plate, e.g. `"size-9 rounded-md"`
 */
export function TenantLogo({ url, className }: { url: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const failedRef = useRef(false);

  if (failed) {
    return null;
  }

  return (
    <div className={cn("flex shrink-0 items-center justify-center border border-border bg-white p-1", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL */}
      <img
        src={url}
        alt=""
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
        ref={(img) => {
          // The error can fire BEFORE hydration (the server-rendered <img> starts loading first), and React
          // never sees that event: inspect the element itself once mounted.
          if (img && !failedRef.current && img.complete && img.naturalWidth === 0) {
            failedRef.current = true;
            setFailed(true);
          }
        }}
      />
    </div>
  );
}
