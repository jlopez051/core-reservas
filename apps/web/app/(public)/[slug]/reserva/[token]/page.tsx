import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageBookingPanel } from "@/components/public/manage-booking-panel";
import type { RescheduleContext } from "@/components/public/reschedule-booking";
import { PAGE_CONTAINER } from "@/components/public/styles";
import { getManagedBooking, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { copy } from "@/lib/public-copy";
import { cn } from "@/lib/utils";

/**
 * `no-referrer`: the token in the URL is the only credential of the booking, so it must not travel to
 * another site in a `Referer` header (the `tel:` link sends none, but the policy holds for any future link).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * `/{slug}/reserva/{token}` — the customer's booking link (Hito 22a). Linked from step 4 of the funnel and
 * from the "confirmed" email. Server Component: reads the booking through `GET /api/public/bookings/:token`;
 * the cancel and change-time actions live in the client {@link ManageBookingPanel}. A token of another business's booking
 * shows the same "not working" state as an expired one, so a link never reveals another tenant.
 */
export default async function ManageBookingPage({ params }: PageProps<"/[slug]/reserva/[token]">) {
  const { slug, token } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant) {
    notFound();
  }

  const booking = await getManagedBooking(token);
  const valid = booking !== null && booking.tenant.slug === tenant.slug;

  // Hito 26d: the time picker needs the service and resource as the portal lists them; if either is not
  // listed (inactive, or the request failed) the option is simply not offered.
  let rescheduleContext: RescheduleContext | null = null;
  if (valid && booking.reschedule.allowed) {
    const [services, resources] = await Promise.all([getPublicServices(slug), getPublicResources(slug)]);
    const service = services?.find((s) => s.id === booking.serviceId);
    const resource = resources?.find((r) => r.id === booking.resourceId);
    rescheduleContext = service && resource ? { tenant, service, resource } : null;
  }

  return (
    <main className={cn(PAGE_CONTAINER, "py-8 lg:py-12")}>
      <article className="mx-auto max-w-[560px] rounded-md border border-border bg-surface p-5 sm:p-8">
        {valid ? (
          <ManageBookingPanel initialBooking={booking} token={token} rescheduleContext={rescheduleContext} />
        ) : (
          <>
            <h1 className="mood-heading text-2xl font-semibold text-ink">{copy("manage.notFound.title")}</h1>
            <p className="mt-2 text-base text-ink">{copy("manage.notFound.body", { tenantName: tenant.name })}</p>
          </>
        )}
      </article>
    </main>
  );
}
