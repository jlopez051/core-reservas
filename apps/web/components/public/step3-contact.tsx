import { useEffect, useRef, useState } from "react";
import { PrimaryButton } from "@/components/public/primary-button";
import { HoneypotField } from "@/components/public/honeypot-field";
import { ErrorBanner } from "@/components/public/error-banner";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { cn } from "@/lib/utils";
import { isValidEmailFormat } from "@/lib/email-format";
import Link from "next/link";
import { copy } from "@/lib/public-copy";
import { getPrivacyController, privacyHref } from "@/lib/privacy-policy";
import type { BookingErrorCopy } from "@/lib/booking-error-copy";
import type { PublicTenantDto } from "@/types/public";

export interface ContactFormValues {
  name: string;
  phoneNumber: string;
  /** Hito 9, Fase B: OPTIONAL. Empty string = not provided (the caller omits
   * the key from the POST body). Never required - the "solo 2 datos"
   * promise (`08c` H1) stays intact. */
  email: string;
  /** Hito 20f (A3): optional marketing opt-in, unchecked by default. Only
   * offered (and sent) when the customer typed an email. */
  marketingConsent: boolean;
  /** WhatsApp fase 1: optional WhatsApp notices opt-in, unchecked by default.
   * Only offered (and sent) when the business sends WhatsApp notices. */
  whatsappConsent: boolean;
  website: string;
}

/** Text input: 48px, 6px radius, `--border-strong` edge (>= 3:1, `10a` A3/R5), outline focus + brand border (R4). */
const INPUT_CLASS = cn(
  "mt-1.5 h-12 w-full rounded-sm border border-border-strong bg-surface px-3 text-base text-ink hover:border-ink-muted focus:border-brand-primary aria-invalid:border-destructive",
  FOCUS_OUTLINE,
);

/**
 * Step 3 - contact form (`10a` 3.3, Hito 12 M5; optional email field of Hito 9 Fase B with the exact copy
 * of `09b` section 0.2). The service/schedule summary is NOT drawn here any more: it is the persistent
 * receipt ("Tu solicitud", `ticket-summary.tsx`) with a "Cambiar" per line. The expectation sentence
 * ("Al enviarla, tu horario queda solicitado...") sits ABOVE the CTA at 14px `--ink` (`10a` K8: it is read
 * before pressing, which is what stops the customer believing the booking is already made), and the CTA
 * block is `position: sticky` to the bottom edge on mobile (not `fixed`, so it does not fight the iOS
 * virtual keyboard). The `<form>` is `relative`: the honeypot is `position: absolute`.
 */
export function Step3Contact({
  tenant,
  submitting,
  submitError,
  onErrorAction,
  onDismissError,
  values,
  onChangeValues,
  onSubmit,
}: {
  tenant: PublicTenantDto;
  submitting: boolean;
  submitError: BookingErrorCopy | null;
  /** Click handler for the case-specific recovery button (primary/secondary
   * levels) - its actual effect (retry in place / go to Paso 2 / go to
   * Paso 1) is decided by the caller based on the error code. */
  onErrorAction: () => void;
  /** Click handler for the tertiary "Entendido" dismiss-only cases - always
   * just clears the error, no navigation. */
  onDismissError: () => void;
  values: ContactFormValues;
  onChangeValues: (values: ContactFormValues) => void;
  onSubmit: (values: ContactFormValues) => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const tenantName = tenant.name;
  const { name, phoneNumber, email, marketingConsent, whatsappConsent, website } = values;
  const [touched, setTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const nameError = touched && name.trim().length === 0;
  const phoneError = touched && phoneNumber.trim().length === 0;
  // Format is validated ONLY when the field is filled: blank is always valid.
  const trimmedEmail = email.trim();
  const emailInvalid = trimmedEmail.length > 0 && !isValidEmailFormat(trimmedEmail);
  const emailError = (touched || emailTouched) && emailInvalid;
  const canSubmit = name.trim().length > 0 && phoneNumber.trim().length > 0 && !submitting;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (name.trim().length === 0 || phoneNumber.trim().length === 0) {
      return;
    }
    if (emailInvalid) {
      emailInputRef.current?.focus();
      return;
    }
    onSubmit({
      ...values,
      email: trimmedEmail,
      marketingConsent: trimmedEmail.length > 0 && marketingConsent,
      whatsappConsent: tenant.whatsappNotices && whatsappConsent,
    });
  }

  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
        {copy("step3.h2")}
      </h2>

      {submitError ? <ErrorBanner copy={submitError} onAction={onErrorAction} onDismiss={onDismissError} /> : null}

      <form onSubmit={handleSubmit} noValidate className="relative mt-4 flex flex-col gap-4">
        <div>
          <label htmlFor="portal-name" className="text-sm font-medium text-ink">
            {copy("step3.name.label")}
          </label>
          <input
            id="portal-name"
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            value={name}
            onChange={(e) => onChangeValues({ ...values, name: e.target.value })}
            aria-invalid={nameError || undefined}
            aria-describedby={nameError ? "portal-name-error" : undefined}
            className={INPUT_CLASS}
          />
          {nameError ? <FieldError id="portal-name-error">{copy("step3.name.error")}</FieldError> : null}
        </div>

        <div>
          <label htmlFor="portal-phone" className="text-sm font-medium text-ink">
            {copy("step3.phone.label")}
          </label>
          <input
            id="portal-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            value={phoneNumber}
            onChange={(e) => onChangeValues({ ...values, phoneNumber: e.target.value })}
            aria-invalid={phoneError || undefined}
            aria-describedby={phoneError ? "portal-phone-hint portal-phone-error" : "portal-phone-hint"}
            className={INPUT_CLASS}
          />
          <p id="portal-phone-hint" className="mt-1 text-[13px] text-ink-muted">
            {copy("step3.phone.hint")}
          </p>
          {phoneError ? <FieldError id="portal-phone-error">{copy("step3.phone.error")}</FieldError> : null}
        </div>

        <div>
          <label htmlFor="portal-email" className="text-sm font-medium text-ink">
            {copy("step3.email.label")}
          </label>
          <input
            id="portal-email"
            ref={emailInputRef}
            type="email"
            inputMode="email"
            autoComplete="email"
            enterKeyHint="done"
            value={email}
            onChange={(e) => onChangeValues({ ...values, email: e.target.value })}
            onBlur={() => setEmailTouched(true)}
            aria-invalid={emailError || undefined}
            aria-describedby={emailError ? "portal-email-hint portal-email-error" : "portal-email-hint"}
            className={INPUT_CLASS}
          />
          <p id="portal-email-hint" className="mt-1 text-[13px] text-ink-muted">
            {copy("step3.email.hint", { tenantName })}
          </p>
          {emailError ? <FieldError id="portal-email-error">{copy("step3.email.error")}</FieldError> : null}
        </div>

        {tenant.whatsappNotices ? (
          <label htmlFor="portal-whatsapp-consent" className="flex items-start gap-3 text-[13px] text-ink">
            <input
              id="portal-whatsapp-consent"
              type="checkbox"
              checked={whatsappConsent}
              onChange={(e) => onChangeValues({ ...values, whatsappConsent: e.target.checked })}
              className={cn("mt-0.5 size-5 shrink-0 accent-brand-primary", FOCUS_OUTLINE)}
            />
            <span>{copy("step3.whatsappConsent")}</span>
          </label>
        ) : null}

        {trimmedEmail.length > 0 ? (
          <label htmlFor="portal-marketing-consent" className="flex items-start gap-3 text-[13px] text-ink">
            <input
              id="portal-marketing-consent"
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => onChangeValues({ ...values, marketingConsent: e.target.checked })}
              className={cn("mt-0.5 size-5 shrink-0 accent-brand-primary", FOCUS_OUTLINE)}
            />
            <span>{copy("step3.marketingConsent", { tenantName })}</span>
          </label>
        ) : null}

        <p className="text-[13px] text-ink-muted">{copy("step3.noAccount", { tenantName })}</p>
        <p className="-mt-2 text-[13px] text-ink-muted">{copy("step3.privacy", { tenantName })}</p>
        {/* Hito 22a: first layer of the RGPD art. 13 notice; the full text is one tap away. */}
        <p className="-mt-2 text-[13px] text-ink-muted">
          {copy("step3.privacy.basic", { controller: getPrivacyController(tenant).name })}{" "}
          <Link
            href={privacyHref(tenant.slug)}
            target="_blank"
            className={cn("font-medium text-ink underline underline-offset-2", FOCUS_OUTLINE)}
          >
            {copy("privacy.link")}
          </Link>
        </p>

        <HoneypotField value={website} onChange={(next) => onChangeValues({ ...values, website: next })} />

        {/*
          Mobile: sticky to the bottom edge, full-bleed (-mx cancels the page gutters; -mb-8 cancels the
          container's bottom padding so the bar ends flush with the page). From 1024px it is just the end of the form.
        */}
        <div className="sticky bottom-0 z-10 -mx-4 -mb-8 flex flex-col gap-3 border-t border-border bg-surface px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mb-0 lg:border-0 lg:bg-transparent lg:p-0">
          <p className="text-sm leading-[1.4] text-ink">{copy("step3.expectation", { tenantName })}</p>
          <PrimaryButton type="submit" loading={submitting} loadingLabel={copy("step3.cta.loading")} disabled={!canSubmit}>
            {copy("step3.cta")}
          </PrimaryButton>
        </div>
      </form>
    </section>
  );
}

/**
 * Inline field error (`10a` 7). The message is `--ink`, NOT `--destructive`: on the portal's `--muted` page
 * background `--destructive` text measures 4.38:1 (< 4.5:1, WCAG 1.4.3) - 10a specified it against `--surface`
 * (4.78:1) but the form sits on `--muted`. The error is still signalled without relying on text colour: the
 * destructive border of the field (`aria-invalid`) and this icon (non-text, needs 3:1 - it has 4.38:1).
 */
function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-[13px] font-medium text-ink">
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="mt-px shrink-0 text-destructive">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path d="M8 4.5v4.2M8 11v.2" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      {children}
    </p>
  );
}
