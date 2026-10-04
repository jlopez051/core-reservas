import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildTemplateParameters,
  firstName,
  formatNoticeDateTime,
  placeholderCount,
  toTemplateParameter,
  WHATSAPP_TEMPLATES,
  type WhatsAppTemplateKey,
} from "./whatsapp-templates";

const KEYS = Object.keys(WHATSAPP_TEMPLATES) as WhatsAppTemplateKey[];

describe("WHATSAPP_TEMPLATES (Meta's template rules)", () => {
  it("uses unique lowercase names", () => {
    const names = KEYS.map((key) => WHATSAPP_TEMPLATES[key].name);
    assert.equal(new Set(names).size, names.length);
    for (const name of names) {
      assert.match(name, /^[a-z0-9_]{1,512}$/);
    }
  });

  it("numbers placeholders 1..n in order, with one example each", () => {
    for (const key of KEYS) {
      const { body, example } = WHATSAPP_TEMPLATES[key];
      const found = (body.match(/\{\{(\d+)\}\}/g) ?? []).map((p) => Number(p.slice(2, -2)));
      assert.deepEqual(found, found.map((_, i) => i + 1), key);
      assert.equal(example.length, found.length, key);
    }
  });

  it("never starts or ends a body with a placeholder and stays under Meta's 1024 characters", () => {
    for (const key of KEYS) {
      const { body } = WHATSAPP_TEMPLATES[key];
      assert.doesNotMatch(body, /^\s*\{\{/, key);
      assert.doesNotMatch(body, /\}\}\s*$/, key);
      assert.ok(body.length < 1024, key);
    }
  });

  it("are all Utility and name no niche term", () => {
    for (const key of KEYS) {
      assert.equal(WHATSAPP_TEMPLATES[key].category, "UTILITY");
      const text = [WHATSAPP_TEMPLATES[key].body, ...WHATSAPP_TEMPLATES[key].example].join(" ");
      assert.doesNotMatch(text, /paciente|corte|doctor|mesa/i, key);
    }
  });
});

describe("toTemplateParameter", () => {
  it("removes line breaks, tabs and long runs of spaces", () => {
    assert.equal(toTemplateParameter("Estudio\nOlivo\t   Centro"), "Estudio Olivo Centro");
  });
  it("cuts long values and never returns an empty one", () => {
    assert.equal(Array.from(toTemplateParameter("á".repeat(500))).length, 120);
    assert.equal(toTemplateParameter("  \n "), "-");
  });
});

describe("firstName", () => {
  it("keeps only the first word", () => {
    assert.equal(firstName("  Lucía   Martín Ruiz "), "Lucía");
    assert.equal(firstName(""), "-");
  });
});

describe("formatNoticeDateTime", () => {
  it("formats on the business's clock without the year", () => {
    assert.deepEqual(formatNoticeDateTime(new Date("2026-10-08T08:30:00Z"), "Europe/Madrid"), ["jueves, 8 de octubre", "10:30"]);
  });
  it("falls back to ISO pieces with an invalid zone", () => {
    assert.deepEqual(formatNoticeDateTime(new Date("2026-10-08T08:30:00Z"), "Nowhere/Invalid"), ["2026-10-08", "08:30"]);
  });
});

describe("buildTemplateParameters", () => {
  const data = {
    customerName: "Lucía Martín",
    tenantName: "Estudio Olivo",
    serviceName: "Sesión completa",
    startTime: new Date("2026-10-08T08:30:00Z"),
    timezone: "Europe/Madrid",
    link: "https://example.com/estudio-olivo/reserva/tok",
  };

  it("fills every placeholder of each template", () => {
    for (const key of KEYS) {
      assert.equal(buildTemplateParameters(key, data).length, placeholderCount(WHATSAPP_TEMPLATES[key].body), key);
    }
  });

  it("follows the shared order", () => {
    assert.deepEqual(buildTemplateParameters("bookingConfirmed", data), [
      "Lucía",
      "Estudio Olivo",
      "Sesión completa",
      "jueves, 8 de octubre",
      "10:30",
      "https://example.com/estudio-olivo/reserva/tok",
    ]);
  });

  it("needs a link only where the template has one", () => {
    const { link: _link, ...withoutLink } = data;
    assert.equal(buildTemplateParameters("customerCancellationReceipt", withoutLink).length, 5);
    assert.throws(() => buildTemplateParameters("bookingReminder", withoutLink));
  });
});
