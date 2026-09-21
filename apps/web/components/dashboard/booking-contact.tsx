import { cn } from "@/lib/utils";
import type { BookingContact } from "@/lib/booking-lookups";

/**
 * Customer phone and (only when there is one) email for a booking, as
 * `tel:`/`mailto:` links (Hito 12, M3 / B5, `docs/hitos/11b_pulido_marketing.md`:
 * the request page promises "el negocio se pondrá en contacto contigo" but the
 * Operator could not see the number on the booking card). Shared by the Agenda
 * card and the Calendario HoverCard so both show the same thing.
 *
 * Data comes from the `userMap` the page already loaded — no request here.
 * PII: rendered on screen for the Operator only; nothing is logged.
 *
 * Accessibility: each row is a real link (keyboard-focusable, visible focus
 * ring, underlined so it does not rely on colour alone). The visible text is
 * the value itself; the `sr-only` prefix ("Teléfono:"/"Email:") says what the
 * bare number/address is without changing the link's visible label (WCAG 2.5.3).
 * Returns `null` when there is nothing to show.
 */
export function BookingContactInfo({ contact, className }: { contact: BookingContact; className?: string }) {
  if (!contact.phone && !contact.email) return null;

  return (
    <ul className={cn("space-y-0.5 text-xs", className)} aria-label="Contacto del cliente">
      {contact.phone && (
        <li className="min-w-0 truncate">
          <span className="sr-only">Teléfono: </span>
          <ContactValue href={contact.phoneHref} value={contact.phone} />
        </li>
      )}
      {contact.email && (
        <li className="min-w-0 truncate">
          <span className="sr-only">Email: </span>
          <ContactValue href={contact.emailHref} value={contact.email} />
        </li>
      )}
    </ul>
  );
}

function ContactValue({ href, value }: { href: string | null; value: string }) {
  if (!href) return <span className="text-ink-muted">{value}</span>;
  return (
    <a
      href={href}
      className="inline-block max-w-full truncate rounded-sm align-bottom text-ink underline underline-offset-2 outline-none hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
    >
      {value}
    </a>
  );
}
