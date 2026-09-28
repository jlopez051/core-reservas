import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import { capitalizeFirst, formatServicePrice, type DayLabelParts } from "@/lib/public-format";
import type { PublicResourceDto, PublicServiceDto } from "@/types/public";

/** Height (px) of the receipt's title row: the dashed "perforation" sits right under it, and the two notches are centred on it. */
const TITLE_ROW_PX = 40;
const BRAND_EDGE_PX = 4;
const PERFORATION_Y_PX = BRAND_EDGE_PX + TITLE_ROW_PX + 1;

/** Half-circle notches cut into both sides at the perforation, done with a mask (not with background-coloured circles, which would break if the page background changed) - `10a` 3.3. */
const NOTCH_MASK = `radial-gradient(circle 8px at 0 ${PERFORATION_Y_PX}px, transparent 97%, #000) left / 51% 100% no-repeat, radial-gradient(circle 8px at 100% ${PERFORATION_Y_PX}px, transparent 97%, #000) right / 51% 100% no-repeat`;

/**
 * The persistent "Tu solicitud" receipt of Direction 1 (`10a` 3.3, Hito 12 M5): it fills line by line as the
 * customer advances (service, schedule, contact), is the running summary (with the DAY, which the old grey
 * box lacked), offers "Cambiar" on each line that can still be changed, and on step 4 is the proof of what
 * was sent. On mobile it shows only the filled lines (pending ones would spend height on dead UI); from
 * 1024px it is a sticky right column with all three lines and a dash for the pending ones.
 *
 * Not an `aria-live` region: the focus already moves to the step's heading, so announcing every change would
 * be noise. Pending lines are `aria-hidden` (a bare dash means nothing to a screen reader).
 */
export function TicketSummary({
  step,
  service,
  resource,
  slot,
  isToday,
  dayParts,
  phoneNumber,
  email,
  onChangeService,
  onChangeTime,
}: {
  step: 1 | 2 | 3 | 4;
  service: PublicServiceDto | null;
  /** Only passed when there is more than one `Resource` to choose from (otherwise it is not a customer-facing choice). */
  resource: PublicResourceDto | null;
  slot: string | null;
  /** Hito 13 M6. Whether `slot` belongs to today (tenant clock) or a day picked via the selector. */
  isToday: boolean;
  /** Hito 13 M6. Required only when `!isToday`, to fill `ticket.time.value.futureDate` - `null` is
   * tolerated (the placeholder is dropped, never a crash, same policy as `lib/public-copy.ts#copy`). */
  dayParts: DayLabelParts | null;
  /** Step 4 only. */
  phoneNumber: string | null;
  /** Step 4 only, and only when the customer gave one. */
  email: string | null;
  /** Goes back to step 1 keeping every entered value (steps 2 and 3). */
  onChangeService: (() => void) | null;
  /** Goes back to step 2 keeping every entered value (step 3). */
  onChangeTime: (() => void) | null;
}) {
  const price = service ? formatServicePrice(service.price) : null;
  // Hito 13 M6: "hoy a las {{time}}" (signed) when the slot is today's; the signed
  // `ticket.time.value.futureDate` ("el {{weekday}} {{day}} de {{month}} a las {{time}}") otherwise.
  const timeText = slot
    ? isToday
      ? copy("ticket.time.value", { time: slot })
      : copy("ticket.time.value.futureDate", { time: slot, ...(dayParts ?? {}) })
    : null;
  const timeValue = slot ? (resource ? `${resource.name} · ${timeText}` : capitalizeFirst(timeText ?? "")) : null;

  return (
    <aside
      aria-label={copy("ticket.title")}
      className={cn("rounded-lg border border-t-4 border-border border-t-brand-primary bg-surface", step === 1 && "hidden lg:block")}
      style={{ mask: NOTCH_MASK, WebkitMask: NOTCH_MASK }}
    >
      <p
        className="flex items-center px-4 font-mono text-[13px] font-medium tracking-[0.08em] text-ink-muted uppercase"
        style={{ height: TITLE_ROW_PX }}
      >
        {copy("ticket.title")}
      </p>
      <div aria-hidden="true" className="border-t-2 border-dashed border-border" />
      <ol className="pt-1 pb-2">
        <TicketLine
          label={copy("ticket.service")}
          value={service?.name ?? null}
          extra={price ? copy("service.price", { price }) : null}
          changeLabel={onChangeService ? copy("step3.change") : null}
          changeAriaLabel={copy("step2.back")}
          onChange={onChangeService}
        />
        <TicketLine
          label={copy("ticket.time")}
          value={timeValue}
          changeLabel={onChangeTime ? copy("step3.change") : null}
          changeAriaLabel={copy("ticket.change.time.aria")}
          onChange={onChangeTime}
        />
        {step === 4 ? (
          <TicketLine
            label={copy("ticket.contact")}
            value={
              phoneNumber ? (
                <>
                  <span className="block font-mono font-medium">{phoneNumber}</span>
                  {email ? <span className="block font-normal break-all text-ink-muted">{email}</span> : null}
                </>
              ) : null
            }
          />
        ) : (
          <TicketLine label={copy("ticket.contact")} value={null} />
        )}
      </ol>
    </aside>
  );
}

/**
 * One receipt line. `value === null` = pending: shown (with a dash) only from 1024px and hidden from
 * assistive tech. A line with `onChange` gets a "Cambiar" button under its label, 44px tall, with its own
 * `aria-label` naming what it changes.
 */
function TicketLine({
  label,
  value,
  extra,
  changeLabel,
  changeAriaLabel,
  onChange,
}: {
  label: string;
  value: ReactNode | null;
  /** Right-aligned mono figure (the service price). */
  extra?: string | null;
  changeLabel?: string | null;
  changeAriaLabel?: string;
  onChange?: (() => void) | null;
}) {
  const pending = value === null;
  return (
    <li
      aria-hidden={pending || undefined}
      className={cn("grid-cols-[72px_minmax(0,1fr)] items-start gap-x-2 px-4 py-1.5", pending ? "hidden lg:grid" : "grid")}
    >
      <div className="flex flex-col items-start">
        <span className="font-mono text-[13px] leading-5 text-ink-muted">{label}</span>
        {onChange && changeLabel ? (
          <button
            type="button"
            onClick={onChange}
            aria-label={changeAriaLabel}
            className={cn("mt-1 min-h-11 pr-2 text-left text-sm font-medium text-ink underline", FOCUS_OUTLINE)}
          >
            {changeLabel}
          </button>
        ) : null}
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-sm">
        {pending ? (
          <span className="text-ink-muted">—</span>
        ) : typeof value === "string" ? (
          <span className="line-clamp-2 min-w-0 font-semibold text-ink" title={value}>
            {value}
          </span>
        ) : (
          <span className="min-w-0 text-ink">{value}</span>
        )}
        {extra ? <span className="shrink-0 font-mono font-medium text-ink">{extra}</span> : null}
      </div>
    </li>
  );
}
