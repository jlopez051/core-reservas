"use client";

import Link from "next/link";
import { useState } from "react";
import { PrimaryButton } from "@/components/public/primary-button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { apiPost, isApiRequestError } from "@/lib/api-client";
import { getManagedWhenParts, managedStatusKey, telHref } from "@/lib/booking-manage";
import { copy } from "@/lib/public-copy";
import { cn } from "@/lib/utils";
import type { ManagedBookingDto } from "@/types/public";

type CancelState = "idle" | "confirming" | "cancelling" | "done" | "error";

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
 * @param initialBooking the DTO the Server Component already read with the same token
 * @param token the raw path segment, sent back as is to `POST /api/public/bookings/:token/cancel`
 */
export function ManageBookingPanel({ initialBooking, token }: { initialBooking: ManagedBookingDto; token: string }) {
  const [booking, setBooking] = useState(initialBooking);
  const [cancelState, setCancelState] = useState<CancelState>("idle");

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
      </div>

      {isActive && booking.cancel.allowed ? (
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
            <button
              type="button"
              onClick={() => setCancelState("confirming")}
              className={cn("mt-4 h-13 min-h-11 w-full rounded-sm border border-border px-4 text-base font-semibold text-ink sm:w-auto", FOCUS_OUTLINE)}
            >
              {copy("manage.cancel.cta")}
            </button>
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
