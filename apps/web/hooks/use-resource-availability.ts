"use client";

import { useEffect, useState } from "react";
import type { BusyInterval, PublicAvailabilityDto } from "@core-reservas/types";
import { apiGet } from "@/lib/api-client";

/** Result of {@link useResourceAvailability}. */
export type ResourceAvailability =
  | { status: "loading" }
  | { status: "ready"; busy: BusyInterval[] }
  /** The request failed: the grid falls back to the bookable hours (the server still rejects a taken slot with 409). */
  | { status: "failed" };

interface Fetched {
  key: string;
  result: ResourceAvailability;
}

/**
 * Hito 22a. Busy intervals of `resourceId` on the tenant-calendar day `date` (`YYYY-MM-DD`), from
 * `GET /api/public/tenants/:slug/availability`. Results are keyed by request, so switching day or resource shows
 * `loading` at once without a synchronous `setState` in the effect, and a late answer for an old key is ignored.
 *
 * @param slug - Tenant slug.
 * @param resourceId - Selected resource; `null` = nothing to ask (no resources).
 * @param date - Target day; `null` = nothing to ask (invalid zone).
 */
export function useResourceAvailability(slug: string, resourceId: string | null, date: string | null): ResourceAvailability {
  const key = resourceId && date ? `${resourceId}|${date}` : null;
  const [fetched, setFetched] = useState<Fetched | null>(null);

  useEffect(() => {
    if (!resourceId || !date || !key) {
      return;
    }
    let active = true;
    const query = new URLSearchParams({ resourceId, date });
    apiGet<PublicAvailabilityDto>(`/api/public/tenants/${encodeURIComponent(slug)}/availability?${query.toString()}`)
      .then((data) => {
        if (active) {
          setFetched({ key, result: { status: "ready", busy: data.busy } });
        }
      })
      .catch(() => {
        if (active) {
          setFetched({ key, result: { status: "failed" } });
        }
      });
    return () => {
      active = false;
    };
  }, [slug, resourceId, date, key]);

  if (key === null) {
    return { status: "ready", busy: [] };
  }
  return fetched?.key === key ? fetched.result : { status: "loading" };
}
