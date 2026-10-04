"use client";

import { isClosureDay } from "@/lib/closures";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ContactFormValues } from "@/components/public/step3-contact";
import { apiGet, apiPost, isApiRequestError } from "@/lib/api-client";
import { getTodayStatus, slotToIsoStartTime } from "@/lib/business-hours";
import { getDayLabelParts } from "@/lib/public-format";
import { getBookingErrorCopy, type BookingErrorCopy } from "@/lib/booking-error-copy";
import { getChromeStep, getStep1View } from "@/lib/public-funnel";
import { resourcesForService } from "@/lib/public-resources";
import type {
  CreatePublicBookingRequest,
  PublicBookingResult,
  PublicResourceDto,
  PublicServiceDto,
  PublicTenantDto,
} from "@/types/public";

export type FunnelStep = 1 | 2 | 3 | 4;

/** Re-evaluates the time-dependent snapshot once a minute (`useSyncExternalStore` only re-renders if the value changed). */
function subscribeToMinuteTick(onChange: () => void): () => void {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

/** What step 4 needs to show what was sent (the email only when the customer gave one). */
export interface SubmittedContact {
  phoneNumber: string;
  email: string | null;
  /** Hito 22a: token of the customer's booking link (`/{slug}/reserva/{token}`). */
  manageToken: string;
}

export interface BookingFunnelOptions {
  /**
   * Hito 20a: a service to start with (the business landing links to `/{slug}/reservar?servicio={id}`).
   * Applied ONCE, after the list loads, and only if that id is in it - otherwise the funnel starts at step 1
   * as usual (a stale or forged id is simply ignored, never an error screen).
   */
  initialServiceId?: string | null;
}

/**
 * State machine of the public booking funnel (Hito 8 Fase 3; Hito 12 M5 "Recibo"; Hito 13 M6 future days),
 * extracted from `app/(public)/[slug]/page.tsx` in Hito 20a so every Mood (and the business landing) renders
 * the SAME logic: steps, service/resource/day/slot selection, contact values, submission and error recovery.
 * EVERY value the customer entered lives here, so going back ("Cambiar") never loses anything.
 *
 * Uses ONLY the 4 existing public endpoints: `services`/`resources` are fetched once on mount; the step 2 grid
 * is computed client-side from `tenant.businessHours` + `service.durationMin` (`lib/business-hours.ts`).
 *
 * @param tenant the public tenant DTO resolved server-side by the portal layout
 * @param options see {@link BookingFunnelOptions}
 * @returns the funnel state plus its handlers (see the object returned at the end)
 */
export function useBookingFunnel(tenant: PublicTenantDto, options: BookingFunnelOptions = {}) {
  const { initialServiceId = null } = options;

  const [step, setStep] = useState<FunnelStep>(1);

  const [services, setServices] = useState<PublicServiceDto[] | null>(null);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesFailed, setServicesFailed] = useState(false);
  const [resources, setResources] = useState<PublicResourceDto[] | null>(null);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [resourcesFailed, setResourcesFailed] = useState(false);

  const [service, setService] = useState<PublicServiceDto | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  // Hito 13 M6: whole TENANT-calendar days from today; `0` = today (the only value the portal offered
  // before M6). Independent of `service`/`selectedResourceId` - changing the day never resets those.
  const [selectedDaysAhead, setSelectedDaysAhead] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState(false);

  const [contactValues, setContactValues] = useState<ContactFormValues>({
    name: "",
    phoneNumber: "",
    email: "",
    marketingConsent: false,
    whatsappConsent: false,
    website: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<BookingErrorCopy | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedContact | null>(null);

  /** Re-fetches a list from a CLICK handler (retry / `NOT_FOUND` recovery). The mount fetch (the effect below) is a
   * separate, inlined call: `react-hooks/set-state-in-effect` flags ANY call - direct or indirect - to a function
   * that can call `setState` synchronously from inside an effect body, so sharing one setter-calling helper
   * between "on mount" (loading already defaults to `true`, no need to set it again) and "on retry" (must flip
   * loading back to `true` explicitly) would trip that rule for the mount case. */
  const fetchServices = () => {
    setServicesLoading(true);
    apiGet<PublicServiceDto[]>(`/api/public/tenants/${tenant.slug}/services`)
      .then((data) => {
        setServices(data);
        setServicesFailed(false);
      })
      .catch(() => setServicesFailed(true))
      .finally(() => setServicesLoading(false));
  };

  const fetchResources = () => {
    setResourcesLoading(true);
    apiGet<PublicResourceDto[]>(`/api/public/tenants/${tenant.slug}/resources`)
      .then((data) => {
        setResources(data);
        setResourcesFailed(false);
      })
      .catch(() => setResourcesFailed(true))
      .finally(() => setResourcesLoading(false));
  };

  useEffect(() => {
    // A failed request is a LOAD ERROR (with retry), never an empty list: an empty list would tell the customer
    // "the business has no services", a false statement (`10b` S1).
    apiGet<PublicServiceDto[]>(`/api/public/tenants/${tenant.slug}/services`)
      .then((data) => setServices(data))
      .catch(() => setServicesFailed(true))
      .finally(() => setServicesLoading(false));
    apiGet<PublicResourceDto[]>(`/api/public/tenants/${tenant.slug}/resources`)
      .then((data) => setResources(data))
      .catch(() => setResourcesFailed(true))
      .finally(() => setResourcesLoading(false));
  }, [tenant.slug]);

  // Every step change starts at the top of the page (immediately, not animated); the step's own heading takes
  // the focus without scrolling (`10a` 7.2).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  // Auto-select the sole resource, or default to the first one, so a
  // resourceId is always available to submit - the chip row itself only
  // renders when `resources.length > 1` (`08d` section 7.1). Computed at
  // render time (not synced via an effect + extra state): `selectedResourceId`
  // only ever holds an EXPLICIT user override from `onSelectResource`.
  //
  // Hito 21c: once a service is chosen, only the resources that offer it are offered (and defaulted to); an
  // explicit choice that does not offer the new service falls back to the default.
  const serviceResources = useMemo(
    () => (resources && service ? resourcesForService(resources, service.id) : resources),
    [resources, service],
  );
  const defaultResourceId = serviceResources && serviceResources.length > 0 ? serviceResources[0].id : null;
  const effectiveResourceId =
    selectedResourceId !== null && serviceResources?.some((r) => r.id === selectedResourceId)
      ? selectedResourceId
      : defaultResourceId;

  const selectedResource = serviceResources?.find((r) => r.id === effectiveResourceId) ?? null;
  // The resource is only a customer-facing choice (and only worth showing in the receipt/summary) when there is more than one.
  const visibleResource = serviceResources && serviceResources.length > 1 ? selectedResource : null;

  // Duration-independent status of TODAY: "closed" / "pastLast" / "open" (`10b` S5). Hito 13 M6: no longer
  // gates step 1 (a day selector exists now, so "today is closed" is not a dead end) - passed straight to
  // `Step1Service` as a non-blocking notice above the (still usable) list instead, see its own doc comment.
  // It depends on the CLOCK, and this component is also server-rendered, so it is read through
  // `useSyncExternalStore`: the server snapshot is always "open" (what the HTML contains), the client snapshot is the
  // real status, and React swaps them after hydration WITHOUT a hydration mismatch (a plain `new Date()` in render would
  // differ between the server render and hydration around a boundary minute). The 60 s tick makes an already-open
  // page notice that the last hour passed.
  const today = useSyncExternalStore(
    subscribeToMinuteTick,
    // Hito 25a: today inside one of the business's closures reads as closed.
    () => (isClosureDay(tenant.closures, tenant.timezone, new Date(), 0) ? "closed" : getTodayStatus(tenant.businessHours, tenant.timezone)),
    () => "open" as const,
  );
  const step1View = getStep1View({ loading: servicesLoading, failed: servicesFailed, services });
  const chromeStep = getChromeStep(step, step1View);

  function handleSelectService(nextService: PublicServiceDto) {
    // Same service again (came back with "Cambiar"): the chosen time is still valid. A different one changes the
    // duration, so the old time may no longer fit: start again from the grid.
    if (service?.id !== nextService.id) {
      setSelectedSlot(null);
    }
    setService(nextService);
    setConflictError(false);
    setStep(2);
  }

  function handleSelectSlot(slot: string) {
    setConflictError(false);
    setSelectedSlot(slot);
    setStep(3);
  }

  /** Hito 13 M6. A slot only means something for the day it was picked on - changing the day clears it,
   * same pattern `handleSelectService` already uses for a different service's duration. */
  function handleSelectDate(daysAhead: number) {
    setSelectedDaysAhead(daysAhead);
    setSelectedSlot(null);
    setConflictError(false);
  }

  // For the receipt (steps 2-4) and the day-aware copy of step 4 - the exact same day-count arithmetic the
  // slot grid itself uses (`lib/business-hours.ts#calendarDayNumber`), so the two can never disagree on
  // which calendar date "the selected day" is. Only ever rendered once `slot`/`step === 4` are set (never
  // during the initial SSR pass, where `selectedDaysAhead` is still its default `0`), so there is nothing
  // here for hydration to mismatch on.
  const selectedDayParts = useMemo(() => getDayLabelParts(new Date(), tenant.timezone, selectedDaysAhead), [tenant.timezone, selectedDaysAhead]);
  const isSelectedDayToday = selectedDaysAhead === 0;

  async function attemptSubmit(values: ContactFormValues) {
    if (!service || !selectedSlot || !effectiveResourceId) {
      return;
    }
    setContactValues(values);
    setSubmitting(true);
    setSubmitError(null);
    setSubmitErrorCode(null);

    // `email` is OPTIONAL (Hito 9, Fase B): the key is omitted entirely when
    // blank - an empty string would fail the backend's `z.string().email()`
    // with `400`, unlike an absent key.
    const email = values.email.trim();
    const payload: CreatePublicBookingRequest = {
      name: values.name,
      phoneNumber: values.phoneNumber,
      resourceId: effectiveResourceId,
      serviceId: service.id,
      // Hito 9 fix (`09h`): the slot is a `Tenant.timezone` wall-clock time. Hito 13 M6: on the selected
      // DAY, not always today (`selectedDaysAhead`).
      startTime: slotToIsoStartTime(selectedSlot, tenant.timezone, new Date(), selectedDaysAhead),
      ...(email.length > 0 ? { email } : {}),
      // Hito 20f (A3): sent only as an explicit opt-in; absent otherwise.
      ...(email.length > 0 && values.marketingConsent ? { marketingConsent: true } : {}),
      // WhatsApp fase 1: same rule, and only when the business sends WhatsApp notices.
      ...(tenant.whatsappNotices && values.whatsappConsent ? { whatsappConsent: true } : {}),
      website: values.website,
    };

    try {
      const result = await apiPost<PublicBookingResult>(`/api/public/tenants/${tenant.slug}/bookings`, payload);
      setSubmitted({ phoneNumber: values.phoneNumber, email: email.length > 0 ? email : null, manageToken: result.manageToken });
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
      case "BOOKING_TOO_FAR_AHEAD":
        // Hito 13 M6: the picked DAY itself was the problem (beyond the server's real advance limit,
        // which - see `lib/public-advance.ts`'s declared limitation - the client's own picker can only
        // approximate from ITS OWN env var). Reset to today, the one day guaranteed to be within range,
        // rather than leaving an out-of-range day selected.
        setSelectedDaysAhead(0);
        setSelectedSlot(null);
        setSubmitError(null);
        setSubmitErrorCode(null);
        setStep(2);
        return;
      case "VALIDATION_ERROR":
      // Hito 9 fix (`09h`): same recovery as a stale slot - pick another time, same day.
      case "OUTSIDE_BUSINESS_HOURS":
      // Hito 21c: outside the resource's hours or inside a time off it never publishes.
      case "RESOURCE_UNAVAILABLE":
        setSelectedSlot(null);
        setSubmitError(null);
        setSubmitErrorCode(null);
        setStep(2);
        return;
      case "SERVICE_NOT_OFFERED":
        // Hito 21c: the resource stopped offering the service since the list loaded: reload it and pick again.
        setSelectedResourceId(null);
        setSelectedSlot(null);
        setSubmitError(null);
        setSubmitErrorCode(null);
        setStep(2);
        fetchResources();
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
        // Network/5xx: "Reintentar" - resubmit the same, preserved values.
        setSubmitError(null);
        setSubmitErrorCode(null);
        void attemptSubmit(contactValues);
    }
  }

  function handleDismissError() {
    setSubmitError(null);
    setSubmitErrorCode(null);
  }

  // Navigation "back" that never loses data: everything typed/selected stays in this component's state.
  const goToServiceStep = () => setStep(1);
  const goToScheduleStep = () => setStep(2);

  // Hito 20a preselection, applied during render (React's "adjust state when a prop changes" pattern, same as
  // the dashboard's `?booking=` deep link) so it lands in the same paint as the loaded list, without an effect.
  const [preselectionDone, setPreselectionDone] = useState(initialServiceId === null);
  if (!preselectionDone && services !== null) {
    setPreselectionDone(true);
    const match = services.find((candidate) => candidate.id === initialServiceId);
    if (match) {
      setService(match);
      setStep(2);
    }
  }

  return {
    step,
    chromeStep,
    step1View,
    today,
    services,
    servicesLoading,
    resources: serviceResources,
    resourcesLoading,
    resourcesFailed,
    service,
    effectiveResourceId,
    visibleResource,
    selectedDaysAhead,
    selectedDayParts,
    isSelectedDayToday,
    selectedSlot,
    conflictError,
    contactValues,
    submitting,
    submitError,
    submitted,
    fetchServices,
    fetchResources,
    setSelectedResourceId,
    setContactValues,
    dismissConflict: () => setConflictError(false),
    handleSelectService,
    handleSelectSlot,
    handleSelectDate,
    attemptSubmit,
    handleErrorAction,
    handleDismissError,
    goToServiceStep,
    goToScheduleStep,
  };
}

export type BookingFunnel = ReturnType<typeof useBookingFunnel>;
