"use client";

import Link from "next/link";
import { useState } from "react";
import { PrimaryButton } from "@/components/public/primary-button";
import { RescheduleBooking, type RescheduleContext } from "@/components/public/reschedule-booking";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { apiPost, isApiRequestError } from "@/lib/api-client";
import { bookingManagePath, getManagedWhenParts, managedStatusKey, telHref } from "@/lib/booking-manage";
import { copy } from "@/lib/public-copy";
import { cn } from "@/lib/utils";
import type { ManagedBookingDto, ManagedBookingRescheduleResult } from "@/types/public";

type CancelState = "idle" | "confirming" | "cancelling" | "done" | "error";
type WhatsAppState = "idle" | "saving" | "done" | "error";

/** Fixed system colours per status (same tokens as the panel), never the tenant's brand. */
const STATUS_STYLE: Record<ManagedBookingDto["status"], { background: string; color: string }> = {
  PENDING: { background: "var(--status-pending)", color: "var(--status-pending-foreground)" },
  CONFIRMED: { background: "var(--status-confirmed)", color: "var(--status-confirmed-foreground)" },
  CANCELLED: { background: "var(--status-cancelled)", color: "var(--status-cancelled-foreground)" },
  COMPLETED: { background: "var(--status-completed)", color: "var(--status-completed-foreground)" },
  NO_SHOW: { background: "var(--status-completed)", color: "var(--status-completed-foreground)" },
};

/**
 * Body of `/{slug}/reserva/{token}` (Hito 22a): the booking summary and, while the API allows it, a
 * two-step cancel (button, then an inline confirmation; no modal). Past the deadline it shows the
 * business's phone instead. All words come from `lib/public-copy.ts`.
 *
 * Hito 26d: "Cambiar la hora" opens {@link RescheduleBooking} when the API allows it and the page could
 * read the service and resource. After a move the URL is replaced with the new token (its expiry follows the
 * booking's new date).
 *
 * WhatsApp fase 1: while the customer receives WhatsApp notices, a text button lets them stop them
 * (`POST /api/public/bookings/:token/whatsapp-opt-out`). It can only withdraw the consent.
 *
 * @param initialBooking the DTO the Server Component already read with the same token
 * @param token the raw path segment, sent back as is to `POST /api/public/bookings/:token/cancel`
 * @param rescheduleContext tenant, service and resource for the time picker; `null` hides the option
 */
export function ManageBookingPanel({
  initialBooking,
  token,
  rescheduleContext,
}: {
  initialBooking: ManagedBookingDto;
  token: string;
  rescheduleContext: RescheduleContext | null;
}) {
  const [booking, setBooking] = useState(initialBooking);
  const [cancelState, setCancelState] = useState<CancelState>("idle");
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduled, setRescheduled] = useState(false);
  const [whatsappState, setWhatsAppState] = useState<WhatsAppState>("idle");

  function handleRescheduled(result: ManagedBookingRescheduleResult) {
    setBooking(result.booking);
    setRescheduling(false);
    setRescheduled(true);
    // Native `replaceState` (Next keeps its router in sync) instead of `router.replace`: a new `[token]`
    // segment would remount this panel and lose the confirmation line.
    window.history.replaceState(null, "", bookingManagePath(result.booking.tenant.slug, result.manageToken));
  }

  function handleRescheduleClosed() {
    setBooking((current) => ({
      ...current,
      cancel: { ...current.cancel, allowed: false, reason: "TOO_LATE" },
      reschedule: { allowed: false },
    }));
    setRescheduling(false);
  }

  const tenantName = booking.tenant.name;
  const when = getManagedWhenParts(booking.startTime, booking.tenant.timezone);
  const deadline = getManagedWhenParts(booking.cancel.deadline, booking.tenant.timezone);
  const phoneHref = booking.businessPhone ? telHref(booking.businessPhone) : null;
  const isActive = booking.status === "PENDING" || booking.status === "CONFIRMED";

  async function cancel() {
    setCancelState("cancelling");
    try {
      const updated = await apiPost<ManagedBookingDto>(`/api/public/bookings/${encodeURIComponent(token)}/cancel`, {});
      setBooking(updated);
      setCancelState("done");
    } catch (err) {
      if (isApiRequestError(err) && err.code === "CANCEL_NOT_ALLOWED") {
        // The window closed or the business changed the booking meanwhile: show the "call us" state.
        setBooking((current) => ({ ...current, cancel: { ...current.cancel, allowed: false, reason: "TOO_LATE" } }));
        setCancelState("idle");
        return;
      }
      setCancelState("error");
    }
  }

  async function optOutOfWhatsApp() {
    setWhatsAppState("saving");
    try {
      const updated = await apiPost<ManagedBookingDto>(`/api/public/bookings/${encodeURIComponent(token)}/whatsapp-opt-out`, {});
      setBooking(updated);
      setWhatsAppState("done");
    } catch {
      setWhatsAppState("error");
    }
  }

  return (
    <>
      <h1 className="mood-heading text-2xl font-semibold text-ink">{copy("manage.title", { tenantName })}</h1>

      <div className="mt-3 flex">
        <span className="inline-flex items-center rounded-md px-3 py-1.5 text-sm font-semibold" style={STATUS_STYLE[booking.status]}>
          {copy(managedStatusKey(booking.status))}
        </span>
      </div>

      <dl className="mt-5 divide-y divide-border rounded-md border border-border">
        <Row label={copy("manage.service")} value={booking.serviceName} />
        {booking.resourceName ? <Row label={copy("manage.resource")} value={booking.resourceName} /> : null}
        {when ? <Row label={copy("manage.date")} value={copy("manage.when", { ...when })} /> : null}
      </dl>

      <div aria-live="polite">
        {cancelState === "done" ? <p className="mt-5 text-base text-ink">{copy("manage.cancel.done", { tenantName })}</p> : null}
        {rescheduled && cancelState !== "done" ? (
          <p className="mt-5 text-base text-ink">{copy("manage.reschedule.done", { tenantName })}</p>
        ) : null}
      </div>

      {rescheduling && rescheduleContext ? (
        <RescheduleBooking
          booking={booking}
          token={token}
          context={rescheduleContext}
          onDone={handleRescheduled}
          onClosed={handleRescheduleClosed}
          onCancel={() => setRescheduling(false)}
        />
      ) : null}

      {isActive && booking.cancel.allowed && !rescheduling ? (
        <div className="mt-5">
          {deadline ? <p className="text-sm text-ink-muted">{copy("manage.cancel.deadline", { ...deadline })}</p> : null}

          {cancelState === "confirming" || cancelState === "cancelling" ? (
            <div className="mt-4 rounded-md border border-border p-4">
              <p className="text-base text-ink">{copy("manage.cancel.confirm")}</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <PrimaryButton
                  loading={cancelState === "cancelling"}
                  loadingLabel={copy("manage.cancel.loading")}
                  onClick={cancel}
                  className="sm:w-auto"
                >
                  {copy("manage.cancel.confirmCta")}
                </PrimaryButton>
                <button
                  type="button"
                  disabled={cancelState === "cancelling"}
                  onClick={() => setCancelState("idle")}
                  className={cn("h-13 min-h-11 rounded-sm border border-border px-4 text-base font-medium text-ink", FOCUS_OUTLINE)}
                >
                  {copy("manage.cancel.keep")}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              {booking.reschedule.allowed && rescheduleContext ? (
                <button
                  type="button"
                  onClick={() => setRescheduling(true)}
                  className={cn("h-13 min-h-11 w-full rounded-sm border border-border px-4 text-base font-semibold text-ink sm:w-auto", FOCUS_OUTLINE)}
                >
                  {copy("manage.reschedule.cta")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setCancelState("confirming")}
                className={cn("h-13 min-h-11 w-full rounded-sm border border-border px-4 text-base font-semibold text-ink sm:w-auto", FOCUS_OUTLINE)}
              >
                {copy("manage.cancel.cta")}
              </button>
            </div>
          )}

          {cancelState === "error" ? (
            <p role="alert" className="mt-3 text-sm text-ink">
              {copy("manage.cancel.error")}
            </p>
          ) : null}
        </div>
      ) : null}

      {isActive && !booking.cancel.allowed ? (
        <div className="mt-5">
          <p className="text-base text-ink">{copy("manage.cancel.tooLate", { tenantName })}</p>
          {booking.businessPhone && phoneHref ? (
            <a
              href={phoneHref}
              className={cn("mt-2 inline-block text-base font-semibold text-ink underline underline-offset-2", FOCUS_OUTLINE)}
            >
              {copy("manage.cancel.callUs", { phone: booking.businessPhone })}
            </a>
          ) : null}
        </div>
      ) : null}

      {booking.whatsappNotices || whatsappState === "done" ? (
        <div className="mt-6 border-t border-border pt-4" aria-live="polite">
          {whatsappState === "done" ? (
            <p className="text-sm text-ink">{copy("manage.whatsapp.done")}</p>
          ) : (
            <>
              <p className="text-sm text-ink-muted">{copy("manage.whatsapp.status")}</p>
              <button
                type="button"
                disabled={whatsappState === "saving"}
                onClick={optOutOfWhatsApp}
                className={cn("mt-1 min-h-11 text-sm font-semibold text-ink underline underline-offset-2", FOCUS_OUTLINE)}
              >
                {whatsappState === "saving" ? copy("manage.whatsapp.loading") : copy("manage.whatsapp.optOut")}
              </button>
              {whatsappState === "error" ? (
                <p role="alert" className="mt-1 text-sm text-ink">
                  {copy("manage.whatsapp.error")}
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {!isActive ? (
        <Link
          href={`/${encodeURIComponent(booking.tenant.slug)}/reservar`}
          className={cn("mt-6 inline-block text-base font-semibold text-ink underline underline-offset-2", FOCUS_OUTLINE)}
        >
          {copy("manage.bookAgain")}
        </Link>
      ) : null}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-4 px-4 py-3">
      <dt className="w-24 shrink-0 text-sm text-ink-muted">{label}</dt>
      <dd className="text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}
