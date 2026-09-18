import { useEffect, useRef, useState } from "react";
import { PrimaryButton } from "@/components/public/primary-button";
import { HoneypotField } from "@/components/public/honeypot-field";
import { ErrorBanner } from "@/components/public/error-banner";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { isValidEmailFormat } from "@/lib/email-format";
import type { BookingErrorCopy } from "@/lib/booking-error-copy";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

export interface ContactFormValues {
  name: string;
  phoneNumber: string;
  /** Hito 9, Fase B: OPTIONAL. Empty string = not provided (the caller omits
   * the key from the POST body). Never required — the "solo 2 datos"
   * promise (`08c` H1) stays intact. */
  email: string;
  website: string;
}

/** Paso 3 — Formulario de contacto (`08c`/`08d` section 8; optional email
 * field added in Hito 9, Fase B with the exact copy of `09b` section 0.2). */
export function Step3Contact({
  tenant,
  service,
  resource,
  slot,
  onChangeSelection,
  submitting,
  submitError,
  onErrorAction,
  onDismissError,
  values,
  onChangeValues,
  onSubmit,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resource: PublicResourceDto | null;
  slot: string;
  onChangeSelection: () => void;
  submitting: boolean;
  submitError: BookingErrorCopy | null;
  /** Click handler for the case-specific recovery button (primary/secondary
   * levels) — its actual effect (retry in place / go to Paso 2 / go to
   * Paso 1) is decided by the caller based on the error code. */
  onErrorAction: () => void;
  /** Click handler for the tertiary "Entendido" dismiss-only cases — always
   * just clears the error, no navigation. */
  onDismissError: () => void;
  values: ContactFormValues;
  onChangeValues: (values: ContactFormValues) => void;
  onSubmit: (values: ContactFormValues) => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const { name, phoneNumber, email, website } = values;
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
    onSubmit({ ...values, email: trimmedEmail });
  }

  return (
    <section className="mt-8">
      <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
        Casi listo — solo dos datos
      </h2>

      <div className="mt-6 flex items-center justify-between gap-3 rounded-md bg-muted p-4">
        <p className="text-sm text-ink">
          {service.name}
          {resource ? ` · ${resource.name}` : ""} · a las {slot}
        </p>
        <button
          type="button"
          onClick={onChangeSelection}
          aria-label="Cambiar servicio y horario elegidos"
          className="min-h-11 shrink-0 px-2 text-sm font-medium text-ink underline outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
        >
          Cambiar
        </button>
      </div>

      {submitError ? (
        <ErrorBanner copy={submitError} onAction={onErrorAction} onDismiss={onDismissError} />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <div>
          <label htmlFor="portal-name" className="text-sm font-medium text-ink">
            Tu nombre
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
            className="mt-1.5 h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-ink outline-none focus:border-brand-primary focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
          />
          {nameError ? (
            <p id="portal-name-error" className="mt-1 text-[13px] text-destructive">
              Escribe tu nombre para continuar.
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="portal-phone" className="text-sm font-medium text-ink">
            Tu teléfono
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
            aria-describedby="portal-phone-hint"
            className="mt-1.5 h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-ink outline-none focus:border-brand-primary focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
          />
          <p id="portal-phone-hint" className="mt-1 text-[13px] text-ink-muted">
            Te contactaremos a este número si el negocio necesita confirmar algo contigo.
          </p>
          {phoneError ? (
            <p className="mt-1 text-[13px] text-destructive">Escribe tu teléfono para continuar.</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="portal-email" className="text-sm font-medium text-ink">
            Tu email (opcional)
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
            className="mt-1.5 h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-ink outline-none focus:border-brand-primary focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
          />
          <p id="portal-email-hint" className="mt-1 text-[13px] text-ink-muted">
            Te avisamos por aquí en cuanto {tenant.name} confirme o no pueda con tu horario.
          </p>
          {emailError ? (
            <p id="portal-email-error" className="mt-1 text-[13px] text-destructive">
              Revisa tu email (por ejemplo, nombre@correo.com) o déjalo en blanco.
            </p>
          ) : null}
        </div>

        <p className="text-[13px] text-ink-muted">
          No necesitas crear ninguna cuenta. Tu teléfono es cómo {tenant.name} te identifica.
        </p>
        <p className="text-[13px] text-ink-muted">
          Tu número solo lo verá {tenant.name} para gestionar tu reserva.
        </p>

        <HoneypotField value={website} onChange={(next) => onChangeValues({ ...values, website: next })} />

        <PrimaryButton type="submit" loading={submitting} disabled={!canSubmit}>
          Enviar solicitud de reserva
        </PrimaryButton>

        <p className="text-center text-xs text-ink-muted">
          Al enviarla, tu horario queda solicitado. {tenant.name} la confirmará después de revisarla.
        </p>
      </form>
    </section>
  );
}
