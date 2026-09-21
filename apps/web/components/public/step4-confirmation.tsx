import { useEffect, useRef } from "react";
import { PendingStatusBadge } from "@/components/public/status-badge";
import { copy } from "@/lib/public-copy";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 4 - submission result (`10b` section 4, `10a` 3.3; Hito 12 M5). Deliberately NO primary action
 * button - Marketing's approved copy has none ("Diseño no añade un CTA que Marketing no escribió"). The
 * receipt above shows what was sent; this text says it in words, WITH the day ("hoy"), and, only when the
 * customer gave an email, adds the `step4.emailLine` variant (verb "avisaremos", never "confirmaremos",
 * and no promised delay). Left-aligned; the progress bar is the neutral track (no "completed" fill).
 */
export function Step4Confirmation({
  tenant,
  service,
  resource,
  slot,
  phoneNumber,
  email,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resource: PublicResourceDto | null;
  slot: string;
  phoneNumber: string;
  /** Present only if the customer filled the optional email. */
  email: string | null;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const serviceName = resource ? `${service.name} · ${resource.name}` : service.name;

  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className="text-xl leading-[1.3] font-bold text-ink outline-none">
        {copy("step4.h2")}
      </h2>

      <div className="mt-3 flex">
        <PendingStatusBadge />
      </div>

      <p className="mt-4 text-base text-ink">{copy("step4.body", { tenantName: tenant.name, serviceName, time: slot })}</p>

      <p className="mt-3 text-base text-ink">
        <ContactSentence phoneNumber={phoneNumber} />
      </p>

      {email ? <p className="mt-3 text-base text-ink">{copy("step4.emailLine", { email })}</p> : null}

      <p className="mt-3 text-sm text-ink-muted">{copy("step4.noAction")}</p>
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
