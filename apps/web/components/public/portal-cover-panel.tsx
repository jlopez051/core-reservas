"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { getPortalImages } from "@/lib/portal-images";
import type { PublicTenantDto } from "@/types/public";

/**
 * The image panel of the booking portal (Hito 18 split screen, redesigned in Hito 21a,
 * `docs/hitos/21a_rediseno_shell_propuesta.md` §3.4). Decorative (`aria-hidden`): the tenant's name is always
 * real text in the header and the H1, and photos are ambience, never the only carrier of information.
 *
 * Desktop (≥1440px, `variant="side"`): the left column, as tall as the page. Its content is `sticky` and one
 * viewport tall, so it fills the screen from top to bottom whatever the form's length (before Hito 21a it
 * stretched to the form's height only and left a gap under it). What it shows, by the photos available
 * (`lib/portal-images.ts`: the cover, then the published landing gallery):
 * - 1 photo: full panel;
 * - 2 photos: two stacked;
 * - 3 photos: one large and two small;
 * - none: the Mood's generated pattern (`.mood-pattern`) with the business name in display type. The logo is
 *   no longer blown up here: it stays at its size in the header.
 *
 * Mobile and tablet (<1440px, `variant="strip"`): a 160px strip of up to two photos above the form, only
 * when photos exist (a pattern there would push the form down for no information).
 *
 * A photo whose URL fails is dropped, and the layout recomposes with the rest.
 */
export function PortalCoverPanel({
  tenant,
  variant = "side",
  className,
}: {
  tenant: PublicTenantDto;
  variant?: "side" | "strip";
  className?: string;
}) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const images = getPortalImages(tenant).filter((url) => !failed.includes(url));
  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));

  if (variant === "strip") {
    const shown = images.slice(0, 2);
    if (shown.length === 0) return null;
    return (
      <div aria-hidden="true" className={cn("grid h-40 gap-1 p-1", shown.length === 2 && "grid-cols-[2fr_1fr]", className)}>
        {shown.map((url) => (
          <Photo key={url} url={url} onFail={markFailed} />
        ))}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={cn("relative overflow-clip", className)}>
      <div className="sticky top-0 h-svh max-h-full">
        {images.length === 0 ? (
          <NamePattern name={tenant.name} />
        ) : (
          <div
            className={cn(
              "grid size-full gap-1.5 p-1.5",
              images.length === 2 && "grid-rows-2",
              images.length >= 3 && "grid-cols-[3fr_2fr] grid-rows-2",
            )}
          >
            {images.map((url, index) => (
              <Photo key={url} url={url} onFail={markFailed} className={cn(images.length >= 3 && index === 0 && "row-span-2")} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * One photo, `object-cover`, under a light brand veil that ties it to the tenant's identity. Reports a load
 * failure, including one that happened before hydration (the `<img>` starts loading server-side before React
 * attaches `onError`, so a `ref` callback checks `naturalWidth === 0` once mounted).
 */
export function Photo({ url, onFail, className }: { url: string; onFail: (url: string) => void; className?: string }) {
  const reportedRef = useRef(false);
  const report = () => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    onFail(url);
  };
  return (
    <div className={cn("relative min-h-0 overflow-hidden rounded-[calc(var(--radius)*0.6)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as portal-header.tsx#TenantLogo */}
      <img
        src={url}
        alt=""
        className="absolute inset-0 size-full object-cover"
        onError={report}
        ref={(img) => {
          if (img && img.complete && img.naturalWidth === 0) report();
        }}
      />
      <div className="absolute inset-0 bg-[color-mix(in_oklab,var(--brand-primary)_14%,transparent)]" />
    </div>
  );
}

/** Same 60-character threshold the header strip uses: a longer name gets more, smaller lines. */
const LONG_NAME_THRESHOLD = 60;

/** No photos: the Mood's pattern in the brand colour with the business name as ambient display type. */
function NamePattern({ name }: { name: string }) {
  const isLongName = name.length >= LONG_NAME_THRESHOLD;
  return (
    <div data-shape="tall" className="mood-pattern flex size-full items-center p-10 lg:p-14">
      <p
        className={cn(
          // Lower weight and opacity than the form's H1, so it reads as ambience, not a second headline.
          "mood-heading break-words text-ink/80",
          isLongName
            ? "line-clamp-5 text-[clamp(1.375rem,2.6vw,2.25rem)] leading-[1.15]"
            : "line-clamp-3 text-[clamp(1.75rem,3.4vw,3.25rem)] leading-[1.05]",
        )}
      >
        {name}
      </p>
    </div>
  );
}
