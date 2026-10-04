import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPrivacySections, getPrivacyController, privacyHref } from "./privacy-policy";
import type { LandingConfig, PublicTenantDto } from "@/types/public";

const emptyLegal = { legalName: null, taxId: null, address: null, contactEmail: null };

function tenant(overrides: Partial<PublicTenantDto> = {}): PublicTenantDto {
  return {
    slug: "acme",
    name: "Acme",
    logoUrl: null,
    coverImageUrl: null,
    primaryColor: "#123456",
    secondaryColor: "#654321",
    timezone: "Europe/Madrid",
    businessHours: {},
    mood: "editorial",
    landing: null,
    legal: emptyLegal,
    siteBackground: null,
    closures: [],
    whatsappNotices: false,
    ...overrides,
  };
}

function landingWithContact(address: string | null, email: string | null): LandingConfig {
  return {
    enabled: true,
    sections: [],
    hero: { headline: null, subheadline: null },
    about: null,
    gallery: [],
    contact: { address, mapsUrl: null, phone: null, whatsapp: null, email, social: [] },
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
  };
}

test("controller: legal fields win over the landing contact", () => {
  const controller = getPrivacyController(
    tenant({
      legal: { legalName: "Acme S.L.", taxId: "B1", address: "Calle 1", contactEmail: "rgpd@acme.es" },
      landing: landingWithContact("Otra calle", "hola@acme.es"),
    }),
  );
  assert.deepEqual(controller, { name: "Acme S.L.", taxId: "B1", address: "Calle 1", contactEmail: "rgpd@acme.es" });
});

test("controller: falls back to the trade name and the published landing contact", () => {
  const controller = getPrivacyController(tenant({ landing: landingWithContact("Calle 2", "hola@acme.es") }));
  assert.deepEqual(controller, { name: "Acme", taxId: null, address: "Calle 2", contactEmail: "hola@acme.es" });
});

test("controller: nothing set gives only the trade name", () => {
  assert.deepEqual(getPrivacyController(tenant()), { name: "Acme", taxId: null, address: null, contactEmail: null });
});

test("sections: identity line skips missing parts and the contact falls back to the business", () => {
  const sections = buildPrivacySections({ name: "Acme", taxId: null, address: null, contactEmail: null }, "Acme");
  assert.equal(sections[0].paragraphs[0], "El responsable del tratamiento es Acme.");
  assert.match(sections[0].paragraphs[1], /contactando con Acme por sus canales habituales/);
});

test("sections: full identity and email", () => {
  const sections = buildPrivacySections(
    { name: "Acme S.L.", taxId: "B1", address: "Calle 1", contactEmail: "rgpd@acme.es" },
    "Acme",
  );
  assert.equal(sections[0].paragraphs[0], "El responsable del tratamiento es Acme S.L. · NIF B1 · Calle 1.");
  assert.ok(sections.every((s) => s.paragraphs.length > 0));
  assert.match(sections.at(-1)!.paragraphs[0], /rgpd@acme\.es/);
});

test("sections: a name ending in a full stop does not get a second one", () => {
  const sections = buildPrivacySections({ name: "Acme S.L.", taxId: null, address: null, contactEmail: null }, "Acme");
  assert.equal(sections[0].paragraphs[0], "El responsable del tratamiento es Acme S.L.");
});

test("privacyHref encodes the slug", () => {
  assert.equal(privacyHref("acme"), "/acme/privacidad");
  assert.equal(privacyHref("a b"), "/a%20b/privacidad");
});
