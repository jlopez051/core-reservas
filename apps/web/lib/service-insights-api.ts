import { apiGet } from "@/lib/api-client";
import type { ServiceInsightsDto } from "@/types/service";

/** `GET /api/services/:id/insights` (Hito 23a): everything the service sheet shows. */
export function fetchServiceInsights(serviceId: string): Promise<ServiceInsightsDto> {
  return apiGet<ServiceInsightsDto>(`/api/services/${encodeURIComponent(serviceId)}/insights`);
}
