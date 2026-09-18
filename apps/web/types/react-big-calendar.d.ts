/**
 * Minimal ambient module declaration for `react-big-calendar` (Hito 7,
 * Tanda 2, Fase 4). `react-big-calendar@1.20.0` (the version installed,
 * see `apps/web/package.json`) ships NO TypeScript declarations at all —
 * verified directly: `node_modules/react-big-calendar/package.json` has no
 * `"types"`/`"typings"` field, and `find node_modules/react-big-calendar
 * -iname "*.d.ts"` returns nothing. `@types/react-big-calendar` is NOT
 * installed (no new dependency beyond the founder-approved
 * `react-big-calendar`/`date-fns` pair — root CLAUDE.md section 4).
 *
 * Rather than reaching for `any` at every call site (which root CLAUDE.md
 * section 5 forbids without the kind of narrow, documented justification
 * `components/ui/data-table.tsx#AppColumnDef` uses for `@tanstack/react-table`
 * v9's own public `any`), this file hand-writes types for exactly the
 * surface this tanda uses, verified against the installed package's actual
 * JS source (not memory):
 * - `node_modules/react-big-calendar/lib/index.js` — confirms the named
 *   exports `Calendar`, `dateFnsLocalizer`, `Views`, `Navigate`.
 * - `node_modules/react-big-calendar/lib/localizers/date-fns.js` — confirms
 *   `dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales })`.
 * - `node_modules/react-big-calendar/lib/Calendar.js` (`propTypes`,
 *   `defaultProps`) — confirms every prop name/shape below
 *   (`startAccessor`/`endAccessor`/`titleAccessor` default to `'start'`/
 *   `'end'`/`'title'`, `eventPropGetter`/`components`/`messages`/`culture`/
 *   `min`/`max`/`step`/`timeslots`, and `onNavigate(date, view, action)` /
 *   `onView(view)` callback signatures per `handleNavigate`/`handleViewChange`).
 * - `node_modules/react-big-calendar/lib/Toolbar.js` (`propTypes`) —
 *   confirms the custom-toolbar prop shape used by
 *   `app/(dashboard)/booking-calendar-view.tsx`'s restyled toolbar.
 * - `node_modules/react-big-calendar/lib/utils/constants.js` — confirms the
 *   `navigate` action string literals (`'PREV'`/`'NEXT'`/`'TODAY'`/`'DATE'`).
 *
 * Only the subset actually consumed by this tanda is declared — not the
 * library's full surface (drag-and-drop addon, resource views, selection
 * handlers, etc. are all out of scope here).
 */
declare module "react-big-calendar" {
  import type { ComponentType, CSSProperties, ReactNode } from "react";
  import type { Locale } from "date-fns";

  export type CalendarView = "month" | "week" | "work_week" | "day" | "agenda";

  export const Views: {
    readonly MONTH: "month";
    readonly WEEK: "week";
    readonly WORK_WEEK: "work_week";
    readonly DAY: "day";
    readonly AGENDA: "agenda";
  };

  export type NavigateAction = "PREV" | "NEXT" | "TODAY" | "DATE";

  export const Navigate: {
    readonly PREVIOUS: "PREV";
    readonly NEXT: "NEXT";
    readonly TODAY: "TODAY";
    readonly DATE: "DATE";
  };

  /** Opaque handle produced by `dateFnsLocalizer(...)` — `Calendar` only
   * ever receives it back via its `localizer` prop, never inspects it. */
  export interface DateLocalizer {
    messages: Record<string, string>;
  }

  export interface DateFnsLocalizerLocales {
    [culture: string]: Locale;
  }

  export interface DateFnsLocalizerConfig {
    format: (date: Date, formatStr: string, options?: { locale?: Locale }) => string;
    parse: (dateStr: string, formatStr: string, referenceDate: Date, options?: { locale?: Locale }) => Date;
    startOfWeek: (date: Date, options?: { locale?: Locale }) => Date;
    getDay: (date: Date) => number;
    locales: DateFnsLocalizerLocales;
  }

  export function dateFnsLocalizer(config: DateFnsLocalizerConfig): DateLocalizer;

  export interface EventPropGetterResult {
    className?: string;
    style?: CSSProperties;
  }

  export interface CalendarMessages {
    date?: string;
    time?: string;
    event?: string;
    allDay?: string;
    week?: string;
    work_week?: string;
    day?: string;
    month?: string;
    previous?: string;
    next?: string;
    yesterday?: string;
    tomorrow?: string;
    today?: string;
    agenda?: string;
    noEventsInRange?: string;
    showMore?: (count: number) => string;
  }

  /** Not generic over `TEvent` — verified against
   * `node_modules/react-big-calendar/lib/Toolbar.js`'s own `propTypes`,
   * which never receive an event/events prop, only navigation/view state. */
  export interface ToolbarProps {
    localizer: DateLocalizer;
    label: ReactNode;
    view: CalendarView;
    views: CalendarView[];
    onNavigate: (action: NavigateAction) => void;
    onView: (view: CalendarView) => void;
  }

  export interface CalendarComponents<TEvent extends object = object> {
    toolbar?: ComponentType<ToolbarProps>;
    event?: ComponentType<{ event: TEvent; title: ReactNode }>;
  }

  export interface CalendarProps<TEvent extends object = object> {
    localizer: DateLocalizer;
    events: TEvent[];
    startAccessor?: keyof TEvent | ((event: TEvent) => Date);
    endAccessor?: keyof TEvent | ((event: TEvent) => Date);
    titleAccessor?: keyof TEvent | ((event: TEvent) => ReactNode);
    view?: CalendarView;
    views?: CalendarView[];
    defaultView?: CalendarView;
    date?: Date;
    defaultDate?: Date;
    onNavigate?: (newDate: Date, view: CalendarView, action: NavigateAction) => void;
    onView?: (view: CalendarView) => void;
    onSelectEvent?: (event: TEvent) => void;
    min?: Date;
    max?: Date;
    /** Only the time-of-day is used: the grid is scrolled there ONCE, when the
     * time grid mounts (verified in `lib/TimeGrid.js#componentDidMount` ->
     * `calculateScroll`/`applyScroll` — a later prop change does not re-scroll,
     * so callers that need a re-scroll must remount via `key`). */
    scrollToTime?: Date;
    /** `true` draws a booking that crosses midnight in the time grid, split
     * into one segment per day; `false` (default) sends it to the all-day row
     * (verified in `lib/TimeGrid.js#renderEvents`). */
    showMultiDayTimes?: boolean;
    step?: number;
    timeslots?: number;
    culture?: string;
    messages?: CalendarMessages;
    eventPropGetter?: (event: TEvent, start: Date, end: Date, isSelected: boolean) => EventPropGetterResult;
    components?: CalendarComponents<TEvent>;
    style?: CSSProperties;
    className?: string;
    toolbar?: boolean;
    popup?: boolean;
  }

  export function Calendar<TEvent extends object = object>(props: CalendarProps<TEvent>): ReactNode;
}
