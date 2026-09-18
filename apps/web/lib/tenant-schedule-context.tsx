"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TenantScheduleDto } from "@/types/tenant";

/**
 * Client-side access to the tenant's schedule (`Tenant.businessHours`),
 * populated ONCE by `app/(dashboard)/layout.tsx` (Server Component) from the
 * same `GET /api/tenants/:id` response it already uses for branding — same
 * "resolve once at the layout, hand down by context" shape as
 * `lib/session-context.tsx`. `null` means the tenant could not be read (the
 * layout already degrades to neutral branding in that case); consumers must
 * fall back to a default rather than fail.
 */
const TenantScheduleContext = createContext<TenantScheduleDto | null>(null);

export function TenantScheduleProvider({
  schedule,
  children,
}: {
  schedule: TenantScheduleDto | null;
  children: ReactNode;
}) {
  return <TenantScheduleContext.Provider value={schedule}>{children}</TenantScheduleContext.Provider>;
}

/** Returns the tenant schedule, or `null` if unavailable (never throws). */
export function useTenantSchedule(): TenantScheduleDto | null {
  return useContext(TenantScheduleContext);
}
