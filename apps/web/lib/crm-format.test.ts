import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCrmListQuery, crmExportUrl } from "./crm-api";
import { CRM_SEGMENT_DESCRIPTIONS, CRM_SEGMENT_LABELS, formatCrmDate, formatVisitFrequency } from "./crm-format";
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
