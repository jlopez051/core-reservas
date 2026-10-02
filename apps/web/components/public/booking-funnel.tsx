"use client";

import { PortalCoverPanel } from "@/components/public/portal-cover-panel";
import { getPortalMood } from "@/components/public/moods/registry";
import { PAGE_CONTAINER } from "@/components/public/styles";
import { Step1Service } from "@/components/public/step1-service";
import { Step2Schedule } from "@/components/public/step2-schedule";
import { Step3Contact } from "@/components/public/step3-contact";
import { Step4Confirmation } from "@/components/public/step4-confirmation";
import { bookingManagePath } from "@/lib/booking-manage";
import { useBookingFunnel } from "@/hooks/use-booking-funnel";
import { usePublicTenant } from "@/lib/public-tenant-context";
import { isFunnelView } from "@/lib/public-funnel";
import { cn } from "@/lib/utils";

/**
 * The public booking funnel page (Hito 8, Fase 3; Direction 1 "Recibo" in Hito 12 M5; future days in Hito 13
 * M6). Since Hito 20a it is pure composition: the state machine lives in `hooks/use-booking-funnel.ts` (shared
 * with any other surface that books, e.g. the business landing), and the chrome, lists, pickers and summary
 * come from the tenant's Mood (`components/public/moods/registry.ts`). Steps 3 and 4 (contact form, result)
 * are shared by every Mood and only pick up its tokens.
 *
 * Hito 20d: moved here from `app/(public)/[slug]/page.tsx` so two routes render it — `/{slug}/reservar`
 * (always, with `?servicio=` as `initialServiceId`) and `/{slug}` (while the tenant has no published landing).
 */
export function BookingFunnel({ initialServiceId }: { initialServiceId: string | null }) {
  const tenant = usePublicTenant();
  const funnel = useBookingFunnel(tenant, { initialServiceId });
  const { Header, Intro, Summary, summaryPlacement, layout } = getPortalMood(tenant.mood);
  const {
    step,
    chromeStep,
    step1View,
    service,
    selectedSlot,
    submitted,
    visibleResource,
    isSelectedDayToday,
    selectedDayParts,
    selectedDaysAhead,
    goToServiceStep,
    goToScheduleStep,
  } = funnel;

  const showIntro = step === 1 && isFunnelView(step1View);
  const aside = summaryPlacement === "aside";

  const summaryProps = {
    service,
    resource: visibleResource,
    slot: step >= 3 ? selectedSlot : null,
    isToday: isSelectedDayToday,
    dayParts: selectedDayParts,
    phoneNumber: step === 4 ? (submitted?.phoneNumber ?? null) : null,
    email: step === 4 ? (submitted?.email ?? null) : null,
    onChangeService: step === 2 || step === 3 ? goToServiceStep : null,
    onChangeTime: step === 3 ? goToScheduleStep : null,
  };
  const summary = chromeStep !== null ? <Summary step={chromeStep} {...summaryProps} /> : null;

  const stepContent = (
    <>
      {step === 1 ? (
        <Step1Service
          tenant={tenant}
          view={step1View}
          todayStatus={funnel.today}
          services={funnel.services}
          retrying={funnel.servicesLoading}
          onRetry={funnel.fetchServices}
          onSelect={funnel.handleSelectService}
        />
      ) : null}

      {step === 2 && service ? (
        <Step2Schedule
          tenant={tenant}
          service={service}
          resources={funnel.resources}
          loading={funnel.resourcesLoading}
          loadFailed={funnel.resourcesFailed}
          onRetryResources={funnel.fetchResources}
          selectedResourceId={funnel.effectiveResourceId}
          onSelectResource={funnel.setSelectedResourceId}
          selectedDaysAhead={selectedDaysAhead}
          onSelectDate={funnel.handleSelectDate}
          selectedSlot={selectedSlot}
          onSelectSlot={funnel.handleSelectSlot}
          conflictError={funnel.conflictError}
          onDismissConflict={funnel.dismissConflict}
          onChangeService={goToServiceStep}
        />
      ) : null}

      {step === 3 && service && selectedSlot ? (
        <Step3Contact
          tenant={tenant}
          submitting={funnel.submitting}
          submitError={funnel.submitError}
          onErrorAction={funnel.handleErrorAction}
          onDismissError={funnel.handleDismissError}
          values={funnel.contactValues}
          onChangeValues={funnel.setContactValues}
          onSubmit={funnel.attemptSubmit}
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
          manageHref={bookingManagePath(tenant.slug, submitted.manageToken)}
        />
      ) : null}
    </>
  );

  // The step-1 intro and the summary laid out by `summaryPlacement`, shared by the "classic" and "column" layouts.
  const formBody = (
    <>
      {showIntro ? <Intro tenantName={tenant.name} /> : null}

      {aside ? (
        <div className="mt-4 grid gap-4 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6">
          {/* The summary comes first in the DOM (above the step on mobile) and moves to the right column from 1024px. */}
          {summary ? <div className="lg:sticky lg:top-4 lg:order-2">{summary}</div> : null}
          <div className="min-w-0 lg:order-1">{stepContent}</div>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-8 lg:mt-8">
          {/* The sentence follows the choice it describes (step 2) and precedes the form it is about (step 3). */}
          {step === 3 ? summary : null}
          <div className="min-w-0">{stepContent}</div>
          {step !== 3 ? summary : null}
        </div>
      )}
    </>
  );

  // Under 1440px the photos become a strip above the first step (nothing when the tenant has none).
  const strip = step === 1 ? <PortalCoverPanel tenant={tenant} variant="strip" className="min-[1440px]:hidden" /> : null;

  if (layout.kind === "column") {
    // Hito 21e: from 1440px the photos run the full page height on the left and the header sits at the top of the
    // 960px form column, lined up with the form. Below 1440px: header, strip and form, as in "classic".
    return (
      <div className="flex min-h-svh flex-col min-[1440px]:flex-row min-[1440px]:items-stretch">
        <PortalCoverPanel tenant={tenant} className="hidden min-[1440px]:block min-[1440px]:min-w-[480px] min-[1440px]:flex-1" />
        <div className="flex min-w-0 flex-1 flex-col min-[1440px]:w-[960px] min-[1440px]:flex-none">
          <Header tenant={tenant} step={chromeStep} />
          {strip}
          <main className={`${PAGE_CONTAINER} flex-1 pb-8 lg:pb-12`}>{formBody}</main>
        </div>
      </div>
    );
  }

  if (layout.kind === "rail") {
    const { Rail } = layout;
    // Hito 21e: from 1440px the Mood's rail (name, photos, steps with what was chosen) replaces the header, the
    // photo panel and the summary; below 1440px the header and the summary (above the step) show as usual.
    return (
      <div className="flex min-h-svh flex-col min-[1440px]:flex-row min-[1440px]:items-stretch">
        <Rail tenant={tenant} step={chromeStep} {...summaryProps} className="hidden min-[1440px]:block min-[1440px]:w-[440px] min-[1440px]:shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-[1440px]:hidden">
            <Header tenant={tenant} step={chromeStep} />
          </div>
          {strip}
          <main className={`${PAGE_CONTAINER} flex-1 pb-8 lg:pb-12 min-[1440px]:mx-0 min-[1440px]:max-w-[880px] min-[1440px]:px-14`}>
            {showIntro ? <Intro tenantName={tenant.name} /> : null}
            <div className="mt-4 flex flex-col gap-4 lg:mt-8">
              {summary}
              <div className="min-w-0">{stepContent}</div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    // Hito 21a: a full-height column, so the image panel reaches the bottom of the screen when the form is short.
    <div className="flex min-h-svh flex-col">
      <Header tenant={tenant} step={chromeStep} />

      {strip}

      {/*
       * Split-screen (Hito 18c, `docs/hitos/18c_portal_splitscreen.md`): a plain `<div>` below 1440px, a flex
       * row from 1440px with the form column pinned to exactly 960px (1440 - 960 = 480px minimum for the
       * cover). Hito 21a: the panel fills the page height and composes the tenant's photos (`portal-cover-panel.tsx`).
       */}
      <div className="flex-1 min-[1440px]:flex min-[1440px]:items-stretch">
        <PortalCoverPanel tenant={tenant} className="hidden min-[1440px]:block min-[1440px]:min-w-[480px] min-[1440px]:flex-1" />

        {/* pb-8 (lg: 12): the step-3 sticky CTA bar cancels it with a negative bottom margin on mobile. */}
        <main
          className={`${PAGE_CONTAINER} pb-8 lg:pb-12 min-[1440px]:mx-0 min-[1440px]:w-[960px] min-[1440px]:max-w-[960px] min-[1440px]:shrink-0 min-[1440px]:grow-0 min-[1440px]:basis-[960px]`}
        >
          {/* "after" Moods (Editorial) read as one centred column of at most 640px at every width. */}
          <div className={cn(!aside && "mx-auto max-w-[640px]")}>{formBody}</div>
        </main>
      </div>
    </div>
  );
}
