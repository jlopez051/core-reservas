import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCrmCsv,
  CRM_SEGMENT_CSV_LABELS,
  escapeCsvCell,
  isValidNoteBody,
  isValidTagColorKey,
  isValidTagName,
  NOTE_BODY_MAX_LENGTH,
  TAG_NAME_MAX_LENGTH,
  type CrmCsvRow,
} from "./crm-records.rules";

describe("note and tag validation", () => {
  it("rejects blank and oversized note bodies", () => {
    assert.equal(isValidNoteBody("   "), false);
    assert.equal(isValidNoteBody("Prefiere por la tarde"), true);
    assert.equal(isValidNoteBody("x".repeat(NOTE_BODY_MAX_LENGTH)), true);
    assert.equal(isValidNoteBody("x".repeat(NOTE_BODY_MAX_LENGTH + 1)), false);
  });

  it("rejects blank and oversized tag names", () => {
    assert.equal(isValidTagName(""), false);
    assert.equal(isValidTagName("Habitual"), true);
    assert.equal(isValidTagName("x".repeat(TAG_NAME_MAX_LENGTH + 1)), false);
  });

  it("accepts only palette keys, never raw colors", () => {
    assert.equal(isValidTagColorKey("brand"), true);
    assert.equal(isValidTagColorKey("#ff0000"), false);
    assert.equal(isValidTagColorKey("red"), false);
  });
});

describe("escapeCsvCell", () => {
  it("quotes cells with separators, quotes or line breaks", () => {
    assert.equal(escapeCsvCell("Pérez, Ana"), '"Pérez, Ana"');
    assert.equal(escapeCsvCell('Dice "hola"'), '"Dice ""hola"""');
    assert.equal(escapeCsvCell("a\nb"), '"a\nb"');
  });

  it("neutralizes formula prefixes in free text", () => {
    assert.equal(escapeCsvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(escapeCsvCell("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(escapeCsvCell("-1+1"), "'-1+1");
  });

  it("keeps validated phone numbers intact", () => {
    assert.equal(escapeCsvCell("+34600123456", false), "+34600123456");
  });
});

describe("buildCrmCsv", () => {
  const row: CrmCsvRow = {
    id: "u1",
    name: "=Ana",
    phoneNumber: "+34600123456",
    email: null,
    createdAt: new Date("2025-08-27T10:00:00Z"),
    segment: "recurring",
    visitCount: 6,
    lastVisitAt: new Date("2026-09-26T10:00:00Z"),
    nextBookingAt: null,
    totalSpent: 345,
    tagIds: ["t1", "t2"],
    tagNames: ["Habitual", "Prefiere tarde"],
    unreliable: false,
    noShowCountLast12Months: 1,
    marketingConsent: true,
    marketingConsentAt: new Date("2026-09-01T09:00:00Z"),
    anonymized: false,
  };

  it("starts with a BOM and the header, uses CRLF", () => {
    const csv = buildCrmCsv([row], "EUR", CRM_SEGMENT_CSV_LABELS);
    assert.ok(csv.startsWith("\uFEFFNombre,Teléfono,"));
    assert.equal(csv.split("\r\n").length, 3);
  });

  it("writes one neutralized, well-formed line per customer", () => {
    const line = buildCrmCsv([row], "EUR", CRM_SEGMENT_CSV_LABELS).split("\r\n")[1];
    assert.equal(
      line,
      "'=Ana,+34600123456,,Recurrente,6,2026-09-26,,345.00,EUR,Habitual | Prefiere tarde,2025-08-27,1,Sí,2026-09-01",
    );
  });
});
