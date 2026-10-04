import type { BookingStatus } from "@/types/booking";

/**
 * Pure helpers of "Cambiar hora" in the panel (Hito 26d, `PATCH /api/bookings/:id/time`). Mirrors
 * `apps/api/src/validation/booking-reschedule.rules.ts` (keep in sync by hand: the apps share no runtime code).
 */

/** Only active bookings can move; a finished or cancelled one cannot. */
export function canRescheduleBooking(status: BookingStatus): boolean {
  return status === "PENDING" || status === "CONFIRMED";
}

/** End of the moved booking: it keeps its current duration, like the API. */
export function rescheduledEnd(currentStartIso: string, currentEndIso: string, newStart: Date): Date {
  return new Date(newStart.getTime() + (Date.parse(currentEndIso) - Date.parse(currentStartIso)));
}

/** Whole minutes between two ISO instants, for "Duración: 45 min". */
export function bookingDurationMinutes(startIso: string, endIso: string): number {
  return Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000);
}

/**
 * Spanish message for a failed move, by `error.code` and HTTP status (never the backend message, which is in
 * English and may carry ids).
 */
export function rescheduleErrorMessage(code: string | null, status: number | null): string {
  switch (code) {
    case "RESOURCE_UNAVAILABLE":
      return "El recurso no trabaja a esa hora o tiene una ausencia. Elige otra hora.";
    case "SERVICE_NOT_OFFERED":
      return "Este recurso ya no ofrece el servicio de la reserva.";
    case "VALIDATION_ERROR":
      return "La nueva hora debe ser futura.";
    case "NOT_FOUND":
      return "Esta reserva ya no existe.";
    case "CONFLICT":
      return "Esa hora se solapa con otra reserva, o la reserva ha cambiado mientras tanto. Recarga y vuelve a intentarlo.";
    default:
      return status === null ? "No se pudo conectar. Revisa la conexión e inténtalo de nuevo." : "No se pudo cambiar la hora.";
  }
}
