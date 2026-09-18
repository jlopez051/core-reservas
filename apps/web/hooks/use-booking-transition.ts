"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BookingDto, BookingStatus, BookingTransitionHandler } from "@/types/booking";

/** Which request was just resolved — drives the inline micro-confirmation
 * ("Solicitud confirmada" / "Solicitud rechazada", `09a` section 5.3). */
export type TransitionFeedback = "CONFIRMED" | "CANCELLED";

export interface BookingTransitionState {
  /** `true` from the click until the `PATCH` settles. The optimistic status
   * is already visible by then (`09a` section 5.4); this only gates the
   * buttons so a 2nd, racing transition cannot start on a status the server
   * has not confirmed yet. */
  inFlight: boolean;
  /** Final user-facing error copy (already reverted), `null` when none. */
  error: string | null;
  /** Set ONLY after the server confirmed a `PENDING` -> `CONFIRMED`/
   * `CANCELLED` transition (honest: never claims success before the `PATCH`
   * answers), cleared after `feedbackMs`. */
  feedback: TransitionFeedback | null;
  run: (nextStatus: BookingStatus) => Promise<void>;
  clearError: () => void;
}

/**
 * Per-booking transition state machine shared by `booking-agenda-view.tsx`
 * (card) and `booking-calendar-view.tsx` (HoverCard) — Hito 9, Fase B. The
 * OPTIMISTIC part (repaint first, `PATCH` second, revert on failure) lives
 * in the dashboard's single `handleTransition`
 * (`app/(dashboard)/page.tsx`); this hook only tracks the local UI state
 * around it (in-flight / error / micro-confirmation), so both views agree.
 *
 * @param booking - the booking as currently rendered (may already carry an
 *   optimistic status).
 * @param onTransition - the shared handler; resolves with a
 *   `BookingTransitionResult`, never rejects.
 * @param feedbackMs - how long the micro-confirmation stays (1.5s in the
 *   Agenda per `09a` 5.3; the HoverCard passes 1.2s per `09a` section 6).
 * @param onFeedbackEnd - called when the micro-confirmation expires (the
 *   HoverCard uses it to release its "hold open" lock).
 * @param onFailure - called when a transition failed and was reverted.
 */
export function useBookingTransition(
  booking: BookingDto,
  onTransition: BookingTransitionHandler,
  feedbackMs: number,
  onFeedbackEnd?: () => void,
  onFailure?: () => void,
): BookingTransitionState {
  const [inFlight, setInFlight] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<TransitionFeedback | null>(null);
  const inFlightRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const run = useCallback(
    async (nextStatus: BookingStatus) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setInFlight(true);
      setError(null);
      setFeedback(null);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);

      const wasPending = booking.status === "PENDING";
      const result = await onTransition(booking, nextStatus);

      inFlightRef.current = false;
      setInFlight(false);

      if (result.ok) {
        if (wasPending && (nextStatus === "CONFIRMED" || nextStatus === "CANCELLED")) {
          setFeedback(nextStatus);
          timerRef.current = window.setTimeout(() => {
            setFeedback(null);
            onFeedbackEnd?.();
          }, feedbackMs);
        }
      } else {
        setError(result.message);
        onFailure?.();
      }
    },
    [booking, onTransition, feedbackMs, onFeedbackEnd, onFailure],
  );

  const clearError = useCallback(() => setError(null), []);

  return { inFlight, error, feedback, run, clearError };
}
