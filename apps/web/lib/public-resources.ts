import type { PublicBusinessHours, PublicResourceDto } from "@/types/public";

/**
 * Portal helpers for per-resource availability (Hito 21c). The API already
 * sends each resource's bookable hours (business ∩ own); time off is never
 * sent, so a slot inside one is only rejected on submit
 * (`409 RESOURCE_UNAVAILABLE`).
 */

/** Resources that offer `serviceId` (`serviceIds: null` = every service). */
export function resourcesForService<T extends Pick<PublicResourceDto, "serviceIds">>(
  resources: readonly T[],
  serviceId: string,
): T[] {
  return resources.filter((resource) => resource.serviceIds === null || resource.serviceIds.includes(serviceId));
}

/** Hours the slot grid uses for a resource: its own, else the business hours. */
export function bookableHours(
  businessHours: PublicBusinessHours,
  resource: Pick<PublicResourceDto, "workingHours"> | null,
): PublicBusinessHours {
  return resource?.workingHours ?? businessHours;
}
