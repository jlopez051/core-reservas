import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ManageBookingPanel } from "@/components/public/manage-booking-panel";
import { PAGE_CONTAINER } from "@/components/public/styles";
import { getManagedBooking, getPublicTenant } from "@/lib/public-api";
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
 * the cancel action lives in the client {@link ManageBookingPanel}. A token of another business's booking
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

  return (
    <main className={cn(PAGE_CONTAINER, "py-8 lg:py-12")}>
      <article className="mx-auto max-w-[560px] rounded-md border border-border bg-surface p-5 sm:p-8">
        {valid ? (
          <ManageBookingPanel initialBooking={booking} token={token} />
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
