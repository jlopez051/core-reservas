import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LandingConfig } from "@core-reservas/types";
import { landingConfigSchema, readLandingConfig } from "./landing.schema";
import { createDefaultLandingConfig, LANDING_LIMITS } from "../validation/landing.rules";

function validLanding(): LandingConfig {
  return {
    ...createDefaultLandingConfig(),
    enabled: true,
    hero: { headline: "Titular", subheadline: null },
    about: { text: "Texto", imageUrl: "https://example.com/a.jpg" },
    gallery: [{ url: "https://example.com/g.jpg", alt: "Interior" }],
    contact: {
      address: "Calle 1",
      mapsUrl: "https://maps.example.com/x",
      phone: "+34 600 000 000",
      whatsapp: "+34 600 000 000",
      email: "hola@example.com",
      social: [{ network: "instagram", url: "https://instagram.com/x" }],
    },
    faq: [{ question: "¿Pregunta?", answer: "Respuesta" }],
    seo: { description: "Descripción" },
  };
}

describe("landingConfigSchema", () => {
  it("accepts a full valid landing", () => {
    assert.equal(landingConfigSchema.safeParse(validLanding()).success, true);
  });

  it("normalizes blank optional texts and email to null", () => {
    const input = validLanding();
    const parsed = landingConfigSchema.parse({
      ...input,
      hero: { headline: "   ", subheadline: "" },
      contact: { ...input.contact, email: " " },
    });
    assert.equal(parsed.hero.headline, null);
    assert.equal(parsed.hero.subheadline, null);
    assert.equal(parsed.contact.email, null);
  });

  it("rejects non-https URLs anywhere", () => {
    const input = validLanding();
    const bad = [
      { ...input, about: { text: "x", imageUrl: "javascript:alert(1)" } },
      { ...input, gallery: [{ url: "http://example.com/g.jpg", alt: "x" }] },
      { ...input, contact: { ...input.contact, mapsUrl: "data:text/html,x" } },
      { ...input, contact: { ...input.contact, social: [{ network: "web", url: "ftp://x.com" }] } },
    ];
    for (const value of bad) {
      assert.equal(landingConfigSchema.safeParse(value).success, false);
    }
  });

  it("rejects unknown keys (strict)", () => {
    assert.equal(landingConfigSchema.safeParse({ ...validLanding(), html: "<b>x</b>" }).success, false);
    const input = validLanding();
    assert.equal(
      landingConfigSchema.safeParse({ ...input, hero: { ...input.hero, extra: "x" } }).success,
      false,
    );
  });

  it("enforces length and count limits", () => {
    const input = validLanding();
    assert.equal(
      landingConfigSchema.safeParse({ ...input, hero: { headline: "a".repeat(LANDING_LIMITS.headline + 1), subheadline: null } })
        .success,
      false,
    );
    const tooMany = Array.from({ length: LANDING_LIMITS.galleryItems + 1 }, () => input.gallery[0]);
    assert.equal(landingConfigSchema.safeParse({ ...input, gallery: tooMany }).success, false);
  });

  it("rejects hidden required sections", () => {
    const input = validLanding();
    const sections = input.sections.map((s) => (s.id === "services" ? { ...s, visible: false } : s));
    assert.equal(landingConfigSchema.safeParse({ ...input, sections }).success, false);
  });
});

describe("readLandingConfig", () => {
  it("returns the stored landing when valid", () => {
    const stored = validLanding();
    assert.deepEqual(readLandingConfig({ mood: "editorial", landing: stored }), stored);
  });

  it("falls back to the unpublished default for missing or invalid data", () => {
    const fallback = createDefaultLandingConfig();
    assert.deepEqual(readLandingConfig(null), fallback);
    assert.deepEqual(readLandingConfig({}), fallback);
    assert.deepEqual(readLandingConfig([]), fallback);
    assert.deepEqual(readLandingConfig({ landing: { ...validLanding(), enabled: "yes" } }), fallback);
  });
});

describe("landingConfigSchema — Hito 21d content", () => {
  function withNewContent(): LandingConfig {
    return {
      ...validLanding(),
      highlights: [{ title: "Sin esperas", text: null }],
      serviceDescriptions: [{ serviceId: "s-1", text: "La sesión estándar." }],
      teamProfiles: [{ resourceId: "r-1", role: "Fundadora", photoUrl: "https://example.com/r.jpg", bio: "Diez años en el oficio." }],
      testimonials: [{ quote: "Muy puntuales.", author: "Carmen" }],
    };
  }

  it("accepts highlights, service descriptions, team profiles and testimonials", () => {
    const parsed = landingConfigSchema.parse(withNewContent());
    assert.equal(parsed.teamProfiles[0]?.role, "Fundadora");
    assert.equal(parsed.testimonials.length, 1);
  });

  it("keeps a team profile stored before the bio existed valid, with bio null, and caps the bio (Hito 23b)", () => {
    const input = withNewContent();
    const legacy = { ...input, teamProfiles: [{ resourceId: "r-1", role: "Fundadora", photoUrl: null }] };
    assert.equal(landingConfigSchema.parse(legacy).teamProfiles[0]?.bio, null);
    const long = { ...input, teamProfiles: [{ resourceId: "r-1", role: null, photoUrl: null, bio: "x".repeat(LANDING_LIMITS.teamBio + 1) }] };
    assert.equal(landingConfigSchema.safeParse(long).success, false);
  });

  it("rejects a non-https team photo and two entries for the same service or resource", () => {
    const input = withNewContent();
    const bad = [
      { ...input, teamProfiles: [{ resourceId: "r-1", role: null, photoUrl: "http://example.com/r.jpg" }] },
      { ...input, serviceDescriptions: [{ serviceId: "s-1", text: "a" }, { serviceId: "s-1", text: "b" }] },
      { ...input, teamProfiles: [{ resourceId: "r-1", role: null, photoUrl: null }, { resourceId: "r-1", role: "x", photoUrl: null }] },
    ];
    for (const value of bad) {
      assert.equal(landingConfigSchema.safeParse(value).success, false);
    }
  });

  it("rejects more testimonials than the limit and an empty quote", () => {
    const input = withNewContent();
    const many = Array.from({ length: LANDING_LIMITS.testimonials + 1 }, () => ({ quote: "x", author: "y" }));
    assert.equal(landingConfigSchema.safeParse({ ...input, testimonials: many }).success, false);
    assert.equal(landingConfigSchema.safeParse({ ...input, testimonials: [{ quote: " ", author: "y" }] }).success, false);
  });

  it("keeps a landing saved before Hito 21d published, with the new sections slotted into its own order", () => {
    const legacy = {
      enabled: true,
      sections: ["about", "services", "team", "gallery", "hours", "contact", "faq"].map((id) => ({ id, visible: true })),
      hero: { headline: "Titular", subheadline: null },
      about: { text: "Texto", imageUrl: null },
      gallery: [],
      contact: { address: null, mapsUrl: null, phone: null, email: null, social: [] },
      faq: [],
      seo: { description: null },
    };
    const landing = readLandingConfig({ landing: legacy });
    assert.equal(landing.enabled, true);
    assert.deepEqual(
      landing.sections.map((section) => section.id),
      ["about", "highlights", "services", "products", "team", "gallery", "testimonials", "hours", "contact", "faq"],
    );
    assert.deepEqual(landing.highlights, []);
    assert.deepEqual(landing.testimonials, []);
  });
});

describe("landingConfigSchema — Hito 24a wording and WhatsApp", () => {
  it("keeps a landing stored before Hito 24a valid, with the default wording and no WhatsApp", () => {
    const { wording: _wording, ...stored } = validLanding();
    const { whatsapp: _whatsapp, ...contact } = stored.contact;
    const parsed = landingConfigSchema.parse({ ...stored, contact });
    assert.deepEqual(parsed.wording, { bookLabel: null, sectionTitles: [] });
    assert.equal(parsed.contact.whatsapp, null);
  });

  it("accepts own section titles and a book label, and normalizes a blank label to null", () => {
    const parsed = landingConfigSchema.parse({
      ...validLanding(),
      wording: { bookLabel: "  ", sectionTitles: [{ id: "services", title: "Tratamientos" }] },
    });
    assert.equal(parsed.wording.bookLabel, null);
    assert.deepEqual(parsed.wording.sectionTitles, [{ id: "services", title: "Tratamientos" }]);
  });

  it("rejects two titles for one section, an unknown section and an over-long label", () => {
    const input = validLanding();
    const bad = [
      { ...input, wording: { bookLabel: null, sectionTitles: [{ id: "faq", title: "A" }, { id: "faq", title: "B" }] } },
      { ...input, wording: { bookLabel: null, sectionTitles: [{ id: "blog", title: "A" }] } },
      { ...input, wording: { bookLabel: "x".repeat(LANDING_LIMITS.bookLabel + 1), sectionTitles: [] } },
    ];
    for (const value of bad) {
      assert.equal(landingConfigSchema.safeParse(value).success, false);
    }
  });

  it("accepts a WhatsApp number with its country code and rejects one without it", () => {
    const input = validLanding();
    const withNumber = (whatsapp: string) => ({ ...input, contact: { ...input.contact, whatsapp } });
    assert.equal(landingConfigSchema.safeParse(withNumber("+34 600-123.456")).success, true);
    assert.equal(landingConfigSchema.safeParse(withNumber("600 123 456")).success, false);
    assert.equal(landingConfigSchema.safeParse(withNumber("+34 6")).success, false);
    assert.equal(landingConfigSchema.parse(withNumber(" ")).contact.whatsapp, null);
  });
});

describe("landingConfigSchema — Hito 24b design", () => {
  it("keeps a landing stored before Hito 24b valid, with the Mood's own design", () => {
    const { design: _design, ...stored } = validLanding();
    assert.deepEqual(landingConfigSchema.parse(stored).design, {
      fontPair: "mood",
      hero: "mood",
      servicesLayout: "mood",
      teamLayout: "mood",
      sectionTones: [],
    });
  });

  it("accepts closed choices and rejects unknown values or two tones for one section", () => {
    const input = validLanding();
    const design = { fontPair: "clasica", hero: "cover", servicesLayout: "cards", teamLayout: "row", sectionTones: [{ id: "about", tone: "inverse" }] };
    assert.equal(landingConfigSchema.safeParse({ ...input, design }).success, true);
    const bad = [
      { ...design, fontPair: "comic-sans" },
      { ...design, hero: "video" },
      { ...design, sectionTones: [{ id: "about", tone: "red" }] },
      { ...design, sectionTones: [{ id: "faq", tone: "tint" }, { id: "faq", tone: "plain" }] },
      { ...design, fontSize: 40 },
    ];
    for (const value of bad) {
      assert.equal(landingConfigSchema.safeParse({ ...input, design: value }).success, false);
    }
  });
});

describe("landingConfigSchema — Hito 24c notice, hero buttons and own pages", () => {
  it("keeps a landing stored before Hito 24c valid, with no notice, the usual buttons and no pages", () => {
    const { announcement: _a, heroActions: _h, pages: _p, ...stored } = validLanding();
    const parsed = landingConfigSchema.parse(stored);
    assert.deepEqual(parsed.announcement, { text: null, endsOn: null });
    assert.deepEqual(parsed.heroActions, { primary: "book", secondary: "services", showNextSlot: false });
    assert.deepEqual(parsed.pages, []);
  });

  it("accepts a notice with a real end date and rejects an impossible one", () => {
    const input = validLanding();
    const ok = landingConfigSchema.parse({ ...input, announcement: { text: " Cerrado en agosto ", endsOn: "2026-08-31" } });
    assert.deepEqual(ok.announcement, { text: "Cerrado en agosto", endsOn: "2026-08-31" });
    for (const endsOn of ["2026-02-30", "31/08/2026", "2026-8-1"]) {
      assert.equal(landingConfigSchema.safeParse({ ...input, announcement: { text: "Aviso", endsOn } }).success, false);
    }
    const tooLong = { text: "x".repeat(LANDING_LIMITS.announcementText + 1), endsOn: null };
    assert.equal(landingConfigSchema.safeParse({ ...input, announcement: tooLong }).success, false);
  });

  it("requires the public number a contact button opens, and two different buttons", () => {
    const input = validLanding();
    assert.equal(landingConfigSchema.safeParse({ ...input, heroActions: { primary: "whatsapp", secondary: "book", showNextSlot: false } }).success, true);
    const noNumbers = { ...input, contact: { ...input.contact, whatsapp: null, phone: null } };
    assert.equal(landingConfigSchema.safeParse({ ...noNumbers, heroActions: { primary: "whatsapp", secondary: "book", showNextSlot: false } }).success, false);
    assert.equal(landingConfigSchema.safeParse({ ...noNumbers, heroActions: { primary: "book", secondary: "call", showNextSlot: false } }).success, false);
    assert.equal(landingConfigSchema.safeParse({ ...input, heroActions: { primary: "book", secondary: "book", showNextSlot: false } }).success, false);
    assert.equal(landingConfigSchema.safeParse({ ...input, heroActions: { primary: "services", secondary: "none", showNextSlot: false } }).success, false);
  });

  it("accepts up to three pages with distinct URL-safe addresses", () => {
    const input = validLanding();
    const page = { slug: "bonos-regalo", title: "Bonos regalo", body: "## Cómo funcionan\n\n- Válidos un año", inNav: true };
    assert.equal(landingConfigSchema.safeParse({ ...input, pages: [page] }).success, true);
    const bad = [
      [{ ...page, slug: "Bonos Regalo" }],
      [{ ...page, slug: "bonos--regalo" }],
      [{ ...page, slug: "../admin" }],
      [{ ...page, body: "  " }],
      [page, { ...page, title: "Otra" }],
      [page, { ...page, slug: "a" }, { ...page, slug: "b" }, { ...page, slug: "c" }],
    ];
    for (const pages of bad) {
      assert.equal(landingConfigSchema.safeParse({ ...input, pages }).success, false);
    }
  });
});
