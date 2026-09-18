"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiGet, isApiRequestError } from "@/lib/api-client";
import { sortPendingOldestFirst } from "@/lib/booking-lookups";
import type { BookingDto } from "@/types/booking";

/**
 * How often the sidebar badge re-reads `GET /api/bookings?status=PENDING`
 * while the tab is visible (Hito 9, Fase B, `09a` section 11.1 left the
 * cadence to Developers). 30s, because:
 * - the badge exists so a NEW request from the public portal (Hito 8)
 *   surfaces without the Operator reloading; more than ~1 minute of latency
 *   would defeat "rapida y fluida" for a business that answers customers live;
 * - the request is one already-existing, tenant-scoped query (no new
 *   endpoint) — 2 req/min per open dashboard tab is negligible next to what
 *   the page itself loads on mount;
 * - polling pauses while `document.visibilityState !== "visible"` (a
 *   forgotten background tab costs nothing) and fires immediately on
 *   `visibilitychange` back to visible, so returning to the tab never shows
 *   a stale count for up to 30s;
 * - it stops for good on `401`/`403` (expired session: the layout guard will
 *   redirect on the next navigation; hammering the API with a dead cookie
 *   helps nobody).
 * Push (SSE/WebSocket) is deliberately NOT used: it would be a new
 * endpoint/infra for a count that is fine at 30s. Revisit if `09a` section
 * 11.4's volume threshold is ever reached.
 */
export const PENDING_POLL_INTERVAL_MS = 30_000;

interface PendingBookingsContextValue {
  /** Every `PENDING` booking of the tenant, oldest request first. */
  pendingBookings: readonly BookingDto[];
  /** `pendingBookings.length` (never day-scoped, unlike the KPI card). */
  count: number;
  /** The request that has waited longest (`createdAt` asc), or `null`. */
  oldest: BookingDto | null;
  /**
   * Optimistically removes `bookingId` from the pending list (the operator
   * just confirmed/rejected it). Returns a `rollback` that puts it back when
   * the `PATCH` fails. Bumps the mutation epoch so an in-flight poll started
   * BEFORE the change cannot resurrect the booking with stale data.
   */
  markResolved: (bookingId: string) => () => void;
  /** Re-reads the pending list from the server now. Never throws. */
  refresh: () => Promise<void>;
}

const PendingBookingsContext = createContext<PendingBookingsContextValue | null>(null);

/**
 * Owns the tenant-wide `PENDING` list for the whole dashboard (mounted once
 * by `app/(dashboard)/layout.tsx`, ABOVE both the sidebar and the page), so
 * the sidebar badge and the Agenda/Calendario actions share ONE source of
 * truth: confirming/rejecting on `/` updates the badge instantly, with no
 * reload and no prop drilling through a Server Component layout.
 *
 * Fetch failures are silent by design — the badge keeps its last known
 * value; it is a convenience signal, not a screen whose failure the operator
 * must act on (the page's own load error stays where it already was).
 */
export function PendingBookingsProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<BookingDto[]>([]);
  const pendingRef = useRef<BookingDto[]>([]);
  const mutationEpochRef = useRef(0);
  const stoppedRef = useRef(false);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const refresh = useCallback(async () => {
    // Loop (not self-recursion): a local optimistic change that lands while a
    // request is in flight makes that response possibly stale — discard it and
    // read again. Bounded by how often the operator acts, not by the network.
    while (!stoppedRef.current) {
      const epoch = mutationEpochRef.current;
      let data: BookingDto[];
      try {
        data = await apiGet<BookingDto[]>("/api/bookings?status=PENDING");
      } catch (err) {
        if (isApiRequestError(err) && (err.status === 401 || err.status === 403)) {
          stoppedRef.current = true;
        }
        return;
      }
      if (epoch !== mutationEpochRef.current) continue;
      setPending(sortPendingOldestFirst(data));
      return;
    }
  }, []);

  const markResolved = useCallback((bookingId: string) => {
    mutationEpochRef.current += 1;
    const snapshot = pendingRef.current.find((booking) => booking.id === bookingId);
    setPending((current) => current.filter((booking) => booking.id !== bookingId));
    return () => {
      mutationEpochRef.current += 1;
      if (!snapshot) return;
      setPending((current) =>
        current.some((booking) => booking.id === snapshot.id)
          ? current
          : sortPendingOldestFirst([...current, snapshot]),
      );
    };
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, PENDING_POLL_INTERVAL_MS);
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refresh();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refresh]);

  const value = useMemo<PendingBookingsContextValue>(
    () => ({
      pendingBookings: pending,
      count: pending.length,
      oldest: pending[0] ?? null,
      markResolved,
      refresh,
    }),
    [pending, markResolved, refresh],
  );

  return <PendingBookingsContext.Provider value={value}>{children}</PendingBookingsContext.Provider>;
}

/** Reads the shared pending-bookings state. Must be called under
 * `PendingBookingsProvider` (`app/(dashboard)/layout.tsx`). */
export function usePendingBookings(): PendingBookingsContextValue {
  const value = useContext(PendingBookingsContext);
  if (!value) {
    throw new Error("usePendingBookings() must be called within a <PendingBookingsProvider> (app/(dashboard)/layout.tsx).");
  }
  return value;
}
