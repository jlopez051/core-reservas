"use client";

import { useEffect, useState } from "react";
import { PortalHeader } from "@/components/public/portal-header";
import { Step1Service } from "@/components/public/step1-service";
import { Step2Schedule } from "@/components/public/step2-schedule";
import { Step3Contact, type ContactFormValues } from "@/components/public/step3-contact";
import { Step4Confirmation } from "@/components/public/step4-confirmation";
import { usePublicTenant } from "@/lib/public-tenant-context";
import { apiGet, apiPost, isApiRequestError } from "@/lib/api-client";
import { slotToIsoStartTime } from "@/lib/business-hours";
import { getBookingErrorCopy, type BookingErrorCopy } from "@/lib/booking-error-copy";
import type {
  CreatePublicBookingRequest,
  PublicBookingResult,
  PublicResourceDto,
  PublicServiceDto,
} from "@/types/public";

type FunnelStep = 1 | 2 | 3 | 4;

/**
 * Client Component state machine for the 4-step public booking funnel
 * (Hito 8, Fase 3 — `08c`/`08d`). The tenant itself comes from
 * `usePublicTenant()` (resolved server-side by `layout.tsx`); this
 * component owns the funnel's own client-side state: which step is active,
 * the service/resource/slot selection, the contact form values, and
 * submission/error state.
 *
 * Uses ONLY the 4 already-existing public endpoints (see the task's hard
 * restriction): `services`/`resources` are fetched once on mount via
 * `lib/api-client.ts` (relative paths, same-origin through
 * `next.config.ts`'s rewrite); the Paso 2 time grid is computed entirely
 * client-side from `tenant.businessHours` + `service.durationMin`
 * (`lib/business-hours.ts`) — there is no availability endpoint, by design
 * (`08c` section 0).
 */
export default function PublicPortalPage() {
  const tenant = usePublicTenant();

  const [step, setStep] = useState<FunnelStep>(1);

  const [services, setServices] = useState<PublicServiceDto[] | null>(null);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [resources, setResources] = useState<PublicResourceDto[] | null>(null);
  const [resourcesLoading, setResourcesLoading] = useState(true);

  const [service, setService] = useState<PublicServiceDto | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState(false);

  const [contactValues, setContactValues] = useState<ContactFormValues>({
    name: "",
    phoneNumber: "",
    email: "",
    website: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<BookingErrorCopy | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = useState<string | null>(null);
  const [confirmedPhoneNumber, setConfirmedPhoneNumber] = useState<string | null>(null);

  /** Re-fetches the services list — used ONLY by the `NOT_FOUND` recovery
   * path (`handleErrorAction` below), called from a click handler, never
   * from an effect body. The initial mount fetch (the effect below) is a
   * separate, inlined call: `react-hooks/set-state-in-effect` flags ANY
   * call — direct or indirect — to a function that can call `setState`
   * synchronously from inside an effect body, so sharing one helper
   * between "on mount" (loading already defaults to `true`, no need to set
   * it again) and "on retry" (must flip loading back to `true` explicitly)
   * would trip that rule for the mount case. */
  const fetchServices = () => {
    setServicesLoading(true);
    apiGet<PublicServiceDto[]>(`/api/public/tenants/${tenant.slug}/services`)
      .then((data) => setServices(data))
      .catch(() => setServices([]))
      .finally(() => setServicesLoading(false));
  };

  useEffect(() => {
    apiGet<PublicServiceDto[]>(`/api/public/tenants/${tenant.slug}/services`)
      .then((data) => setServices(data))
      .catch(() => setServices([]))
      .finally(() => setServicesLoading(false));
    apiGet<PublicResourceDto[]>(`/api/public/tenants/${tenant.slug}/resources`)
      .then((data) => setResources(data))
      .catch(() => setResources([]))
      .finally(() => setResourcesLoading(false));
  }, [tenant.slug]);

  // Auto-select the sole resource, or default to the first one, so a
  // resourceId is always available to submit — the chip row itself only
  // renders when `resources.length > 1` (`08d` section 7.1). Computed at
  // render time (not synced via an effect + extra state): `selectedResourceId`
  // only ever holds an EXPLICIT user override from `onSelectResource`.
  const defaultResourceId = resources && resources.length > 0 ? resources[0].id : null;
  const effectiveResourceId = selectedResourceId ?? defaultResourceId;

  const selectedResource = resources?.find((r) => r.id === effectiveResourceId) ?? null;

  function handleSelectService(nextService: PublicServiceDto) {
    setService(nextService);
    setSelectedSlot(null);
    setConflictError(false);
    setStep(2);
  }

  function handleSelectSlot(slot: string) {
    setConflictError(false);
    setSelectedSlot(slot);
    setStep(3);
  }

  async function attemptSubmit(values: ContactFormValues) {
    if (!service || !selectedSlot || !effectiveResourceId) {
      return;
    }
    setContactValues(values);
    setSubmitting(true);
    setSubmitError(null);
    setSubmitErrorCode(null);

    // `email` is OPTIONAL (Hito 9, Fase B): the key is omitted entirely when
    // blank — an empty string would fail the backend's `z.string().email()`
    // with `400`, unlike an absent key.
    const email = values.email.trim();
    const payload: CreatePublicBookingRequest = {
      name: values.name,
      phoneNumber: values.phoneNumber,
      resourceId: effectiveResourceId,
      serviceId: service.id,
      // Hito 9 fix (`09h`): the slot is a `Tenant.timezone` wall-clock time.
      startTime: slotToIsoStartTime(selectedSlot, tenant.timezone),
      ...(email.length > 0 ? { email } : {}),
      website: values.website,
    };

    try {
      await apiPost<PublicBookingResult>(`/api/public/tenants/${tenant.slug}/bookings`, payload);
      setConfirmedPhoneNumber(values.phoneNumber);
      setStep(4);
    } catch (err) {
      const code = isApiRequestError(err) ? err.code : "NETWORK_ERROR";
      if (code === "CONFLICT") {
        setSelectedSlot(null);
        setConflictError(true);
        setStep(2);
      } else {
        setSubmitErrorCode(code);
        setSubmitError(getBookingErrorCopy(code));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleErrorAction() {
    switch (submitErrorCode) {
      case "VALIDATION_ERROR":
      // Hito 9 fix (`09h`): same recovery as a stale slot — pick another time.
      case "OUTSIDE_BUSINESS_HOURS":
      // Hito 12 M2 (F-1): request beyond the advance limit — same recovery.
      case "BOOKING_TOO_FAR_AHEAD":
        setSelectedSlot(null);
        setSubmitError(null);
        setSubmitErrorCode(null);
        setStep(2);
        return;
      case "NOT_FOUND":
        setService(null);
        setSelectedResourceId(null);
        setSelectedSlot(null);
        setSubmitError(null);
        setSubmitErrorCode(null);
        setStep(1);
        fetchServices();
        return;
      default:
        // Network/5xx: "Reintentar" — resubmit the same, preserved values.
        setSubmitError(null);
        setSubmitErrorCode(null);
        void attemptSubmit(contactValues);
    }
  }

  function handleDismissError() {
    setSubmitError(null);
    setSubmitErrorCode(null);
  }

  return (
    <>
      <PortalHeader tenant={tenant} step={step} />

      <main className="mx-auto w-full max-w-[640px] px-4 pb-12">
        {step === 1 ? (
          <Step1Service
            tenant={tenant}
            services={services}
            loading={servicesLoading}
            onSelect={handleSelectService}
          />
        ) : null}

        {step === 2 && service ? (
          <Step2Schedule
            tenant={tenant}
            service={service}
            resources={resources}
            loading={resourcesLoading}
            selectedResourceId={effectiveResourceId}
            onSelectResource={setSelectedResourceId}
            selectedSlot={selectedSlot}
            onSelectSlot={handleSelectSlot}
            conflictError={conflictError}
            onDismissConflict={() => setConflictError(false)}
          />
        ) : null}

        {step === 3 && service && selectedSlot ? (
          <Step3Contact
            tenant={tenant}
            service={service}
            resource={selectedResource}
            slot={selectedSlot}
            onChangeSelection={() => setStep(2)}
            submitting={submitting}
            submitError={submitError}
            onErrorAction={handleErrorAction}
            onDismissError={handleDismissError}
            values={contactValues}
            onChangeValues={setContactValues}
            onSubmit={attemptSubmit}
          />
        ) : null}

        {step === 4 && service && selectedSlot && confirmedPhoneNumber ? (
          <Step4Confirmation
            tenant={tenant}
            service={service}
            resource={selectedResource}
            slot={selectedSlot}
            phoneNumber={confirmedPhoneNumber}
          />
        ) : null}
      </main>
    </>
  );
}
