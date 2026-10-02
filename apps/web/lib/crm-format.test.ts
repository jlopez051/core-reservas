import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCrmListQuery, crmExportUrl } from "./crm-api";
import {
  CRM_SEGMENT_DESCRIPTIONS,
  CRM_SEGMENT_LABELS,
  describeExpectedVisit,
  describePreferredSlot,
  formatDecimal,
  describeSpendPercentile,
  describeTicketDifference,
  formatCrmDate,
  formatLeadDays,
  formatNoticeHours,
  formatVisitFrequency,
} from "./crm-format";
import { CRM_SEGMENTS } from "@/types/crm";

describe("crm-format", () => {
  it("has a label and a description for every segment", () => {
    for (const s of CRM_SEGMENTS) {
      assert.ok(CRM_SEGMENT_LABELS[s].length > 0);
      assert.ok(CRM_SEGMENT_DESCRIPTIONS[s].length > 0);
    }
  });

  it("formats null dates as a dash", () => {
    assert.equal(formatCrmDate(null), "—");
  });

  it("formats visit frequency", () => {
    assert.equal(formatVisitFrequency(null), "—");
    assert.equal(formatVisitFrequency(0.4), "cada día");
    assert.equal(formatVisitFrequency(20.6), "cada 21 días");
  });
});

describe("buildCrmListQuery", () => {
  it("omits empty params", () => {
    assert.equal(buildCrmListQuery({}), "");
    assert.equal(buildCrmListQuery({ search: "   " }), "");
  });

  it("encodes every given param", () => {
    assert.equal(
      buildCrmListQuery({ search: "José 600", segment: "vip", sort: "totalSpent", order: "desc", page: 2, pageSize: 25 }),
      "?search=Jos%C3%A9+600&segment=vip&sort=totalSpent&order=desc&page=2&pageSize=25",
    );
  });
});

describe("crmExportUrl", () => {
  it("keeps filters and drops paging", () => {
    assert.equal(
      crmExportUrl({ segment: "vip", tagId: "t1", page: 3, pageSize: 25 }),
      "/api/crm/users/export.csv?segment=vip&tagId=t1",
    );
  });
});

describe("crm-format, Hito 20g", () => {
  it("describes the expected visit in each state", () => {
    const at = "2026-10-20T10:00:00.000Z";
    assert.equal(describeExpectedVisit({ status: "booked", expectedAt: at, daysUntil: null, daysLate: null }).value, "Tiene reserva");
    assert.equal(describeExpectedVisit({ status: "on_time", expectedAt: at, daysUntil: 0, daysLate: null }).hint, "a tiempo: le toca hoy");
    assert.equal(describeExpectedVisit({ status: "on_time", expectedAt: at, daysUntil: 5, daysLate: null }).hint, "a tiempo: le toca en 5 días");
    assert.equal(describeExpectedVisit({ status: "late", expectedAt: at, daysUntil: null, daysLate: 1 }).value, "Se retrasa 1 día");
    assert.equal(describeExpectedVisit({ status: "unknown", expectedAt: null, daysUntil: null, daysLate: null }).value, "—");
  });

  it("describes the comparison with the business", () => {
    assert.equal(describeSpendPercentile(null), null);
    assert.equal(describeSpendPercentile(0.746), "Gasta más que el 75 % de tus clientes");
    assert.equal(describeSpendPercentile(1), "Es quien más ha gastado de tus clientes");
    assert.equal(describeTicketDifference(null), null);
    assert.equal(describeTicketDifference(0.03), "en la media del negocio");
    assert.equal(describeTicketDifference(0.33), "un 33 % más alto que la media");
    assert.equal(describeTicketDifference(-0.2), "un 20 % más bajo que la media");
  });

  it("names the preferred slot with a plural weekday", () => {
    assert.equal(describePreferredSlot("tue", "afternoon"), "Suele venir los martes por la tarde.");
    assert.equal(describePreferredSlot("sat", "morning"), "Suele venir los sábados por la mañana.");
    assert.equal(describePreferredSlot(null, "morning"), null);
  });

  it("formats lead times and cancellation notice", () => {
    assert.equal(formatLeadDays(null), "—");
    assert.equal(formatLeadDays(0.4), "el mismo día");
    assert.equal(formatLeadDays(1.2), "1 día");
    assert.equal(formatLeadDays(11.6), "12 días");
    assert.equal(formatNoticeHours(null), "—");
    assert.equal(formatNoticeHours(5.4), "5 h");
    assert.equal(formatNoticeHours(50), "2 días");
    assert.equal(formatDecimal(10.2), "10,2");
  });
});
