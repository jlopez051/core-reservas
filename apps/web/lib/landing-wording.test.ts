import { test } from "node:test";
import assert from "node:assert/strict";
import { bookLabel, defaultSectionTitle, navLabel, sectionTitle } from "./landing-wording";

const renamed = { wording: { bookLabel: "Pedir cita", sectionTitles: [{ id: "services" as const, title: "Tratamientos" }, { id: "contact" as const, title: "Dónde estamos" }] } };
const plain = { wording: { bookLabel: null, sectionTitles: [] } };

test("sectionTitle uses the tenant's title, else the default heading", () => {
  assert.equal(sectionTitle(renamed, "services"), "Tratamientos");
  assert.equal(sectionTitle(plain, "services"), defaultSectionTitle("services"));
  assert.equal(sectionTitle(plain, "contact"), "Ubicación y contacto");
});

test("navLabel keeps the short default for contact unless the tenant renamed it", () => {
  assert.equal(navLabel(plain, "contact"), "Contacto");
  assert.equal(navLabel(renamed, "contact"), "Dónde estamos");
});

test("bookLabel falls back to the default with no landing or no label", () => {
  assert.equal(bookLabel(renamed), "Pedir cita");
  assert.equal(bookLabel(plain), "Reservar");
  assert.equal(bookLabel(null), "Reservar");
});
