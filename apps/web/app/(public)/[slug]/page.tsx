"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PortalCoverPanel } from "@/components/public/portal-cover-panel";
import { PortalHeader, PortalIntro } from "@/components/public/portal-header";
import { PAGE_CONTAINER } from "@/components/public/styles";
import { Step1Service } from "@/components/public/step1-service";
import { Step2Schedule } from "@/components/public/step2-schedule";
import { Step3Contact, type ContactFormValues } from "@/components/public/step3-contact";
import { Step4Confirmation } from "@/components/public/step4-confirmation";
import { TicketSummary } from "@/components/public/ticket-summary";
import { usePublicTenant } from "@/lib/public-tenant-context";
import { apiGet, apiPost, isApiRequestError } from "@/lib/api-client";
import { getTodayStatus, slotToIsoStartTime } from "@/lib/business-hours";
import { getDayLabelParts } from "@/lib/public-format";
import { getBookingErrorCopy, type BookingErrorCopy } from "@/lib/booking-error-copy";
import { getChromeStep, getStep1View, isFunnelView } from "@/lib/public-funnel";
import type {
  CreatePublicBookingRequest,
  PublicBookingResult,
  PublicResourceDto,
  PublicServiceDto,
} from "@/types/public";

type FunnelStep = 1 | 2 | 3 | 4;

/** Re-evaluates the time-dependent snapshot once a minute (`useSyncExternalStore` only re-renders if the value changed). */
function subscribeToMinuteTick(onChange: () => void): () => void {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

/** What step 4 needs to show what was sent (the email only when the customer gave one). */
interface SubmittedContact {
  phoneNumber: string;
  email: string | null;
}

/**
 * Client Component state machine for the public booking funnel (Hito 8, Fase 3 - `08c`/`08d`; redesigned in
 * Hito 12 M5 as Direction 1 "Recibo", `10a`/`10b`). Steps 1-3 are numbered ("Paso n de 3"); step 4 is the result.
 * The tenant itself comes from `usePublicTenant()` (resolved server-side by `layout.tsx`); this component owns the
 * funnel's own client-side state: which step is active, the service/resource/slot selection, the contact form
 * values, and submission/error state. EVERY value the customer entered lives here, so going back ("Cambiar" on
 * the receipt) never loses anything.
 *
 * Uses ONLY the 4 already-existing public endpoints: `services`/`resources` are fetched once on mount via
 * `lib/api-client.ts` (relative paths, same-origin through `next.config.ts`'s rewrite); the step 2 time grid is
 * computed entirely client-side from `tenant.businessHours` + `service.durationMin` (`lib/business-hours.ts`) -
 * there is no availability endpoint, by design (`08c` section 0). The portal only books TODAY (future dates are
 * milestone M6) and every screen says so.
 */
export default function PublicPortalPage() {
  const tenant = usePublicTenant();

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
  const defaultResourceId = resources && resources.length > 0 ? resources[0].id : null;
  const effectiveResourceId = selectedResourceId ?? defaultResourceId;

  const selectedResource = resources?.find((r) => r.id === effectiveResourceId) ?? null;
  // The resource is only a customer-facing choice (and only worth showing in the receipt/summary) when there is more than one.
  const visibleResource = resources && resources.length > 1 ? selectedResource : null;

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
    () => getTodayStatus(tenant.businessHours, tenant.timezone),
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
      website: values.website,
    };

    try {
      await apiPost<PublicBookingResult>(`/api/public/tenants/${tenant.slug}/bookings`, payload);
      setSubmitted({ phoneNumber: values.phoneNumber, email: email.length > 0 ? email : null });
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

  const showIntro = step === 1 && isFunnelView(step1View);

  return (
    <>
      <PortalHeader tenant={tenant} step={chromeStep} />

      {/*
       * Split-screen (Hito 18, `docs/hitos/18c_portal_splitscreen.md`): a plain, unstyled `<div>`
       * below 1440px (zero effect on mobile OR on today's existing ≥1024px two-column desktop layout
       * — both stay byte-for-byte the same DOM/CSS they were before this hito), becoming a flex row
       * ONLY at `min-[1440px]:`. `16a` §2.1 used "≥1280px" as a rough example; `16b` §1.2/§4 measured
       * that a 50/50 split at that width leaves the form column at ~640px, well under the 960px
       * `10a` §3.3 already ships as the real desktop container, and told Developers to fix it with
       * EITHER a hard minimum width for the form column OR a higher breakpoint (its own words: "elevar
       * el breakpoint de activación por encima de 1280px"). This implementation does both at once by
       * construction: the form column (`<main>` below) is pinned to EXACTLY 960px
       * (`min-[1440px]:w-[960px] min-[1440px]:shrink-0`) — not a percentage, so it can never be
       * narrower than 960px real pixels, matching `10a`'s existing desktop container pixel-for-pixel —
       * and the breakpoint is set to 1440px specifically because 1440 - 960 = 480px, a deliberately
       * chosen minimum width for the image column (below which "split-screen" would read as a sliver,
       * not an immersive half) — verified in real Chromium at 1440/1536/1920px, see `18c`.
       */}
      <div className="min-[1440px]:flex min-[1440px]:items-stretch">
        <PortalCoverPanel
          tenant={tenant}
          className="hidden min-[1440px]:flex min-[1440px]:min-h-[640px] min-[1440px]:min-w-[480px] min-[1440px]:flex-1"
        />

        {/* pb-8 (lg: 12): the step-3 sticky CTA bar cancels it with a negative bottom margin on mobile. */}
        <main
          className={`${PAGE_CONTAINER} pb-8 lg:pb-12 min-[1440px]:mx-0 min-[1440px]:w-[960px] min-[1440px]:max-w-[960px] min-[1440px]:shrink-0 min-[1440px]:grow-0 min-[1440px]:basis-[960px]`}
        >
          {showIntro ? <PortalIntro tenantName={tenant.name} /> : null}

          <div className="mt-4 grid gap-4 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6">
            {/* The receipt comes first in the DOM (above the step on mobile) and moves to the right column from 1024px. */}
            {chromeStep !== null ? (
              <div className="lg:sticky lg:top-4 lg:order-2">
                <TicketSummary
                  step={chromeStep}
                  service={service}
                  resource={visibleResource}
                  slot={step >= 3 ? selectedSlot : null}
                  isToday={isSelectedDayToday}
                  dayParts={selectedDayParts}
                  phoneNumber={step === 4 ? (submitted?.phoneNumber ?? null) : null}
                  email={step === 4 ? (submitted?.email ?? null) : null}
                  onChangeService={step === 2 || step === 3 ? goToServiceStep : null}
                  onChangeTime={step === 3 ? goToScheduleStep : null}
                />
              </div>
            ) : null}

            <div className="min-w-0 lg:order-1">
              {step === 1 ? (
                <Step1Service
                  tenant={tenant}
                  view={step1View}
                  todayStatus={today}
                  services={services}
                  retrying={servicesLoading}
                  onRetry={fetchServices}
                  onSelect={handleSelectService}
                />
              ) : null}

              {step === 2 && service ? (
                <Step2Schedule
                  tenant={tenant}
                  service={service}
                  resources={resources}
                  loading={resourcesLoading}
                  loadFailed={resourcesFailed}
                  onRetryResources={fetchResources}
                  selectedResourceId={effectiveResourceId}
                  onSelectResource={setSelectedResourceId}
                  selectedDaysAhead={selectedDaysAhead}
                  onSelectDate={handleSelectDate}
                  selectedSlot={selectedSlot}
                  onSelectSlot={handleSelectSlot}
                  conflictError={conflictError}
                  onDismissConflict={() => setConflictError(false)}
                  onChangeService={goToServiceStep}
                />
              ) : null}

              {step === 3 && service && selectedSlot ? (
                <Step3Contact
                  tenant={tenant}
                  submitting={submitting}
                  submitError={submitError}
                  onErrorAction={handleErrorAction}
                  onDismissError={handleDismissError}
                  values={contactValues}
                  onChangeValues={setContactValues}
                  onSubmit={attemptSubmit}
                />
              ) : null}

              {step === 4 && service && selectedSlot && submitted ? (
                <Step4Confirmation
                  tenant={tenant}
                  service={service}
                  resource={visibleResource}
                  slot={selectedSlot}
                  daysAhead={selectedDaysAhead}
                  dayParts={selectedDayParts}
                  phoneNumber={submitted.phoneNumber}
                  email={submitted.email}
                />
              ) : null}
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
