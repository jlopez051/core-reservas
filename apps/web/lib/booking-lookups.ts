import { isValidEmailFormat } from "@/lib/email-format";
import type { BookingDto, BookingStatus } from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";

/**
 * Pure, framework-agnostic helpers for the dashboard (Hito 7, Tanda 2,
 * Fase 4). No React, no fetching — `app/(dashboard)/page.tsx` owns state
 * and calls these; that keeps them trivially testable and reusable by both
 * `booking-agenda-view.tsx` and `booking-calendar-view.tsx`.
 *
 * IMPORTANT (verified against `apps/api/src/repositories/booking.repository.ts`
 * — `findMany()`/`findById()` never pass Prisma's `include`): a `Booking`'s
 * JSON only ever carries `userId`/`resourceId`/`serviceId` as raw foreign
 * keys, never nested objects. `buildUserMap`/`buildResourceMap`/
 * `buildServiceMap` turn the tenant's separately-loaded `User[]`/
 * `Resource[]`/`Service[]` lists (each fetched once by `page.tsx`) into
 * `Map<id, Dto>` lookups so every booking card/event can resolve a name (and
 * a service's price) in O(1) instead of an extra `GET .../:id` per booking
 * (would be N+1 — see the task brief's explicit warning against that).
 */

export function buildUserMap(users: UserDto[]): Map<string, UserDto> {
  return new Map(users.map((user) => [user.id, user]));
}

export function buildResourceMap(resources: ResourceDto[]): Map<string, ResourceDto> {
  return new Map(resources.map((resource) => [resource.id, resource]));
}

export function buildServiceMap(services: ServiceDto[]): Map<string, ServiceDto> {
  return new Map(services.map((service) => [service.id, service]));
}

const FALLBACK_USER_NAME = "Cliente no disponible";
const FALLBACK_RESOURCE_NAME = "Recurso no disponible";
const FALLBACK_SERVICE_NAME = "Servicio no disponible";

/**
 * `GET /api/resources`/`GET /api/services` only ever return `isActive: true`
 * rows by default (verified in Hito 7 Tanda 1, still true here — neither
 * repository's `findMany()` overrides `includeInactive`). A booking made
 * against a resource/service that has since been deactivated therefore has
 * no entry in `resourceMap`/`serviceMap`: these getters fall back to a
 * textual placeholder instead of the caller firing an extra `GET .../:id`
 * per gap (rare case, not the common one — see task brief).
 */
export function getUserName(userMap: Map<string, UserDto>, userId: string): string {
  return userMap.get(userId)?.name ?? FALLBACK_USER_NAME;
}

/**
 * Name to show for a booking's client: the name typed in THAT booking's own
 * form (`Booking.contactName`) or, for rows created before that column
 * existed (`null`), the `User`'s name — `contactName ?? user.name` (Hito 9
 * fix, `09g`). Needed because a `User` is unique per phone number and is
 * shared by every booking made with it, so `user.name` alone may belong to an
 * earlier booking. A blank `contactName` counts as absent. Every view that
 * shows a client's name next to a booking (Agenda, Calendario evento +
 * HoverCard) must use this, never `getUserName` directly.
 *
 * @param booking - the booking (only `contactName`/`userId` are read).
 * @param userMap - `Map<id, UserDto>` built by `buildUserMap`.
 * @returns the booking's own name, else the user's name, else the generic placeholder.
 */
export function getBookingClientName(
  booking: Pick<BookingDto, "contactName" | "userId">,
  userMap: Map<string, UserDto>,
): string {
  const contactName = booking.contactName?.trim();
  return contactName ? contactName : getUserName(userMap, booking.userId);
}

/** What the Operator sees to reach a booking's customer (Hito 12, M3 / B5). */
export interface BookingContact {
  /** `User.phoneNumber`, as stored. `null` when the user is not in the map. */
  phone: string | null;
  /** `tel:` URL for `phone`, or `null` when nothing dialable is left after cleaning it. */
  phoneHref: string | null;
  /** `User.email`, trimmed; `null` when the customer never gave one (optional field). */
  email: string | null;
  /** `mailto:` URL for `email`, or `null` when it is absent or not a well-formed address. */
  emailHref: string | null;
}

/**
 * Keeps only what a dialer needs from a stored phone number (digits and a
 * leading `+`) so nothing else (spaces, parentheses, a stray `;`/`,` that could
 * act as a dial modifier) ends up in the `tel:` URL.
 *
 * @returns the `tel:` URL, or `null` when fewer than 6 digits remain.
 */
export function buildTelHref(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 6) return null;
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

/**
 * `mailto:` URL for a customer email, only when it passes the same format
 * check the portal applies (`lib/email-format.ts`) — a value with `?`, `&`,
 * spaces or commas could otherwise smuggle extra `mailto` fields (`?bcc=`).
 */
export function buildMailtoHref(email: string): string | null {
  const trimmed = email.trim();
  return isValidEmailFormat(trimmed) ? `mailto:${trimmed}` : null;
}

/**
 * The customer's contact data for a booking, from the ALREADY loaded
 * `userMap` (no request of its own; `GET /api/users` returns `phoneNumber` and
 * `email` — Hito 9). PII: for on-screen use by the Operator only, never log it.
 *
 * @param booking - only `userId` is read.
 * @param userMap - `Map<id, UserDto>` built by `buildUserMap`.
 */
export function getBookingContact(booking: Pick<BookingDto, "userId">, userMap: Map<string, UserDto>): BookingContact {
  const user = userMap.get(booking.userId);
  if (!user) return { phone: null, phoneHref: null, email: null, emailHref: null };
  // An erased customer's placeholder phone is never shown (Hito 20f, A4).
  const phone = user.anonymizedAt ? null : user.phoneNumber.trim() || null;
  const email = user.email?.trim() || null;
  return {
    phone,
    phoneHref: phone ? buildTelHref(phone) : null,
    email,
    emailHref: email ? buildMailtoHref(email) : null,
  };
}

/** Customers that can still be picked for a new booking: not erased (Hito 20f, A4). */
export function getSelectableUsers<T extends Pick<UserDto, "anonymizedAt">>(users: readonly T[]): T[] {
  return users.filter((user) => !user.anonymizedAt);
}

export function getResourceName(resourceMap: Map<string, ResourceDto>, resourceId: string): string {
  return resourceMap.get(resourceId)?.name ?? FALLBACK_RESOURCE_NAME;
}

export interface ServiceLabel {
  name: string;
  /** `null` when the service is no longer active/found — see the getters'
   * doc comment above. `Service.price` arrives as a STRING (Prisma
   * `Decimal`, see `types/service.ts`) — parsed to `number` here. */
  price: number | null;
}

export function getServiceLabel(serviceMap: Map<string, ServiceDto>, serviceId: string): ServiceLabel {
  const service = serviceMap.get(serviceId);
  return service ? { name: service.name, price: Number(service.price) } : { name: FALLBACK_SERVICE_NAME, price: null };
}

/** Local-calendar-day equality (not UTC) — a booking "belongs" to the day
 * its `startTime` falls on on the viewer's clock. */
export function isSameCalendarDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * `GET /api/bookings` has no date filter at all (verified in
 * `apps/api/src/controllers/booking.controller.ts#getListOptionsFromQuery`
 * — only `resourceId`/`userId`/`status`), and there is no pagination on any
 * listing in this app (same pattern as Hito 7 Tanda 1). The dashboard loads
 * the tenant's full `Booking[]` once and filters by the selected date here,
 * client-side.
 */
export function filterBookingsByDate(bookings: BookingDto[], date: Date): BookingDto[] {
  return bookings.filter((booking) => isSameCalendarDay(new Date(booking.startTime), date));
}

export interface DashboardKpis {
  /** Count of non-cancelled bookings on the selected day. */
  todayBookingsCount: number;
  /** Sum of `Service.price` across non-cancelled bookings on the selected
   * day. A cancelled booking never happened, so it counts toward neither
   * reservations nor "ingresos proyectados". */
  projectedRevenueToday: number;
  /** Count of bookings on the selected day whose CURRENT status is
   * `PENDING` (a booking that was `PENDING` and is now `CANCELLED` no
   * longer counts here — it counts nowhere, its current status is what
   * matters). */
  pendingConfirmationCount: number;
}

/**
 * Derives the 3 KPIs the founder approved (no KPI endpoint exists in
 * `apps/api` — verified: no route beyond CRUD in
 * `apps/api/src/routes/booking.routes.ts` — so these are always computed
 * client-side) from an ALREADY date-filtered `BookingDto[]` (see
 * `filterBookingsByDate`).
 */
export function computeDashboardKpis(bookingsForDay: BookingDto[], serviceMap: Map<string, ServiceDto>): DashboardKpis {
  const nonCancelled = bookingsForDay.filter((booking) => booking.status !== "CANCELLED");
  const projectedRevenueToday = nonCancelled.reduce((sum, booking) => {
    const service = serviceMap.get(booking.serviceId);
    return sum + (service ? Number(service.price) : 0);
  }, 0);

  return {
    todayBookingsCount: nonCancelled.length,
    projectedRevenueToday,
    pendingConfirmationCount: bookingsForDay.filter((booking) => booking.status === "PENDING").length,
  };
}

export interface BookingHourGroup {
  /** 0-23, local time. */
  hour: number;
  bookings: BookingDto[];
}

/** Groups an already date-filtered `BookingDto[]` by the local hour of
 * `startTime`, sorted by hour, and each group's bookings sorted by exact
 * `startTime` — the shape `booking-agenda-view.tsx`'s cards-per-hour layout
 * renders directly. */
export function groupBookingsByHour(bookings: BookingDto[]): BookingHourGroup[] {
  const byHour = new Map<number, BookingDto[]>();
  for (const booking of bookings) {
    const hour = new Date(booking.startTime).getHours();
    const group = byHour.get(hour) ?? [];
    group.push(booking);
    byHour.set(hour, group);
  }

  return [...byHour.entries()]
    .sort(([hourA], [hourB]) => hourA - hourB)
    .map(([hour, hourBookings]) => ({
      hour,
      bookings: [...hourBookings].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    }));
}

/**
 * Mirrors `apps/api/src/validation/booking.rules.ts#ALLOWED_STATUS_TRANSITIONS`
 * EXACTLY (re-read directly before writing this, not from memory — root
 * CLAUDE.md section 5). UX-only: it decides which transition buttons
 * `booking-agenda-view.tsx` offers, never bypasses the backend's own
 * `isValidStatusTransition` check, which independently rejects an invalid
 * transition with `409 CONFLICT` regardless of what this returns.
 */
const ALLOWED_STATUS_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CANCELLED", "COMPLETED", "NO_SHOW"],
  CANCELLED: [],
  COMPLETED: [],
  NO_SHOW: [],
};

/**
 * Transitions to offer for one booking. `NO_SHOW` only appears once the
 * booking's start time has passed, mirroring the backend's `canMarkNoShow`
 * (Hito 20f, A1).
 */
export function getValidNextStatuses(status: BookingStatus, startTime?: string, now: Date = new Date()): readonly BookingStatus[] {
  const next = ALLOWED_STATUS_TRANSITIONS[status];
  if (startTime !== undefined && new Date(startTime).getTime() <= now.getTime()) return next;
  return next.filter((s) => s !== "NO_SHOW");
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: "Pendiente",
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
  COMPLETED: "Completada",
  NO_SHOW: "No presentado",
};

/** Tailwind utility classes for each `Booking.status`, sourced from the
 * FIXED, non-tenant-configurable status tokens already defined in
 * `app/globals.css` (`--status-*`/`--status-*-foreground`, Hito 6) — never
 * derived from tenant branding. */
export const BOOKING_STATUS_BADGE_CLASSNAMES: Record<BookingStatus, string> = {
  PENDING: "bg-status-pending text-status-pending-foreground",
  CONFIRMED: "bg-status-confirmed text-status-confirmed-foreground",
  CANCELLED: "bg-status-cancelled text-status-cancelled-foreground",
  COMPLETED: "bg-status-completed text-status-completed-foreground",
  NO_SHOW: "bg-status-no-show text-status-no-show-foreground",
};

/** Same 4 status colors as raw CSS custom-property references (not
 * Tailwind classes) — for contexts needing inline `style` objects, namely
 * `react-big-calendar`'s `eventPropGetter` (it renders outside Tailwind's
 * class-based styling model). */
export const BOOKING_STATUS_CSS_VARS: Record<BookingStatus, { background: string; foreground: string }> = {
  PENDING: { background: "var(--status-pending)", foreground: "var(--status-pending-foreground)" },
  CONFIRMED: { background: "var(--status-confirmed)", foreground: "var(--status-confirmed-foreground)" },
  CANCELLED: { background: "var(--status-cancelled)", foreground: "var(--status-cancelled-foreground)" },
  COMPLETED: { background: "var(--status-completed)", foreground: "var(--status-completed-foreground)" },
  NO_SHOW: { background: "var(--status-no-show)", foreground: "var(--status-no-show-foreground)" },
};

export interface BookingTransitionAction {
  /** Visible button text. */
  label: string;
  /** Accessible name — always CONTAINS `label` (WCAG 2.5.3 "Label in Name")
   * but says what the click does to the booking, since a screen reader hears
   * a list of identical "Rechazar"/"Cancelar" buttons, one per card. */
  accessibleName: string;
  variant: "outline" | "destructive";
  /** `true` when the click must go through the inline armed confirmation
   * (`hooks/use-armed-confirmation.ts`) instead of firing immediately. */
  requiresConfirmation: boolean;
}

/**
 * Hito 9, Fase B (`09a` section 5.2): the button label depends on the
 * ORIGIN status, not just the destination — rejecting a `PENDING` request
 * (a customer still waiting for any answer) is a different act, with a
 * different confirmation cost, than cancelling a `CONFIRMED` appointment
 * that was already accepted. Replaces the single `STATUS_ACTION_LABELS`
 * map `booking-agenda-view.tsx` used through Hito 7/8.
 *
 * `CONFIRMED -> CANCELLED` deliberately keeps a single click (no armed
 * confirmation) — out of scope for this hito (`09a` sections 5.2 and 11.3).
 *
 * Accessible names "Cancelar reserva"/"Completar reserva": Marketing
 * sign-off, unchanged (Hito 13, `docs/hitos/13b_copy_signoff.md`) — already
 * agnostic ("reserva", never "cita") and WCAG 2.5.3-compliant; were flagged
 * "sin firma de Marketing" in `docs/hitos/12c_m3_emails_operator.md`.
 */
export function getTransitionAction(from: BookingStatus, to: BookingStatus): BookingTransitionAction {
  if (from === "PENDING" && to === "CONFIRMED") {
    return { label: "Confirmar", accessibleName: "Confirmar solicitud", variant: "outline", requiresConfirmation: false };
  }
  if (from === "PENDING" && to === "CANCELLED") {
    return { label: "Rechazar", accessibleName: "Rechazar solicitud", variant: "destructive", requiresConfirmation: true };
  }
  if (from === "CONFIRMED" && to === "CANCELLED") {
    return { label: "Cancelar", accessibleName: "Cancelar reserva", variant: "destructive", requiresConfirmation: false };
  }
  if (from === "CONFIRMED" && to === "COMPLETED") {
    return { label: "Completar", accessibleName: "Completar reserva", variant: "outline", requiresConfirmation: false };
  }
  if (from === "CONFIRMED" && to === "NO_SHOW") {
    return {
      label: "No presentado",
      accessibleName: "Marcar reserva como no presentado",
      variant: "outline",
      // Same single click as "Cancelar"/"Completar" on a CONFIRMED booking.
      requiresConfirmation: false,
    };
  }
  // Unreachable through `getValidNextStatuses`; kept total for exhaustiveness.
  return { label: BOOKING_STATUS_LABELS[to], accessibleName: BOOKING_STATUS_LABELS[to], variant: "outline", requiresConfirmation: false };
}

/** Oldest-waiting-first ordering of `PENDING` requests: by `createdAt`
 * ascending (the request that has waited longest for an answer, NOT the
 * appointment that happens soonest — `09a` section 4). Pure, non-mutating. */
export function sortPendingOldestFirst(bookings: readonly BookingDto[]): BookingDto[] {
  return [...bookings].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}
