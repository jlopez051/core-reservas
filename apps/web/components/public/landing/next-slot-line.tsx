"use client";

import { useEffect, useState } from "react";
import type { PublicAvailabilityDto } from "@core-reservas/types";
import { apiGet } from "@/lib/api-client";
import { slotToIsoStartTime } from "@/lib/business-hours";
import { cn } from "@/lib/utils";
import { earliestFreeSlot, NEXT_SLOT_CACHE_MS, nextSlotText, planNextSlotSearch } from "@/lib/next-slot";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

interface FoundSlot {
  date: string;
  slot: string;
  /** Start instant, so a cached slot that has already passed is never shown. */
  startIso: string;
  foundAt: number;
}

function cacheKey(slug: string): string {
  return `next-slot:${slug}`;
}

function readCache(slug: string, now: number): FoundSlot | null {
  try {
    const raw = window.sessionStorage.getItem(cacheKey(slug));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<FoundSlot>;
    if (
      typeof value.date !== "string" ||
      typeof value.slot !== "string" ||
      typeof value.startIso !== "string" ||
      typeof value.foundAt !== "number" ||
      now - value.foundAt > NEXT_SLOT_CACHE_MS ||
      Date.parse(value.startIso) <= now
    ) {
      return null;
    }
    return { date: value.date, slot: value.slot, startIso: value.startIso, foundAt: value.foundAt };
  } catch {
    return null;
  }
}

function writeCache(slug: string, found: FoundSlot): void {
  try {
    window.sessionStorage.setItem(cacheKey(slug), JSON.stringify(found));
  } catch {
    // Private mode or storage blocked: the next visit simply searches again.
  }
}

/**
 * "Próxima hora para reservar: ..." under the hero buttons (Hito 25b, F6), when the business turned it on. Searches day by
 * day with the public availability endpoint (see `lib/next-slot.ts` for the caps) and reuses the answer for 10
 * minutes in `sessionStorage`. Shows nothing while searching, when nothing is free in the window or when a request
 * fails; the line keeps its height so the hero does not jump.
 */
export function NextSlotLine({
  tenant,
  resources,
  services,
  onDark = false,
  centered = false,
}: {
  tenant: Pick<PublicTenantDto, "slug" | "businessHours" | "timezone" | "closures">;
  resources: readonly PublicResourceDto[];
  services: readonly PublicServiceDto[];
  onDark?: boolean;
  centered?: boolean;
}) {
  const [found, setFound] = useState<FoundSlot | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = readCache(tenant.slug, Date.now());
      if (cached) {
        if (active) setFound(cached);
        return;
      }
      const now = new Date();
      for (const day of planNextSlotSearch(tenant, resources, services, now)) {
        const busy = await Promise.all(
          day.checks.map((check) =>
            apiGet<PublicAvailabilityDto>(
              `/api/public/tenants/${encodeURIComponent(tenant.slug)}/availability?${new URLSearchParams({ resourceId: check.resourceId, date: day.date }).toString()}`,
            )
              .then((data) => data.busy)
              .catch(() => null),
          ),
        );
        if (!active) return;
        if (busy.every((item) => item === null)) {
          // Every request failed (rate limit, network): stop rather than keep asking.
          return;
        }
        const slot = earliestFreeSlot(day, busy, tenant.timezone, now);
        if (slot) {
          const result = { date: day.date, slot, startIso: slotToIsoStartTime(slot, tenant.timezone, now, day.daysAhead), foundAt: Date.now() };
          writeCache(tenant.slug, result);
          setFound(result);
          return;
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [tenant, resources, services]);

  const text = found ? nextSlotText(found.date, found.slot, tenant.timezone) : null;
  return (
    <p className={cn("mt-4 min-h-5 text-sm font-medium", onDark ? "text-current opacity-90" : "text-ink-muted", centered && "text-center")}>
      {text}
    </p>
  );
}
