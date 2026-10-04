"use client";

import { useMemo, useState } from "react";
import { ErrorBanner } from "@/components/public/error-banner";
import { PrimaryButton } from "@/components/public/primary-button";
import { Step2Schedule } from "@/components/public/step2-schedule";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { apiPost, isApiRequestError } from "@/lib/api-client";
import { getBookingErrorCopy, type BookingErrorCopy } from "@/lib/booking-error-copy";
import { initialRescheduleDaysAhead } from "@/lib/booking-manage";
import { slotToIsoStartTime } from "@/lib/business-hours";
import { MAX_ADVANCE_DAYS } from "@/lib/public-advance";
import { copy } from "@/lib/public-copy";
import { cn } from "@/lib/utils";
import type {
  ManagedBookingDto,
  ManagedBookingRescheduleResult,
  PublicResourceDto,
  PublicServiceDto,
  PublicTenantDto,
} from "@/types/public";

/** What the reschedule picker needs besides the booking; read by the Server Component page. */
export interface RescheduleContext {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resource: PublicResourceDto;
}

/**
 * "Cambiar la hora" on the customer's booking link (Hito 26d). Reuses the funnel's {@link Step2Schedule}
 * (day picker, bookable hours, closures, real availability) for the booking's own resource and service,
 * then `POST /api/public/bookings/:token/reschedule`. The booking's own slot is not shown as taken.
 * Errors are mapped by `error.code` through `lib/booking-error-copy.ts`, never the backend message;
 * `RESCHEDULE_NOT_ALLOWED` (the 24 h window closed meanwhile) is handed back to the panel.
 *
 * @param booking - Current DTO (its `startTime`/`endTime` mark the own slot).
 * @param token - The link token, sent back as is.
 * @param context - Tenant, service and resource as the portal lists them.
 * @param onDone - The moved booking and its new token.
 * @param onClosed - The window closed meanwhile.
 * @param onCancel - Leave without changing.
 */
export function RescheduleBooking({
  booking,
  token,
  context,
  onDone,
  onClosed,
  onCancel,
}: {
  booking: ManagedBookingDto;
  token: string;
  context: RescheduleContext;
  onDone: (result: ManagedBookingRescheduleResult) => void;
  onClosed: () => void;
  onCancel: () => void;
}) {
  const { tenant, service, resource } = context;
  // Opens on the booking's own day (moving it a little is the usual case); today if that day is not offered.
  const [daysAhead, setDaysAhead] = useState(() =>
    initialRescheduleDaysAhead(booking.startTime, tenant.timezone, new Date(), MAX_ADVANCE_DAYS),
  );
  const [slot, setSlot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<BookingErrorCopy | null>(null);
  const resources = useMemo(() => [resource], [resource]);
  const ownBooking = useMemo(() => ({ start: booking.startTime, end: booking.endTime }), [booking.startTime, booking.endTime]);

  async function submit() {
    if (!slot) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const startTime = slotToIsoStartTime(slot, tenant.timezone, new Date(), daysAhead);
      const result = await apiPost<ManagedBookingRescheduleResult>(`/api/public/bookings/${encodeURIComponent(token)}/reschedule`, {
        startTime,
      });
      onDone(result);
    } catch (err) {
      const code = isApiRequestError(err) ? err.code : "NETWORK_ERROR";
      if (code === "RESCHEDULE_NOT_ALLOWED") {
        onClosed();
        return;
      }
      setError(getBookingErrorCopy(code));
      setSubmitting(false);
    }
  }

  function dismissError() {
    setError(null);
    setSlot(null);
  }

  return (
    <div className="mt-5 rounded-md border border-border p-4">
      <p className="text-sm text-ink-muted">{copy("manage.reschedule.note", { tenantName: tenant.name })}</p>
      <div className="mt-3">
        <Step2Schedule
          tenant={tenant}
          service={service}
          resources={resources}
          loading={false}
          loadFailed={false}
          onRetryResources={() => undefined}
          selectedResourceId={resource.id}
          onSelectResource={() => undefined}
          selectedDaysAhead={daysAhead}
          onSelectDate={(next) => {
            setDaysAhead(next);
            setSlot(null);
          }}
          selectedSlot={slot}
          onSelectSlot={setSlot}
          conflictError={false}
          onDismissConflict={() => undefined}
          ownBooking={ownBooking}
        />
      </div>

      {error ? <ErrorBanner copy={error} onAction={error.recovery === "primary" ? submit : dismissError} onDismiss={dismissError} /> : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <PrimaryButton
          loading={submitting}
          loadingLabel={copy("manage.reschedule.loading")}
          disabled={slot === null}
          onClick={submit}
          className="sm:w-auto"
        >
          {copy("manage.reschedule.submit")}
        </PrimaryButton>
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className={cn("h-13 min-h-11 rounded-sm border border-border px-4 text-base font-medium text-ink", FOCUS_OUTLINE)}
        >
          {copy("manage.reschedule.back")}
        </button>
      </div>
    </div>
  );
}
