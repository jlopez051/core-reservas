import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastRatio } from "./contrast";
import {
  activeAnnouncement,
  buildSitemapXml,
  findOwnPage,
  ownPageHref,
  pageSummary,
  parsePageBody,
  resolveHeroActions,
  shareImageContent,
  sitemapPaths,
  tenantToday,
} from "./landing-extras";

const contact = { address: null, mapsUrl: null, phone: "+34 960 000 000", whatsapp: "+34 600 123 456", email: null, social: [] };
const wording = { bookLabel: "Pedir cita", sectionTitles: [] };

test("tenantToday reads the date on the business's clock", () => {
  // 23:30 UTC on 31 Aug is already 1 Sep in Madrid.
  const now = new Date("2026-08-31T23:30:00Z");
  assert.equal(tenantToday("Europe/Madrid", now), "2026-09-01");
  assert.equal(tenantToday("UTC", now), "2026-08-31");
  assert.equal(tenantToday("Mars/Olympus", now), null);
});

test("activeAnnouncement shows the notice through its last day, in the business's timezone", () => {
  const announcement = { text: "Cerrado en agosto", endsOn: "2026-08-31" };
  assert.equal(activeAnnouncement({ announcement }, "Europe/Madrid", new Date("2026-08-31T21:00:00Z")), "Cerrado en agosto");
  assert.equal(activeAnnouncement({ announcement }, "Europe/Madrid", new Date("2026-08-31T22:30:00Z")), null);
  assert.equal(activeAnnouncement({ announcement: { text: "Siempre", endsOn: null } }, "Europe/Madrid"), "Siempre");
  assert.equal(activeAnnouncement({ announcement: { text: null, endsOn: null } }, "Europe/Madrid"), null);
  assert.equal(activeAnnouncement({ announcement }, "Mars/Olympus"), null);
});

test("resolveHeroActions builds both buttons and falls back when a number is missing", () => {
  const both = resolveHeroActions("lumbre", { contact, wording, heroActions: { primary: "whatsapp", secondary: "book", showNextSlot: false } }, "Lumbre", "seccion-services");
  assert.equal(both.primary.href, "https://wa.me/34600123456");
  assert.equal(both.primary.external, true);
  assert.equal(both.secondary?.href, "/lumbre/reservar");
  assert.equal(both.secondary?.label, "Pedir cita");

  const call = resolveHeroActions("lumbre", { contact, wording, heroActions: { primary: "book", secondary: "call", showNextSlot: false } }, "Lumbre", "x");
  assert.equal(call.secondary?.href, "tel:+34960000000");

  const noNumbers = { ...contact, phone: null, whatsapp: null };
  const fallback = resolveHeroActions("lumbre", { contact: noNumbers, wording, heroActions: { primary: "whatsapp", secondary: "call", showNextSlot: false } }, "L", "x");
  assert.equal(fallback.primary.kind, "book");
  assert.equal(fallback.secondary, null);

  const repeated = resolveHeroActions("lumbre", { contact: noNumbers, wording, heroActions: { primary: "whatsapp", secondary: "book", showNextSlot: false } }, "L", "x");
  assert.equal(repeated.primary.kind, "book");
  assert.equal(repeated.secondary, null);

  const services = resolveHeroActions("lumbre", { contact, wording, heroActions: { primary: "book", secondary: "services", showNextSlot: false } }, "L", "seccion-services");
  assert.equal(services.secondary?.href, "#seccion-services");
  assert.equal(resolveHeroActions("l", { contact, wording, heroActions: { primary: "book", secondary: "none", showNextSlot: false } }, "L", "x").secondary, null);
});

test("parsePageBody splits paragraphs, subheadings and lists without reading markup", () => {
  const blocks = parsePageBody("Intro línea 1\nlínea 2\n\n## Cómo funcionan\n- Uno\n- Dos\n\n<b>no</b> es HTML\r\n- Tres");
  assert.deepEqual(blocks, [
    { kind: "paragraph", text: "Intro línea 1\nlínea 2" },
    { kind: "heading", text: "Cómo funcionan" },
    { kind: "list", items: ["Uno", "Dos"] },
    { kind: "paragraph", text: "<b>no</b> es HTML" },
    { kind: "list", items: ["Tres"] },
  ]);
  assert.deepEqual(parsePageBody("##   \n-  \n\n"), []);
});

test("pageSummary takes the first paragraph and cuts it", () => {
  assert.equal(pageSummary("## Título\n\nPrimer  párrafo\nsigue"), "Primer párrafo sigue");
  assert.equal(pageSummary("x".repeat(200), 20)?.length, 20);
  assert.equal(pageSummary("- solo lista"), null);
});

test("own pages: href and lookup", () => {
  assert.equal(ownPageHref("estudio lumbre", "bonos"), "/estudio%20lumbre/p/bonos");
  const landing = { pages: [{ slug: "bonos", title: "Bonos", body: "x", inNav: true }] };
  assert.equal(findOwnPage(landing, "bonos")?.title, "Bonos");
  assert.equal(findOwnPage(landing, "otra"), null);
});

test("sitemap lists the public pages and escapes URLs", () => {
  const paths = sitemapPaths("lumbre", { pages: [{ slug: "bonos", title: "B", body: "x", inNav: false }] }, {
    serviceIds: ["s1"],
    resourceIds: ["r1"],
    productIds: ["p1"],
  });
  assert.deepEqual(paths, ["/lumbre", "/lumbre/reservar", "/lumbre/p/bonos", "/lumbre/servicios/s1", "/lumbre/equipo/r1", "/lumbre/productos/p1"]);
  const xml = buildSitemapXml(["https://x.com/a?b=1&c=2"]);
  assert.match(xml, /<loc>https:\/\/x\.com\/a\?b=1&amp;c=2<\/loc>/);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
});

test("shareImageContent uses the headline, the first address line and a readable colour pair", () => {
  const content = shareImageContent(
    { name: "Estudio Lumbre", primaryColor: "#2f6b4f" },
    { hero: { headline: null, subheadline: null }, seo: { description: "Masajes en Valencia" }, contact: { ...contact, address: "Calle Mayor 12\n46001 Valencia" } },
  );
  assert.equal(content.line, "Masajes en Valencia");
  assert.equal(content.place, "Calle Mayor 12");
  assert.ok(contrastRatio(content.background, content.foreground) >= 4.5);
  const pale = shareImageContent({ name: "X", primaryColor: "#fff3a8" }, { hero: { headline: "H", subheadline: null }, seo: { description: null }, contact });
  assert.ok(contrastRatio(pale.background, pale.foreground) >= 4.5);
  assert.equal(pale.place, null);
});
