import Link from "next/link";
import { useEffect, useRef } from "react";
import { PendingStatusBadge } from "@/components/public/status-badge";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { cn } from "@/lib/utils";
import { copy } from "@/lib/public-copy";
import type { DayLabelParts } from "@/lib/public-format";
import { dayLooksDifferentOnDevice } from "@/lib/public-advance";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 4 - submission result (`10b` section 4, `10a` 3.3; Hito 12 M5; day-aware Hito 13 M6). Deliberately
 * NO primary action button - Marketing's approved copy has none ("Diseño no añade un CTA que Marketing no
 * escribió"). The receipt above shows what was sent; this text says it in words, WITH the day ("hoy", or
 * the signed `step4.body.futureDate` variant when a different day was picked), and, only when the
 * customer gave an email, adds the `step4.emailLine` variant (verb "avisaremos", never "confirmaremos",
 * and no promised delay). Left-aligned; the progress bar is the neutral track (no "completed" fill).
 */
export function Step4Confirmation({
  tenant,
  service,
  resource,
  slot,
  daysAhead,
  dayParts,
  phoneNumber,
  email,
  manageHref,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resource: PublicResourceDto | null;
  slot: string;
  /** Hito 13 M6. Whole TENANT-calendar days from today the submitted `slot` was on; `0` = today. */
  daysAhead: number;
  /** Hito 13 M6. Required only when `daysAhead !== 0`, to fill `step4.body.futureDate`. */
  dayParts: DayLabelParts | null;
  phoneNumber: string;
  /** Present only if the customer filled the optional email. */
  email: string | null;
  /** Hito 22a: path of the customer's booking link. A text link, not a CTA (step 4 keeps no primary action). */
  manageHref: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const serviceName = resource ? `${service.name} · ${resource.name}` : service.name;
  const isToday = daysAhead === 0;
  const bodyText = isToday
    ? copy("step4.body", { tenantName: tenant.name, serviceName, time: slot })
    : copy("step4.body.futureDate", { tenantName: tenant.name, serviceName, time: slot, ...(dayParts ?? {}) });
  // H5: this is the FINAL proof of what was sent - if the day being confirmed doesn't match "today" on the
  // customer's own device (see `lib/public-advance.ts#dayLooksDifferentOnDevice`), make the tenant's zone explicit here too.
  const showTimezoneNote = dayLooksDifferentOnDevice(tenant.timezone, daysAhead);

  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className="mood-heading text-xl leading-[1.3] font-bold text-ink outline-none">
        {copy("step4.h2")}
      </h2>

      <div className="mt-3 flex">
        <PendingStatusBadge />
      </div>

      <p className="mt-4 text-base text-ink">{bodyText}</p>
      {showTimezoneNote ? (
        <p className="mt-1 text-[13px] text-ink-muted">{copy("step2.timezoneNote", { tenantName: tenant.name, timezone: tenant.timezone })}</p>
      ) : null}

      <p className="mt-3 text-base text-ink">
        <ContactSentence phoneNumber={phoneNumber} />
      </p>

      {email ? <p className="mt-3 text-base text-ink">{copy("step4.emailLine", { email })}</p> : null}

      <p className="mt-3 text-sm text-ink-muted">{copy("step4.noAction")}</p>

      <p className="mt-5 text-sm text-ink-muted">{copy("step4.manage.hint")}</p>
      <Link
        href={manageHref}
        className={cn("mt-1 inline-block text-base font-semibold text-ink underline underline-offset-2", FOCUS_OUTLINE)}
      >
        {copy("step4.manage.link")}
      </Link>
    </section>
  );
}

const PHONE_MARKER = "@@PHONE@@";

/** `step4.contact` with the phone number in tabular mono digits (the number sits in the middle of the sentence). */
function ContactSentence({ phoneNumber }: { phoneNumber: string }) {
  const [before, after] = copy("step4.contact", { phoneNumber: PHONE_MARKER }).split(PHONE_MARKER);
  return (
    <>
      {before}
      <span className="font-mono tabular-nums">{phoneNumber}</span>
      {after}
    </>
  );
}
