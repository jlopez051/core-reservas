import type { HealthStatus } from "../types";

/**
 * Business logic for the health-check feature. Kept intentionally trivial:
 * it only reports process uptime, with no dependency on the database or
 * any tenant/business data.
 *
 * @returns the current health status of the API process.
 */
export function getHealthStatus(): HealthStatus {
  return {
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
