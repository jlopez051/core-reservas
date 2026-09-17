/**
 * API-local type definitions.
 *
 * This folder holds types that are internal to the Express app (HTTP layer
 * concerns, request/response DTOs). Types shared with `apps/web` (or with
 * future consumers such as the WhatsApp bot worker) belong in the central
 * `packages/types` package instead — see root CLAUDE.md, section 5.
 */

/** Shape returned by the health-check endpoint. */
export interface HealthStatus {
  status: "ok";
  uptimeSeconds: number;
  timestamp: string;
}
