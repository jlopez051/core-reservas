"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useArmedConfirmation } from "@/hooks/use-armed-confirmation";
import type { BookingTransitionState, TransitionFeedback } from "@/hooks/use-booking-transition";
import { getTransitionAction } from "@/lib/booking-lookups";
import type { BookingStatus } from "@/types/booking";

const FEEDBACK_COPY: Record<TransitionFeedback, { text: string; className: string }> = {
  // `--status-confirmed-foreground` is dark green (0.2 L): legible as TEXT on
  // the card surface. `--status-cancelled-foreground` (the token `09a` 5.3
  // names) is near-white (0.98 L), designed for text ON the red fill — as
  // text on a card it would be invisible, so the rejection message uses
  // `--destructive` (already the token of the "Rechazar" button, `09a`
  // section 3), ~4.6:1 on the card surface. Deviation documented in
  // `docs/hitos/09d_fase_b_frontend.md`.
  CONFIRMED: { text: "✓ Solicitud confirmada", className: "text-status-confirmed-foreground" },
  CANCELLED: { text: "✓ Solicitud rechazada", className: "text-destructive" },
};

/**
 * Shared transition controls for ONE booking (Hito 9, Fase B) — rendered by
 * the Agenda card and by the Calendario HoverCard so both views use the same
 * vocabulary, the same two-click "armed" reject flow (`09a` 5.3) and the
 * same inline feedback (no toast, `09a` section 8).
 *
 * Presentational + local "armed" state only: the request lifecycle
 * (in-flight / error / micro-confirmation) comes in through `transition`
 * (`hooks/use-booking-transition.ts`), owned by the PARENT so it survives
 * this component unmounting (e.g. the card's action row disappears the
 * moment an optimistic `CANCELLED` repaint leaves no valid next status).
 *
 * @param bookingStatus - the CURRENT (possibly optimistic) status.
 * @param nextStatuses - which transitions to offer (Agenda: every valid one;
 *   Calendario: only `CONFIRMED`/`CANCELLED` for a `PENDING` booking).
 * @param transition - state + `run` from `useBookingTransition`.
 */
export function BookingTransitionActions({
  bookingStatus,
  nextStatuses,
  transition,
}: {
  bookingStatus: BookingStatus;
  nextStatuses: readonly BookingStatus[];
  transition: BookingTransitionState;
}) {
  const { inFlight, error, feedback, run } = transition;
  const confirmation = useArmedConfirmation<HTMLDivElement>();
  const { armed, containerRef, arm, dismiss, reset, focusReturnTick } = confirmation;
  const questionId = useId();
  const rejectButtonRef = useRef<HTMLButtonElement>(null);
  const keepButtonRef = useRef<HTMLButtonElement>(null);

  // Focus management (keyboard/screen-reader): when the armed row replaces
  // the normal one the focused "Rechazar" button unmounts, so focus goes to
  // the SAFE option ("No, mantener") — an accidental double Enter cancels
  // the arming instead of rejecting. On an explicit dismissal focus returns
  // to "Rechazar".
  useEffect(() => {
    if (armed) keepButtonRef.current?.focus();
  }, [armed]);
  useEffect(() => {
    if (focusReturnTick > 0) rejectButtonRef.current?.focus();
  }, [focusReturnTick]);

  const feedbackCopy = feedback ? FEEDBACK_COPY[feedback] : null;

  return (
    <>
      {/* Live region: always mounted (so assistive tech registers it BEFORE
          its text changes) and `sr-only` (absolutely positioned), so it adds
          neither height nor a flex `gap` to the parent card. The VISIBLE copy
          below is `aria-hidden` to avoid announcing it twice. */}
      <p aria-live="polite" className="sr-only">
        {feedbackCopy?.text ?? ""}
      </p>

      {/* `empty:hidden`: when there is nothing to show (e.g. a `CANCELLED`
          card with no transitions left) the wrapper collapses entirely. */}
      <div ref={containerRef} className="flex flex-col gap-2 empty:hidden">
        {feedbackCopy && (
          <p aria-hidden="true" className={`text-[13px] font-medium ${feedbackCopy.className}`}>
            {feedbackCopy.text}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-status-cancelled">
            {error}
          </p>
        )}

        {nextStatuses.length > 0 &&
          (armed ? (
            <div role="group" aria-labelledby={questionId} className="flex flex-wrap items-center gap-2">
              <p id={questionId} className="w-full text-xs font-medium text-ink">
                ¿Rechazar esta solicitud?
              </p>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={inFlight}
                onClick={() => {
                  reset();
                  void run("CANCELLED");
                }}
              >
                Sí, rechazar
              </Button>
              <Button ref={keepButtonRef} type="button" variant="outline" size="sm" onClick={dismiss}>
                No, mantener
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" aria-busy={inFlight || undefined}>
              {nextStatuses.map((status) => {
                const action = getTransitionAction(bookingStatus, status);
                return (
                  <Button
                    key={status}
                    ref={action.requiresConfirmation ? rejectButtonRef : undefined}
                    type="button"
                    variant={action.variant}
                    size="sm"
                    aria-label={action.accessibleName}
                    disabled={inFlight}
                    onClick={() => (action.requiresConfirmation ? arm() : void run(status))}
                  >
                    {action.label}
                  </Button>
                );
              })}
            </div>
          ))}
      </div>
    </>
  );
}
