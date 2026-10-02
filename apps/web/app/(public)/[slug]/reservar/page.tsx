import type { Metadata } from "next";
import { BookingFunnel } from "@/components/public/booking-funnel";

/** The funnel is not useful in search results and would duplicate the landing: kept out of the index. */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

/**
 * `/{slug}/reservar` — the booking funnel (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md` §2).
 * `?servicio={serviceId}` preselects a service and opens step 2 (the landing's per-service CTA); anything
 * else in the query string (e.g. the `utm_*` of the recovery emails) is ignored here.
 */
export default async function BookingPage({ searchParams }: PageProps<"/[slug]/reservar">) {
  const { servicio } = await searchParams;
  const initialServiceId = typeof servicio === "string" && servicio.length > 0 ? servicio : null;
  return <BookingFunnel initialServiceId={initialServiceId} />;
}
