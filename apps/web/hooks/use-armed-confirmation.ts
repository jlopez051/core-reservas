"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** Blueprint `09a` section 5.3: the armed state reverts by itself after 5s. */
export const ARMED_CONFIRMATION_TIMEOUT_MS = 5000;

export interface ArmedConfirmation<T extends HTMLElement> {
  /** `true` between the 1st click ("Rechazar") and the confirm/dismiss. */
  armed: boolean;
  /** Attach to the element wrapping the whole control (normal + armed rows). */
  containerRef: RefObject<T | null>;
  arm: () => void;
  /** Explicit dismissal (no, keep / Escape): also asks the caller to return
   * focus to the control that armed it (`focusReturnTick` changes). */
  dismiss: () => void;
  /** Silent dismissal (used after the confirming click actually fires). */
  reset: () => void;
  /** Increments every time `dismiss()` is called — the caller runs an effect
   * on it to move focus back to the original button. */
  focusReturnTick: number;
}

/**
 * Inline two-click "armed" confirmation state (Hito 9, Fase B, `09a`
 * section 5.3) shared by the Agenda card and the Calendario HoverCard so
 * both views behave identically (`09a` section 6: "ninguna divergencia de
 * vocabulario entre las dos vistas").
 *
 * Auto-reverts silently when: 5s pass without confirming, `Escape` is
 * pressed while armed, or keyboard/programmatic focus moves OUTSIDE the
 * container (`focusin` on `document` — used instead of `onBlur` because the
 * "Rechazar" button that had focus is UNMOUNTED when the armed row replaces
 * it, and unmount-blur behavior differs across browsers).
 */
export function useArmedConfirmation<T extends HTMLElement>(): ArmedConfirmation<T> {
  const [armed, setArmed] = useState(false);
  const [focusReturnTick, setFocusReturnTick] = useState(0);
  const containerRef = useRef<T | null>(null);

  const reset = useCallback(() => setArmed(false), []);
  const arm = useCallback(() => setArmed(true), []);
  const dismiss = useCallback(() => {
    setArmed(false);
    setFocusReturnTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!armed) return;

    const timer = window.setTimeout(() => setArmed(false), ARMED_CONFIRMATION_TIMEOUT_MS);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setArmed(false);
        setFocusReturnTick((tick) => tick + 1);
      }
    }
    function onFocusIn(event: FocusEvent) {
      const container = containerRef.current;
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setArmed(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [armed]);

  return { armed, containerRef, arm, dismiss, reset, focusReturnTick };
}
