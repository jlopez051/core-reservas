import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { PAGE_CONTAINER } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import type { PublicTenantDto } from "@/types/public";

/** Number of NUMBERED steps of the funnel (`10a` K1/`10b` E3): service, schedule, contact. Step 4 is the result and is not counted. */
export const NUMBERED_STEPS = 3;

/**
 * Top of the portal for Direction 1 "Recibo" (`10a` sections 3.2/3.3, Hito 12 M5): the 4px brand
 * progress bar at the very top edge, and under it a white bar with the tenant's logo plate (48px),
 * its name (2 lines max, full text in `title`) and, on steps 2-4, the trust line; on steps 1-3 the
 * "Paso n de 3" counter sits at the right. Always rendered by `app/(public)/[slug]/page.tsx`
 * around the active step, so it never remounts between steps.
 *
 * Everything tenant-specific arrives through the existing tokens (`--brand-primary`, set by the
 * layout from `getAccessibleBrandColors`) or the tenant DTO: no colour, logo or name is hardcoded.
 * The brand colour appears ONLY as a fill here (the progress bar), never as text (`10a` R1).
 */
export function PortalHeader({
  tenant,
  step,
}: {
  tenant: PublicTenantDto;
  /** 1-4, or `null` for the calm empty/error states of step 1 (`10a` 7: no progress bar there, no counter). */
  step: 1 | 2 | 3 | 4 | null;
}) {
  return (
    <header className="bg-surface">
      {step !== null ? <ProgressBar step={step} /> : null}
      <div className="border-b border-border">
        <div className={cn(PAGE_CONTAINER, "flex items-center gap-2.5 py-3")}>
          {tenant.logoUrl ? <TenantLogo url={tenant.logoUrl} /> : null}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[15px] leading-tight font-semibold text-ink" title={tenant.name}>
              {tenant.name}
            </p>
            {step !== null && step >= 2 ? (
              <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{copy("header.trustLine")}</p>
            ) : null}
          </div>
          {step !== null && step <= NUMBERED_STEPS ? (
            <p className="shrink-0 self-start pt-0.5 text-[13px] whitespace-nowrap text-ink-muted">
              {copy("header.progressLabel", { n: step })}
            </p>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/**
 * Fixed 48x48 white plate (reserved space: no layout shift while the image loads or fails). A
 * logo that fails to load hides the plate instead of showing the browser's broken-image icon
 * (`10a` 3.2). The image is decorative (`alt=""`): the tenant name is the adjacent text.
 */
function TenantLogo({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const failedRef = useRef(false);

  if (failed) {
    return null;
  }

  return (
    <div className="flex size-12 shrink-0 items-center justify-center rounded-sm border border-border bg-white p-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as components/dashboard/sidebar.tsx */}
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

/**
 * 4px full-bleed progress bar (`10a` 3.1/3.3). Steps 1-3 fill 1/3, 2/3, 3/3 with the brand colour; step 4
 * (the result) shows the NEUTRAL track with no fill so it never suggests "completed" next to the amber
 * "Pendiente" badge (`10b` E3), and is hidden from assistive tech. Width transition 200ms, off under
 * `prefers-reduced-motion`.
 */
function ProgressBar({ step }: { step: 1 | 2 | 3 | 4 }) {
  const numbered = step <= NUMBERED_STEPS;
  return (
    <div
      {...(numbered
        ? {
            role: "progressbar",
            "aria-valuenow": step,
            "aria-valuemin": 1,
            "aria-valuemax": NUMBERED_STEPS,
            "aria-label": copy("header.progressLabel", { n: step }),
          }
        : { "aria-hidden": true })}
      className="h-1 w-full bg-border"
    >
      {numbered ? (
        <div
          className="h-full bg-brand-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
          style={{ width: `${(step / NUMBERED_STEPS) * 100}%` }}
        />
      ) : null}
    </div>
  );
}

/**
 * H1 + subtitle of step 1 (`10b` `step1.h1`/`step1.subtitle`, 10a 3.3): 24px (32px from 1024px), the
 * subtitle 14px muted. Rendered above the two-column area so on desktop it spans the full width.
 */
export function PortalIntro({ tenantName }: { tenantName: string }) {
  return (
    <div className="pt-5 lg:pt-8">
      <h1 className="text-2xl leading-[1.15] font-bold tracking-[-0.01em] text-ink lg:text-[32px] lg:leading-[1.125]">
        {copy("step1.h1", { tenantName })}
      </h1>
      <p className="mt-2 text-sm text-ink-muted">{copy("step1.subtitle")}</p>
    </div>
  );
}

/** Small shared helper so every step's H2 has the same look and the same programmatic-focus styling
 * (`08d` section 11, "Gestión de foco entre pasos"): 18/24 semibold. */
export function stepHeadingClassName(extra?: string) {
  // Hito 20a: `mood-heading` gives each Mood its display voice (Geist / Fraunces / Space Mono caps).
  return cn("mood-heading text-lg leading-6 font-semibold text-ink outline-none", extra);
}
