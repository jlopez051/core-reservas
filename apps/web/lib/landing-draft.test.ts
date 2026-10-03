import { test } from "node:test";
import assert from "node:assert/strict";
import { LANDING_SECTION_IDS, type LandingConfig } from "@core-reservas/types";
import { describeLandingSaveError, fromDraft, looksLikeHttpsUrl, moveSection, normalizePageSlugInput, pageSlugFromTitle, toDraft } from "./landing-draft";

const base: LandingConfig = {
  enabled: true,
  sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: true })),
  hero: { headline: "Titular", subheadline: null },
  about: { text: "Texto", imageUrl: "https://example.com/a.jpg" },
  gallery: [{ url: "https://example.com/g.jpg", alt: "Interior" }],
  contact: { address: "Calle 1", mapsUrl: null, phone: null, whatsapp: null, email: "a@b.com", social: [{ network: "web", url: "https://x.com" }] },
  faq: [{ question: "¿P?", answer: "R" }],
  seo: { description: null },
  highlights: [{ title: "Sin esperas", text: null }],
  serviceDescriptions: [{ serviceId: "s-1", text: "Sesión estándar" }],
  teamProfiles: [{ resourceId: "r-1", role: "Fundadora", photoUrl: "https://example.com/r.jpg", bio: null }],
  testimonials: [{ quote: "Muy bien", author: "Ana" }],
  wording: { bookLabel: "Pedir cita", sectionTitles: [{ id: "services", title: "Tratamientos" }] },
  design: { fontPair: "clasica", hero: "cover", servicesLayout: "cards", teamLayout: "row", sectionTones: [{ id: "about", tone: "inverse" }] },
  announcement: { text: "Cerrado en agosto", endsOn: "2026-08-31" },
  heroActions: { primary: "whatsapp", secondary: "book", showNextSlot: false },
  pages: [{ slug: "bonos", title: "Bonos regalo", body: "Texto", inNav: true }],
};

test("toDraft/fromDraft round-trips a valid config", () => {
  assert.deepEqual(fromDraft(toDraft(base)), base);
});

test("fromDraft trims, turns blanks into null and drops untouched rows", () => {
  const draft = toDraft(base);
  draft.headline = "   ";
  draft.aboutText = " ";
  draft.gallery.push({ url: "", alt: "" });
  draft.faq.push({ question: " ", answer: "" });
  draft.social.push({ network: "instagram", url: "  " });
  draft.email = " x@y.com ";
  const config = fromDraft(draft);
  assert.equal(config.hero.headline, null);
  assert.equal(config.about, null);
  assert.equal(config.gallery.length, 1);
  assert.equal(config.faq.length, 1);
  assert.equal(config.contact.social.length, 1);
  assert.equal(config.contact.email, "x@y.com");
});

test("fromDraft keeps half-filled rows so the API can point at them", () => {
  const draft = toDraft(base);
  draft.gallery.push({ url: "", alt: "Sin URL" });
  assert.equal(fromDraft(draft).gallery.length, 2);
});

test("moveSection swaps neighbours and ignores moves past the ends", () => {
  const sections = base.sections;
  assert.deepEqual(
    moveSection(sections, "products", -1).map((s) => s.id).slice(0, 2),
    ["products", "services"],
  );
  assert.deepEqual(moveSection(sections, "services", -1), sections);
  assert.deepEqual(moveSection(sections, "faq", 1), sections);
});

test("looksLikeHttpsUrl", () => {
  assert.equal(looksLikeHttpsUrl("https://a.com/x"), true);
  assert.equal(looksLikeHttpsUrl("http://a.com"), false);
  assert.equal(looksLikeHttpsUrl("javascript:alert(1)"), false);
  assert.equal(looksLikeHttpsUrl(""), false);
});

test("describeLandingSaveError names the editor's fields in Spanish", () => {
  const message = "Invalid request body: contact.mapsUrl: must be an absolute https:// URL; gallery.1.alt: Too small; faq.0.answer: Too small";
  const text = describeLandingSaveError(message);
  assert.match(text, /Enlace de mapa/);
  assert.match(text, /Descripción de la imagen 2/);
  assert.match(text, /Respuesta 1/);
  assert.ok(!text.includes("must be"));
  assert.match(describeLandingSaveError("something else"), /No se han podido guardar/);
});

test("fromDraft keeps descriptions and profiles of entities the editor does not list, and drops blank ones", () => {
  const draft = toDraft(base);
  draft.serviceDescriptions["s-2"] = "  ";
  draft.teamProfiles["r-2"] = { role: " ", photoUrl: "", bio: "" };
  draft.teamProfiles["r-3"] = { role: "Recepción", photoUrl: "", bio: "" };
  draft.highlights.push({ title: "", text: "" });
  draft.testimonials.push({ quote: " ", author: "" });
  const config = fromDraft(draft);
  assert.deepEqual(config.serviceDescriptions, [{ serviceId: "s-1", text: "Sesión estándar" }]);
  assert.deepEqual(config.teamProfiles.map((item) => item.resourceId), ["r-1", "r-3"]);
  assert.equal(config.teamProfiles[1]?.photoUrl, null);
  assert.equal(config.highlights.length, 1);
  assert.equal(config.testimonials.length, 1);
});

test("describeLandingSaveError names the new lists", () => {
  const text = describeLandingSaveError("Invalid request body: testimonials.1.author: Too small; teamProfiles.0.photoUrl: must be https");
  assert.match(text, /Autor de la opinión 2/);
  assert.match(text, /Foto de una persona del equipo/);
});

test("fromDraft keeps the page's own wording in section order and drops blank titles (Hito 24a)", () => {
  const draft = toDraft(base);
  draft.sectionTitles = { faq: " Dudas ", team: "   ", services: "Tratamientos" };
  draft.bookLabel = "  ";
  draft.whatsapp = " +34 600 000 000 ";
  const config = fromDraft(draft);
  assert.deepEqual(config.wording, {
    bookLabel: null,
    sectionTitles: [
      { id: "services", title: "Tratamientos" },
      { id: "faq", title: "Dudas" },
    ],
  });
  assert.equal(config.contact.whatsapp, "+34 600 000 000");
});

test("describeLandingSaveError names the wording and WhatsApp fields (Hito 24a)", () => {
  const message = describeLandingSaveError(
    "Invalid request body: contact.whatsapp: bad; wording.bookLabel: too long; wording.sectionTitles.1.title: too long",
  );
  assert.match(message, /WhatsApp/);
  assert.match(message, /Texto del botón principal/);
  assert.match(message, /Título de la sección 2/);
});

test("fromDraft stores section tones in page order and drops the default plain tone (Hito 24b)", () => {
  const draft = toDraft(base);
  draft.design.sectionTones = { faq: "tint", services: "inverse", team: "plain" };
  assert.deepEqual(fromDraft(draft).design.sectionTones, [
    { id: "services", tone: "inverse" },
    { id: "faq", tone: "tint" },
  ]);
});

test("Hito 24c: blank notice fields become null and an untouched page row is dropped", () => {
  const draft = toDraft(base);
  draft.announcementText = "  ";
  draft.announcementEndsOn = "";
  draft.pages.push({ slug: " ", title: "", body: " ", inNav: false });
  draft.pages[0] = { ...draft.pages[0], title: " Bonos regalo ", slug: " bonos " };
  const config = fromDraft(draft);
  assert.deepEqual(config.announcement, { text: null, endsOn: null });
  assert.deepEqual(config.pages, [{ slug: "bonos", title: "Bonos regalo", body: "Texto", inNav: true }]);
});

test("pageSlugFromTitle drops accents and symbols and keeps the API's limit", () => {
  assert.equal(pageSlugFromTitle("Bonos regalo"), "bonos-regalo");
  assert.equal(pageSlugFromTitle("  ¿Cómo llegar? Año 2026  "), "como-llegar-ano-2026");
  assert.equal(pageSlugFromTitle("!!!"), "");
  const long = pageSlugFromTitle("palabra ".repeat(10));
  assert.ok(long.length <= 40 && !long.endsWith("-"));
});

test("describeLandingSaveError names the page and the hero button fields", () => {
  const text = describeLandingSaveError("Invalid request body: pages.1.slug: must be lowercase; heroActions.primary: needs contact.whatsapp");
  assert.match(text, /Dirección de la página 2/);
  assert.match(text, /Botón principal de la cabecera/);
});

test("normalizePageSlugInput keeps a trailing hyphen while typing and fromDraft trims it", () => {
  assert.equal(normalizePageSlugInput("Bonos "), "bonos-");
  assert.equal(normalizePageSlugInput("-Año"), "ano");
  const draft = toDraft(base);
  draft.pages[0] = { ...draft.pages[0], slug: "bonos-" };
  assert.equal(fromDraft(draft).pages[0].slug, "bonos");
});
