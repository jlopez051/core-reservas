import type { ComponentType, ReactNode } from "react";
import type { DashboardKpis } from "@/lib/booking-lookups";
import type { BookingDto, BookingTransitionHandler } from "@/types/booking";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import type { UserDto } from "@/types/user";
import type { DayLabelParts } from "@/lib/public-format";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Contracts of the per-Mood composition pieces (Hito 20a, `docs/hitos/20a_moods_composicion_propuesta.md`).
 * A Mood is no longer only a token layer: each one implements EVERY piece below, and
 * `components/public/moods/registry.ts` (and `components/dashboard/moods/registry.ts` for the panel) is typed so a Mood missing one does not compile. All state, data
 * fetching and error handling stay in the shared funnel (`hooks/use-booking-funnel.ts`) and step
 * containers - a piece only decides how already-decided data is laid out.
 */

/** Funnel position shown by the chrome: 1-4, or `null` for the calm empty/error states of step 1. */
export type PortalChromeStep = 1 | 2 | 3 | 4 | null;

/** One selectable day of the portal's day picker (`lib/portal-days.ts#getDayOptions`). */
export interface DayOption {
  /** Whole tenant-calendar days from today; `0` = today. */
  daysAhead: number;
  isToday: boolean;
  /** "Lun", "Mar"... */
  weekdayShort: string;
  /** Full weekday, lower case ("lunes"). */
  weekday: string;
  /** Day of month ("2"). */
  day: string;
  /** Month, lower case ("octubre"). */
  month: string;
  /** The business does not open that day (still selectable: step 2 explains it). */
  closed: boolean;
}

export interface PortalHeaderProps {
  tenant: PublicTenantDto;
  step: PortalChromeStep;
}

export interface PortalIntroProps {
  tenantName: string;
}

export interface ServiceListProps {
  /** `null` while the first load is in flight (render a skeleton). */
  services: PublicServiceDto[] | null;
  onSelect: (service: PublicServiceDto) => void;
}

export interface DayPickerProps {
  days: DayOption[];
  selectedDaysAhead: number;
  onSelect: (daysAhead: number) => void;
  /** Accessible name of the whole picker (the signed `step2.dayLabel*` text of the selected day). */
  label: string;
}

export interface ResourcePickerProps {
  resources: PublicResourceDto[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export interface SlotPickerProps {
  slots: string[];
  selected: string | null;
  onSelect: (slot: string) => void;
  /** Present only when there is more than one resource (`08d` section 11 `aria-label` rule). */
  resourceNameForLabel: string | null;
}

export interface BookingSummaryProps {
  step: 1 | 2 | 3 | 4;
  service: PublicServiceDto | null;
  /** Only when there is more than one `Resource` (otherwise it is not a customer-facing choice). */
  resource: PublicResourceDto | null;
  slot: string | null;
  isToday: boolean;
  dayParts: DayLabelParts | null;
  /** Step 4 only. */
  phoneNumber: string | null;
  /** Step 4 only, and only when the customer gave one. */
  email: string | null;
  onChangeService: (() => void) | null;
  onChangeTime: (() => void) | null;
}

/**
 * The rail of the "rail" composition (Hito 21e, Artesanal): a full-height column beside the form from 1440px
 * that carries the business name, its photos and the three steps, each filled with what was chosen. It takes
 * the summary's data, because from 1440px it replaces both the header and the summary.
 */
export interface PortalRailProps extends Omit<BookingSummaryProps, "step"> {
  tenant: PublicTenantDto;
  step: PortalChromeStep;
  className?: string;
}

/**
 * How the funnel page is composed around the steps (Hito 21e, `docs/hitos/21e_reservas_moods_propuesta.md`):
 * - `"classic"`: header across the whole page, photo panel and form below it (Hito 18c/21a). Editorial.
 * - `"column"`: from 1440px the photos run the full page height on the left and the header sits at the top of
 *   the form column, so it lines up with the form. Below 1440px it reads like `"classic"`. Contemporáneo.
 * - `"rail"`: from 1440px a {@link PortalRailProps} column replaces the header, the photo panel and the
 *   summary; below 1440px the Mood's header and summary show as usual. Artesanal.
 */
export type PortalLayout = { kind: "classic" } | { kind: "column" } | { kind: "rail"; Rail: ComponentType<PortalRailProps> };

/** Everything one Mood contributes to the public portal. */
export interface PortalMoodComponents {
  Header: ComponentType<PortalHeaderProps>;
  Intro: ComponentType<PortalIntroProps>;
  ServiceList: ComponentType<ServiceListProps>;
  DayPicker: ComponentType<DayPickerProps>;
  ResourcePicker: ComponentType<ResourcePickerProps>;
  SlotPicker: ComponentType<SlotPickerProps>;
  Summary: ComponentType<BookingSummaryProps>;
  /**
   * Where the summary sits: `"aside"` = above the step on mobile, sticky right column from 1024px (the
   * Hito 12 receipt layout); `"after"` = below the step in a single centred column at every width.
   */
  summaryPlacement: "aside" | "after";
  /** Page composition around the steps (Hito 21e). */
  layout: PortalLayout;
}

/** Inputs of the dashboard home's per-Mood "day overview" (Hito 20a). */
export interface DayOverviewProps {
  /** Bookings of the selected day, every status. */
  bookings: BookingDto[];
  selectedDate: Date;
  isToday: boolean;
  kpis: DashboardKpis;
  /** Every `Resource` of the tenant (timeline lanes). */
  resources: ResourceDto[];
  userMap: Map<string, UserDto>;
  resourceMap: Map<string, ResourceDto>;
  serviceMap: Map<string, ServiceDto>;
  /** Day 1: what the tenant has set up so far; the empty state is built from it. */
  setup: { hasAnyBooking: boolean; servicesCount: number; resourcesCount: number };
  /** `Tenant.slug`, for the portal link of the empty states; `null` if unknown. */
  portalSlug: string | null;
  /** The page's single optimistic transition handler (`handleTransition`). */
  onTransition: BookingTransitionHandler;
  highlightedBookingId: string | null;
  /** The shared Agenda list, already wired; a Mood decides whether and where it goes. */
  agenda: ReactNode;
}

/** Everything one Mood contributes to the dashboard. */
export interface DashboardMoodComponents {
  DayOverview: ComponentType<DayOverviewProps>;
}
