import { apiGet } from "@/lib/api-client";
import type { ResourceInsightsDto, ResourceSummariesDto } from "@/types/resource";

/** `GET /api/resources/:id/insights` (Hito 21b): everything the resource sheet shows. */
export function fetchResourceInsights(resourceId: string): Promise<ResourceInsightsDto> {
  return apiGet<ResourceInsightsDto>(`/api/resources/${encodeURIComponent(resourceId)}/insights`);
}

/** `GET /api/resources/insights` (Hito 21b): figures for each card of `/resources`. */
export function fetchResourceSummaries(): Promise<ResourceSummariesDto> {
  return apiGet<ResourceSummariesDto>("/api/resources/insights");
}
