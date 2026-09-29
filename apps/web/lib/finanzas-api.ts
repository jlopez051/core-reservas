import { apiGet } from "@/lib/api-client";
import type { FinanceAnalyticsDto } from "@/types/finance";

/**
 * Fetches `GET /api/analytics/finance` — same `apiGet` envelope-unwrapping
 * helper every other Client Component in this dashboard uses (see
 * `lib/api-client.ts`'s doc comment). Client-side, same-origin, relative
 * URL (never an absolute `http://localhost:4000/...`) so it goes through
 * the `next.config.ts` rewrite and carries the `httpOnly` session cookie
 * automatically — no auth wiring needed here.
 *
 * `recurrenceWindowDays` mirrors the backend's optional
 * `?recurrenceWindowDays=` query param (`16d` §3: the recurrence window
 * "debe ser configurable"); omitted, the backend falls back to its own
 * `DEFAULT_RECURRENCE_WINDOW_DAYS` (90).
 */
export function fetchFinanceAnalytics(recurrenceWindowDays?: number): Promise<FinanceAnalyticsDto> {
  const query = recurrenceWindowDays !== undefined ? `?recurrenceWindowDays=${recurrenceWindowDays}` : "";
  return apiGet<FinanceAnalyticsDto>(`/api/analytics/finance${query}`);
}
