import { test } from "node:test";
import assert from "node:assert/strict";
import { LANDING_SECTION_IDS, type LandingConfig } from "@core-reservas/types";
import type { PublicTenantDto } from "@/types/public";
import {
  bookingHref,
  buildLocalBusinessJsonLd,
  getOpenStatus,
  getRenderableSections,
  getTenantWeekday,
  getWeeklyHours,
  productHref,
  providersOf,
  serviceDescriptionOf,
  serviceHref,
  servicesOf,
  teamMemberHref,
  telHref,
  whatsappHref,
  customSectionTitle,
  buildDetailJsonLd,
  collageImages,
} from "./landing";

function landing(overrides: Partial<LandingConfig> = {}): LandingConfig {
  return {
    enabled: true,
    sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: true })),
    hero: { headline: null, subheadline: null },
    about: null,
    gallery: [],
    contact: { address: null, mapsUrl: null, phone: null, whatsapp: null, email: null, social: [] },
    faq: [],
    seo: { description: null },
    highlights: [],
    serviceDescriptions: [],
    teamProfiles: [],
    testimonials: [],
    wording: { bookLabel: null, sectionTitles: [] },
    design: { fontPair: "mood", hero: "mood", servicesLayout: "mood", teamLayout: "mood", sectionTones: [] },
    announcement: { text: null, endsOn: null },
    heroActions: { primary: "book", secondary: "services", showNextSlot: false },
    pages: [],
    ...overrides,
  };
}

const tenant: PublicTenantDto = {
  slug: "acme",
  name: "Acme",
  logoUrl: null,
  coverImageUrl: "https://example.com/cover.jpg",
  primaryColor: "#123456",
  secondaryColor: "#654321",
  siteBackground: null,
  timezone: "Europe/Madrid",
  businessHours: { mon: { open: "09:00", close: "18:00" }, sun: null },
  mood: "editorial",
  landing: null,
  legal: { legalName: null, taxId: null, address: null, contactEmail: null },
  closures: [],
  whatsappNotices: false,
};

test("bookingHref encodes the slug and the optional service id", () => {
  assert.equal(bookingHref("acme"), "/acme/reservar");
  assert.equal(bookingHref("acme", "a b&c"), "/acme/reservar?servicio=a%20b%26c");
});

test("getRenderableSections keeps the tenant's order and skips empty optional sections", () => {
  const empty = getRenderableSections(landing(), { services: [], resources: [], products: null });
  assert.deepEqual(empty, ["services", "hours"]);

  const reordered = landing({
    sections: [...LANDING_SECTION_IDS].reverse().map((id) => ({ id, visible: true })),
    about: { text: "x", imageUrl: null },
    faq: [{ question: "q", answer: "a" }],
    contact: { address: null, mapsUrl: null, phone: null, whatsapp: null, email: null, social: [{ network: "web", url: "https://x.com" }] },
  });
  const full = getRenderableSections(reordered, { services: null, resources: [{ id: "r1", name: "Ana" }], products: null });
  assert.deepEqual(full, ["faq", "contact", "hours", "team", "about", "services"]);
});

test("getRenderableSections honours hidden sections", () => {
  const hidden = landing({
    about: { text: "x", imageUrl: null },
    sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: id !== "about" })),
  });
  assert.ok(!getRenderableSections(hidden, { services: [], resources: [], products: null }).includes("about"));
});

test("getWeeklyHours lists Monday to Sunday, absent days closed", () => {
  const rows = getWeeklyHours(tenant.businessHours);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], { weekday: "mon", window: { open: "09:00", close: "18:00" } });
  assert.deepEqual(rows[1], { weekday: "tue", window: null });
  assert.deepEqual(rows[6], { weekday: "sun", window: null });
});

test("getTenantWeekday reads the tenant's clock, not the server's", () => {
  // 2026-10-04 23:30 UTC is already Monday in Madrid (UTC+2) but still Sunday in UTC.
  const instant = new Date("2026-10-04T23:30:00Z");
  assert.equal(getTenantWeekday("Europe/Madrid", instant), "mon");
  assert.equal(getTenantWeekday("UTC", instant), "sun");
  assert.equal(getTenantWeekday("Not/AZone", instant), null);
});

test("buildLocalBusinessJsonLd only carries published data and cannot break out of its script tag", () => {
  const json = buildLocalBusinessJsonLd(
    { ...tenant, name: "Acme </script><script>alert(1)</script>" },
    landing({ contact: { address: "Calle 1", mapsUrl: null, phone: "+34 600", whatsapp: null, email: null, social: [] } }),
  );
  assert.ok(!json.includes("</script>"));
  const parsed = JSON.parse(json) as Record<string, unknown>;
  assert.equal(parsed["@type"], "LocalBusiness");
  assert.equal(parsed.telephone, "+34 600");
  assert.equal(parsed.image, "https://example.com/cover.jpg");
  assert.equal((parsed.openingHoursSpecification as unknown[]).length, 1);
  assert.ok(!("email" in parsed));
});

// 2026-10-02 is a Friday. Europe/Madrid is UTC+2 in October.
const WEEK_HOURS = {
  mon: { open: "09:00", close: "19:00" },
  fri: { open: "09:00", close: "19:00" },
  sat: { open: "10:00", close: "14:00" },
  sun: null,
};

test("getOpenStatus: open inside today's window, on the tenant's clock", () => {
  assert.deepEqual(getOpenStatus(WEEK_HOURS, "Europe/Madrid", new Date("2026-10-02T10:00:00Z")), { state: "open", closesAt: "19:00" });
});

test("getOpenStatus: before opening today, after closing, and on a closed day", () => {
  assert.deepEqual(getOpenStatus(WEEK_HOURS, "Europe/Madrid", new Date("2026-10-02T05:00:00Z")), {
    state: "closed",
    opensAt: { day: "today", time: "09:00" },
  });
  // Friday 19:00 local exactly: closed (the window is half-open), opens Saturday = tomorrow.
  assert.deepEqual(getOpenStatus(WEEK_HOURS, "Europe/Madrid", new Date("2026-10-02T17:00:00Z")), {
    state: "closed",
    opensAt: { day: "tomorrow", time: "10:00" },
  });
  // Sunday (closed): Monday is tomorrow.
  assert.deepEqual(getOpenStatus(WEEK_HOURS, "Europe/Madrid", new Date("2026-10-04T10:00:00Z")), {
    state: "closed",
    opensAt: { day: "tomorrow", time: "09:00" },
  });
  // Saturday after closing → Sunday closed → Monday by name.
  assert.deepEqual(getOpenStatus(WEEK_HOURS, "Europe/Madrid", new Date("2026-10-03T15:00:00Z")), {
    state: "closed",
    opensAt: { day: "mon", time: "09:00" },
  });
});

test("getOpenStatus: no hours at all, and an unknown time zone", () => {
  assert.deepEqual(getOpenStatus({}, "Europe/Madrid", new Date("2026-10-02T10:00:00Z")), { state: "closed", opensAt: null });
  assert.equal(getOpenStatus(WEEK_HOURS, "Mars/Olympus", new Date("2026-10-02T10:00:00Z")), null);
});

test("getRenderableSections shows highlights and testimonials only with content", () => {
  const data = { services: [], resources: [], products: null };
  assert.equal(getRenderableSections(landing(), data).includes("highlights"), false);
  const full = landing({ highlights: [{ title: "Sin esperas", text: null }], testimonials: [{ quote: "Bien", author: "Ana" }] });
  const ids = getRenderableSections(full, data);
  assert.ok(ids.includes("highlights") && ids.includes("testimonials"));
});

test("telHref keeps only digits and the plus sign", () => {
  assert.equal(telHref("+34 960 00-00 00"), "tel:+34960000000");
});

test("serviceHref and teamMemberHref build the public detail pages, encoded (Hito 23b)", () => {
  assert.equal(serviceHref("acme", "s-1"), "/acme/servicios/s-1");
  assert.equal(teamMemberHref("a b", "r/1"), "/a%20b/equipo/r%2F1");
});

test("providersOf and servicesOf treat serviceIds null as every service (Hito 23b)", () => {
  const services = [
    { id: "s-1", name: "Uno", durationMin: 30, price: "10", description: null, imageUrl: null },
    { id: "s-2", name: "Dos", durationMin: 60, price: "20", description: null, imageUrl: null },
  ];
  const all = { id: "r-1", serviceIds: null };
  const only = { id: "r-2", serviceIds: ["s-2"] };
  assert.deepEqual(providersOf("s-1", [all, only]).map((r) => r.id), ["r-1"]);
  assert.deepEqual(providersOf("s-2", [all, only]).map((r) => r.id), ["r-1", "r-2"]);
  assert.deepEqual(servicesOf(all, services).map((s) => s.id), ["s-1", "s-2"]);
  assert.deepEqual(servicesOf(only, services).map((s) => s.id), ["s-2"]);
});

test("productHref and serviceDescriptionOf: the service's own description wins over the landing's (Hito 23b)", () => {
  assert.equal(productHref("acme", "p-1"), "/acme/productos/p-1");
  const fromLanding = new Map([["s-1", "Texto de la landing"]]);
  assert.equal(serviceDescriptionOf({ id: "s-1", description: "Texto propio" }, fromLanding), "Texto propio");
  assert.equal(serviceDescriptionOf({ id: "s-1", description: null }, fromLanding), "Texto de la landing");
  assert.equal(serviceDescriptionOf({ id: "s-2", description: null }, fromLanding), null);
});

test("getRenderableSections shows products only when there are some (Hito 23b)", () => {
  const data = { services: [], resources: [] };
  assert.ok(!getRenderableSections(landing(), { ...data, products: null }).includes("products"));
  assert.ok(!getRenderableSections(landing(), { ...data, products: [] }).includes("products"));
  const one = [{ id: "p-1", name: "Champú", description: null, price: "9.5", imageUrl: null }];
  assert.ok(getRenderableSections(landing(), { ...data, products: one }).includes("products"));
});

test("whatsappHref opens wa.me with the full international number (Hito 24a)", () => {
  assert.equal(whatsappHref("+34 600-12.34 56"), "https://wa.me/34600123456");
});

test("getRenderableSections shows contact with only a WhatsApp number (Hito 24a)", () => {
  const data = { services: [], resources: [], products: null };
  const onlyWhatsapp = landing({ contact: { address: null, mapsUrl: null, phone: null, whatsapp: "+34 600 000 000", email: null, social: [] } });
  assert.ok(getRenderableSections(onlyWhatsapp, data).includes("contact"));
  assert.ok(!getRenderableSections(landing(), data).includes("contact"));
});

test("customSectionTitle returns the tenant's title or null (Hito 24a)", () => {
  const renamed = landing({ wording: { bookLabel: null, sectionTitles: [{ id: "services", title: "Tratamientos" }] } });
  assert.equal(customSectionTitle(renamed, "services"), "Tratamientos");
  assert.equal(customSectionTitle(renamed, "team"), null);
});

test("buildDetailJsonLd describes the page's subject and adds breadcrumbs only with absolute URLs (Hito 24a)", () => {
  const service = JSON.parse(
    buildDetailJsonLd({ name: "Acme" }, { kind: "service", name: "Corte </script>", description: null, imageUrl: null }, null),
  ) as Array<Record<string, unknown>>;
  assert.equal(service.length, 1);
  assert.equal(service[0]?.["@type"], "Service");
  assert.deepEqual(service[0]?.provider, { "@type": "LocalBusiness", name: "Acme" });
  assert.ok(!buildDetailJsonLd({ name: "Acme" }, { kind: "service", name: "</script>", description: null, imageUrl: null }, null).includes("</"));

  const person = JSON.parse(
    buildDetailJsonLd(
      { name: "Acme" },
      { kind: "person", name: "Ana", role: "Fundadora", bio: null, imageUrl: "https://example.com/a.jpg" },
      { homeUrl: "https://x.es/acme", pageUrl: "https://x.es/acme/equipo/r1" },
    ),
  ) as Array<Record<string, unknown>>;
  assert.equal(person[0]?.["@type"], "Person");
  assert.equal(person[0]?.jobTitle, "Fundadora");
  assert.equal(person[1]?.["@type"], "BreadcrumbList");
});

test("collageImages takes the cover then the gallery, at most three (Hito 24b)", () => {
  const gallery = ["a", "b", "c"].map((name) => ({ url: `https://example.com/${name}.jpg`, alt: name }));
  assert.deepEqual(collageImages({ coverImageUrl: "https://example.com/cover.jpg" }, { gallery }), [
    "https://example.com/cover.jpg",
    "https://example.com/a.jpg",
    "https://example.com/b.jpg",
  ]);
  assert.deepEqual(collageImages({ coverImageUrl: null }, { gallery: [] }), []);
});
