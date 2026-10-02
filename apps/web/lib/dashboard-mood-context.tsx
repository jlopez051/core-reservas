"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_MOOD, type Mood } from "@/lib/mood";

/**
 * The tenant's Mood and portal slug, resolved ONCE server-side by `app/(dashboard)/layout.tsx` and handed to
 * Client Components (Hito 20a): the dashboard home picks its `DayOverview` composition from it, the
 * empty states link to the portal, and the Panel cover shows the name, logo and cover photo. Same "resolve at the layout, hand down by context" shape as
 * `lib/tenant-schedule-context.tsx`.
 */
export interface DashboardMoodValue {
  mood: Mood;
  /** `Tenant.slug`; `null` when the tenant could not be read. */
  portalSlug: string | null;
  /** Hito 21a: what the Panel cover (`components/dashboard/panel-cover.tsx`) shows. */
  tenantName: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
}

const DashboardMoodContext = createContext<DashboardMoodValue>({
  mood: DEFAULT_MOOD,
  portalSlug: null,
  tenantName: "",
  logoUrl: null,
  coverImageUrl: null,
});

export function DashboardMoodProvider({ value, children }: { value: DashboardMoodValue; children: ReactNode }) {
  return <DashboardMoodContext.Provider value={value}>{children}</DashboardMoodContext.Provider>;
}

export function useDashboardMood(): DashboardMoodValue {
  return useContext(DashboardMoodContext);
}
