import { resolveBookingLinkSecret } from "../config/security-config";
import { bookingLinkExpiry, createBookingLinkToken } from "./booking-link-token";

const DEFAULT_PORTAL_BASE_URL = "http://localhost:3000";

/**
 * Token for the customer's booking link (Hito 22a), valid until 7 days after
 * the booking starts. Same token wherever it is built (portal step 4, emails).
 */
export function buildBookingManageToken(bookingId: string, startTime: Date): string {
  return createBookingLinkToken(bookingId, bookingLinkExpiry(startTime), resolveBookingLinkSecret(process.env));
}

/** Absolute portal URL `/{slug}/reserva/{token}` for emails (`PORTAL_BASE_URL`). */
export function buildBookingManageUrl(tenantSlug: string, bookingId: string, startTime: Date): string {
  const base = process.env.PORTAL_BASE_URL ?? DEFAULT_PORTAL_BASE_URL;
  return `${base}/${encodeURIComponent(tenantSlug)}/reserva/${buildBookingManageToken(bookingId, startTime)}`;
}
