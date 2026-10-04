import { randomUUID } from "node:crypto";
import { BookingStatus, type Tenant, type User } from "@prisma/client";
import type { PublicBookingResult } from "@core-reservas/types";
import { bookingService } from "./booking.service";
import { bookingRepository } from "../repositories/booking.repository";
import { userRepository, type UserCreateData } from "../repositories/user.repository";
import { serviceRepository } from "../repositories/service.repository";
import {
  BookingTooFarAheadError,
  DailyLimitError,
  NotFoundError,
  OutsideBusinessHoursError,
  PendingLimitError,
  ValidationError,
} from "../errors/domain-error";
import { isHoneypotFilled, isNotBeforeClockTolerance, shouldRecordMarketingConsent } from "../validation/public-booking.rules";
import { checkWithinBusinessHours } from "../validation/business-hours.rules";
import { checkWithinAdvanceLimit } from "../validation/booking-advance.rules";
import { parseMaxAdvanceDays } from "../config/security-config";
import { maskPhoneNumber } from "../utils/pii";
import { resolveBookingContactName } from "../validation/booking-contact-name.rules";
import { notificationService } from "./notification.service";
import { buildBookingManageToken } from "../utils/booking-link-url";
import type { CreatePublicBookingInput } from "../schemas/public-booking.schema";
import { readClosures } from "../schemas/closures.schema";
import { isClosedAt } from "../validation/closure.rules";
import { isWhatsAppReady, readWhatsAppSettings } from "../schemas/whatsapp.schema";
import { isWhatsAppPlatformConfigured } from "../config/whatsapp-config";
import { shouldRecordWhatsAppOptIn } from "../validation/whatsapp.rules";

/** Max simultaneous `PENDING` bookings a single `(tenantId, phoneNumber)`
 * pair may hold — CTO memo, "Números exactos" table. */
const MAX_PENDING_BOOKINGS_PER_PHONE = 3;

/** Max bookings a single `(tenantId, phoneNumber)` pair may successfully
 * CREATE within a trailing 24h window — CTO memo, "Números exactos" table.
 * Only counts rows that were actually inserted; attempts blocked by any of
 * the 3 controls never reach this count (they never created a row). */
const MAX_DAILY_BOOKINGS_PER_PHONE = 5;

const DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Max advance, in local days of `Tenant.timezone`, of a public booking
 * (Hito 12 M2, F-1). `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, default 14 (founder
 * approved). Read once at import: an unusable value fails the process start. */
const MAX_ADVANCE_DAYS = parseMaxAdvanceDays(process.env.PUBLIC_BOOKING_MAX_ADVANCE_DAYS);

/** Deliberately narrower than the internal `Booking` DTO: `{status, manageToken}`
 * and nothing else (Hito 22a added the token) — see the class-level doc comment
 * below for why a real result and the honeypot's fake one must look the same. */
export type { PublicBookingResult } from "@core-reservas/types";

/**
 * The honeypot's fake success (Hito 22a): same shape as a real one, with a
 * correctly signed token for a random booking id that does not exist, so its
 * link opens the same "not found" page as any expired link.
 */
function fakeSuccessResult(startTime: Date): PublicBookingResult {
  return { status: BookingStatus.PENDING, manageToken: buildBookingManageToken(randomUUID(), startTime) };
}

/**
 * Business logic for `POST /api/public/tenants/:slug/bookings` (Hito 8,
 * Fase 2 — the system's first unauthenticated WRITE endpoint). Delegates
 * the actual `Booking` creation to `services/booking.service.ts`
 * UNCHANGED; this module only adds the public-surface-specific concerns:
 * clock-tolerance validation, the honeypot, and the two per-phone-number
 * abuse caps (CTO memo + appsec review, hito8-fase2-public-booking-write).
 *
 * Check order (appsec finding F7 — cheapest / no-DB-write checks first,
 * honeypot cuts before ANY read/write):
 * 1. `startTime` clock tolerance (pure, no DB).
 * 2. Honeypot (pure, no DB) — returns the fake-success result immediately,
 *    with ZERO `User`/`Booking` reads or writes, if triggered.
 * 2b. (Hito 12 M2) Advance cap (pure, no DB): `startTime` may be at most
 *    `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (default 14) local days ahead in
 *    `Tenant.timezone`, else `400 BOOKING_TOO_FAR_AHEAD`
 *    (`validation/booking-advance.rules.ts`).
 * 3. `Service` exists and belongs to this tenant (1 read) — needed this
 *    early because, unlike the internal `/api/bookings` contract, the
 *    public contract has no `endTime` field: it is derived here from
 *    `service.durationMin`, so the service row must be resolved before
 *    `bookingService.createBooking` can be called at all. Reuses the same
 *    uniform 404 semantics as `booking.service.ts`'s own
 *    `assertServiceBelongsToTenant` (not exported by that file, so this is
 *    a small, deliberate duplication — see the Hito 8 Fase 2 closing doc
 *    for why `booking.service.ts` itself is never modified).
 * 4. Opening hours (Hito 9 fix, `09h`; pure, no DB write): the derived
 *    `[startTime, endTime)` must lie inside `Tenant.businessHours` on
 *    `Tenant.timezone`, else `400 OUTSIDE_BUSINESS_HOURS`. Runs BEFORE step 5
 *    so a request that is going to be rejected never creates a `User` and
 *    never counts against the `PENDING`/24h caps (those are computed from
 *    `Booking` rows, and none is created). Rules: `validation/business-hours.rules.ts`.
 *    Hito 25a: same `400` for a day inside one of the business's closures
 *    (`Tenant.configJson.closures`, `validation/closure.rules.ts`).
 * 5. Find-or-create the `User` by `(tenantId, phoneNumber)` (reuses
 *    `userRepository`, the same unique index from Hito 4).
 * 6. `PENDING` cap (409 `PENDING_LIMIT_REACHED`), then 24h creation cap
 *    (429 `DAILY_LIMIT_REACHED`) — both computed from a single
 *    `bookingRepository.findMany({tenantId, userId})` call.
 * 7. `bookingService.createBooking(tenantId, {...})`, UNCHANGED — still
 *    re-validates `resourceId`/`Resource`/`Service` active state and runs
 *    the existing anti-overlap transaction.
 *
 * KNOWN RESIDUAL RISK (not one of the 8 numbered appsec findings, found
 * during implementation, same severity class as finding F8): step 4's
 * find-then-create is not atomic. Two near-simultaneous first-time
 * requests for the same new `(tenantId, phoneNumber)` can both read "no
 * existing user" and both attempt `create`, and the loser hits the
 * `(tenantId, phoneNumber)` unique constraint as an unhandled Prisma error
 * (mapped by `error-handler.ts` to a generic 500, not a clean 409). Same
 * risk posture already accepted for the Hito 4 booking anti-overlap
 * check — flagged here for the mandatory second appsec pass, not fixed
 * unilaterally.
 */
export const publicBookingService = {
  /**
   * Hito 8, Fase 4: now takes the full `tenant` (not just `tenantId`) —
   * `tenant.name`/`tenant.timezone` are needed, read-only, to populate the
   * new-booking-pending notification email after a successful create (see
   * the trigger at the bottom of this function). `tenantId` below is kept
   * as a local alias so every existing internal usage stays byte-identical
   * to before this phase.
   */
  async createPublicBooking(tenant: Tenant, input: CreatePublicBookingInput): Promise<PublicBookingResult> {
    const tenantId = tenant.id;

    if (!isNotBeforeClockTolerance(input.startTime)) {
      throw new ValidationError("La fecha y hora de la reserva debe ser futura.");
    }

    if (isHoneypotFilled(input.website)) {
      console.warn(
        `[public-booking] honeypot triggered tenantId=${tenantId} phone=${maskPhoneNumber(input.phoneNumber)}`,
      );
      return fakeSuccessResult(input.startTime);
    }

    // Hito 12 M2 (F-1): advance cap. Pure (no DB), after the honeypot (a bot
    // cannot probe it) and BEFORE the `Service` read, `findOrCreatePublicUser`
    // and the abuse caps, so a rejected far-future request creates nothing and
    // counts against no cap.
    const advanceCheck = checkWithinAdvanceLimit(input.startTime, new Date(), tenant.timezone, MAX_ADVANCE_DAYS);
    if (!advanceCheck.within) {
      // No PII: tenant id, days ahead and the configured limit only.
      console.warn(
        `[public-booking] too far ahead tenantId=${tenantId} daysAhead=${advanceCheck.daysAhead} maxDays=${MAX_ADVANCE_DAYS}`,
      );
      throw new BookingTooFarAheadError(
        "La fecha elegida queda demasiado lejos para solicitarla ahora. Elige un horario más próximo.",
      );
    }

    const service = await serviceRepository.findById(input.serviceId);
    if (!service || service.tenantId !== tenantId) {
      throw new NotFoundError(`Service '${input.serviceId}' not found.`);
    }

    // Hito 9 fix (`09h`): opening-hours gate, deliberately BEFORE
    // `findOrCreatePublicUser` and the abuse caps below. `endTime` is
    // computed once here and reused for the `createBooking` call further down.
    const endTime = new Date(input.startTime.getTime() + service.durationMin * 60_000);
    const hoursCheck = checkWithinBusinessHours(tenant.businessHours, tenant.timezone, input.startTime, endTime);
    if (!hoursCheck.within) {
      // No PII: tenant id + machine-readable reason only.
      console.warn(`[public-booking] outside business hours tenantId=${tenantId} reason=${hoursCheck.reason}`);
      throw new OutsideBusinessHoursError(
        "El horario elegido queda fuera del horario de apertura del negocio. Elige otro horario.",
      );
    }
    // Hito 25a (F7): a day the business closed (holidays, ...). Same error and copy as the opening hours: for
    // the customer both mean "the business does not take that time", and the portal no longer offers it.
    if (isClosedAt(readClosures(tenant.configJson), tenant.timezone, input.startTime)) {
      console.warn(`[public-booking] outside business hours tenantId=${tenantId} reason=CLOSURE`);
      throw new OutsideBusinessHoursError(
        "El negocio está cerrado el día elegido. Elige otra fecha.",
      );
    }

    const user = await findOrCreatePublicUser(tenantId, input.name, input.phoneNumber, input.email);

    const existingBookings = await bookingRepository.findMany({ tenantId, userId: user.id });

    const pendingCount = existingBookings.filter((booking) => booking.status === BookingStatus.PENDING).length;
    if (pendingCount >= MAX_PENDING_BOOKINGS_PER_PHONE) {
      console.warn(
        `[public-booking] pending limit reached tenantId=${tenantId} phone=${maskPhoneNumber(input.phoneNumber)}`,
      );
      throw new PendingLimitError(
        "Ya tienes reservas pendientes de confirmación con este negocio. Espera a que se confirmen antes de solicitar una nueva.",
      );
    }

    const dailyCutoff = Date.now() - DAILY_WINDOW_MS;
    const dailyCount = existingBookings.filter((booking) => booking.createdAt.getTime() >= dailyCutoff).length;
    if (dailyCount >= MAX_DAILY_BOOKINGS_PER_PHONE) {
      console.warn(
        `[public-booking] daily limit reached tenantId=${tenantId} phone=${maskPhoneNumber(input.phoneNumber)}`,
      );
      throw new DailyLimitError(
        "Has alcanzado el límite de solicitudes de reserva para este número en las últimas 24 horas. Inténtalo de nuevo más tarde.",
      );
    }

    const booking = await bookingService.createBooking(tenantId, {
      userId: user.id,
      // Hito 9 fix (`09g`): THIS booking keeps the name typed in THIS form,
      // even when `user` is an existing row (found by phone) that keeps its
      // original name — `findOrCreatePublicUser` never overwrites `User.name`.
      contactName: input.name,
      resourceId: input.resourceId,
      serviceId: input.serviceId,
      startTime: input.startTime,
      endTime,
    });

    // Hito 20f, A3: consent is recorded only once the booking really exists,
    // so a rejected request (caps, overlap) never stores it. A failure here
    // must not turn a created booking into an error response.
    if (shouldRecordMarketingConsent(input.marketingConsent, user.marketingConsent)) {
      try {
        await userRepository.update(tenantId, user.id, {
          marketingConsent: true,
          marketingConsentAt: new Date(),
          marketingConsentSource: "PUBLIC_PORTAL",
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : "unknown error";
        console.error(`[public-booking] could not record marketing consent tenantId=${tenantId} bookingId=${booking.id}: ${reason}`);
      }
    }

    // WhatsApp fase 1: same timing and failure handling as the marketing consent. Only recorded when the business can
    // actually send WhatsApp notices (the portal offers the box only then); a stale form that still sends it for a
    // business that turned WhatsApp off is ignored.
    if (
      isWhatsAppPlatformConfigured(process.env) &&
      isWhatsAppReady(readWhatsAppSettings(tenant.configJson)) &&
      shouldRecordWhatsAppOptIn(input.whatsappConsent, user)
    ) {
      try {
        await userRepository.update(tenantId, user.id, {
          whatsappOptInAt: new Date(),
          whatsappOptInSource: "PUBLIC_PORTAL",
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : "unknown error";
        console.error(`[public-booking] could not record WhatsApp consent tenantId=${tenantId} bookingId=${booking.id}: ${reason}`);
      }
    }

    // Hito 8, Fase 4 — fire-and-forget: intentionally NOT awaited. A
    // slow/failing/misconfigured Resend send must never delay or fail this
    // 201 response; `notificationService.sendNewBookingPendingNotification`
    // never throws (catches every failure internally and logs it without
    // PII), so there is no unhandled-rejection risk either. `void` makes
    // the "deliberately not awaited" intent explicit for readers/linters.
    void notificationService.sendNewBookingPendingNotification({
      tenant,
      service,
      customerName: resolveBookingContactName(booking, user.name),
      bookingId: booking.id,
      startTime: booking.startTime,
    });

    return { status: booking.status, manageToken: buildBookingManageToken(booking.id, booking.startTime) };
  },
};

/** Finds the `User` for this `(tenantId, phoneNumber)` pair, creating one
 * if none exists yet — this endpoint has no login/account concept, so
 * `phoneNumber` is the only identity a public caller can present (root
 * CLAUDE.md's WhatsApp-first vision; no OTP for this MVP, founder
 * decision). See the class-level doc comment for the known non-atomic
 * find-then-create race.
 *
 * `name` is likewise only ever written on CREATE (Hito 9 fix, `09g`): an
 * existing `User` keeps its original name — the name typed in a repeat
 * booking lives in that booking's own `Booking.contactName`, never
 * overwriting the global per-phone record from unauthenticated input.
 *
 * `email` (Hito 9, Fase A) is only ever written on CREATE — if a returning
 * customer's phone number already has a `User` row and they submit a
 * (possibly different) `email` this time, this deliberately does NOT
 * overwrite the existing value. That is explicitly out of this hito's
 * scope (the founder/CTO memo only covers the create path and the separate
 * `PATCH /api/users/:id` an Operator can use to correct it); silently
 * overwriting a customer's contact data from unauthenticated public input
 * on every repeat booking is a bigger behavior change than "add an
 * optional field" and was not asked for. */
async function findOrCreatePublicUser(
  tenantId: string,
  name: string,
  phoneNumber: string,
  email: string | undefined,
): Promise<User> {
  const existing = await userRepository.findByTenantAndPhone(tenantId, phoneNumber);
  if (existing) {
    return existing;
  }

  const data: UserCreateData = { tenantId, name, phoneNumber, ...(email !== undefined ? { email } : {}) };
  return userRepository.create(data);
}
