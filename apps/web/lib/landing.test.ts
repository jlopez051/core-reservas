import { test } from "node:test";
import assert from "node:assert/strict";
import { LANDING_SECTION_IDS, type LandingConfig } from "@core-reservas/types";
import type { PublicTenantDto } from "@/types/public";
import { bookingHref, buildLocalBusinessJsonLd, getRenderableSections, getTenantWeekday, getWeeklyHours } from "./landing";

function landing(overrides: Partial<LandingConfig> = {}): LandingConfig {
  return {
    enabled: true,
    sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: true })),
    hero: { headline: null, subheadline: null },
    about: null,
    gallery: [],
    contact: { address: null, mapsUrl: null, phone: null, email: null, social: [] },
    faq: [],
    seo: { description: null },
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
  timezone: "Europe/Madrid",
  businessHours: { mon: { open: "09:00", close: "18:00" }, sun: null },
  mood: "editorial",
  landing: null,
  legal: { legalName: null, taxId: null, address: null, contactEmail: null },
};

test("bookingHref encodes the slug and the optional service id", () => {
  assert.equal(bookingHref("acme"), "/acme/reservar");
  assert.equal(bookingHref("acme", "a b&c"), "/acme/reservar?servicio=a%20b%26c");
});

test("getRenderableSections keeps the tenant's order and skips empty optional sections", () => {
  const empty = getRenderableSections(landing(), { services: [], resources: [] });
  assert.deepEqual(empty, ["services", "hours"]);

  const reordered = landing({
    sections: [...LANDING_SECTION_IDS].reverse().map((id) => ({ id, visible: true })),
    about: { text: "x", imageUrl: null },
    faq: [{ question: "q", answer: "a" }],
    contact: { address: null, mapsUrl: null, phone: null, email: null, social: [{ network: "web", url: "https://x.com" }] },
  });
  const full = getRenderableSections(reordered, { services: null, resources: [{ id: "r1", name: "Ana" }] });
  assert.deepEqual(full, ["faq", "contact", "hours", "team", "about", "services"]);
});

test("getRenderableSections honours hidden sections", () => {
  const hidden = landing({
    about: { text: "x", imageUrl: null },
    sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: id !== "about" })),
  });
  assert.ok(!getRenderableSections(hidden, { services: [], resources: [] }).includes("about"));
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
    landing({ contact: { address: "Calle 1", mapsUrl: null, phone: "+34 600", email: null, social: [] } }),
  );
  assert.ok(!json.includes("</script>"));
  const parsed = JSON.parse(json) as Record<string, unknown>;
  assert.equal(parsed["@type"], "LocalBusiness");
  assert.equal(parsed.telephone, "+34 600");
  assert.equal(parsed.image, "https://example.com/cover.jpg");
  assert.equal((parsed.openingHoursSpecification as unknown[]).length, 1);
  assert.ok(!("email" in parsed));
});
