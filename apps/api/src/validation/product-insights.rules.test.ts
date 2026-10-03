import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TenantCalendar } from "./finance-insights.rules";
import {
  computeBookingIncomeWindows,
  computeProductKpis,
  computeProductRanking,
  computeProductRevenueTrend,
  computeProductSaleHistory,
  computeProductSummaries,
  computeProductTopCustomers,
  isValidSaleQuantity,
  isValidSoldAt,
  saleAmount,
  type ProductSaleRecord,
} from "./product-insights.rules";

// Thursday 2026-10-15, 12:00 in Madrid (CEST, UTC+2).
const NOW = new Date("2026-10-15T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const MADRID: TenantCalendar = { timeZone: "Europe/Madrid", businessHours: {} };

let sequence = 0;
function sale(overrides: Partial<ProductSaleRecord> & Pick<ProductSaleRecord, "soldAt">): ProductSaleRecord {
  sequence += 1;
  return {
    id: `s-${sequence}`,
    productId: "p-1",
    productName: "Crema",
    quantity: 1,
    unitPrice: 15.5,
    userId: null,
    userName: null,
    bookingId: null,
    operatorName: "Admin",
    voidedAt: null,
    ...overrides,
  };
}

describe("sale rules", () => {
  it("multiplies to cents", () => {
    assert.equal(saleAmount({ quantity: 3, unitPrice: 0.1 }), 0.3);
  });

  it("accepts whole units between 1 and 999", () => {
    assert.equal(isValidSaleQuantity(1), true);
    assert.equal(isValidSaleQuantity(999), true);
    assert.equal(isValidSaleQuantity(0), false);
    assert.equal(isValidSaleQuantity(1.5), false);
    assert.equal(isValidSaleQuantity(1000), false);
  });

  it("rejects sales in the future beyond the clock tolerance", () => {
    assert.equal(isValidSoldAt(new Date(NOW.getTime() - DAY), NOW), true);
    assert.equal(isValidSoldAt(new Date(NOW.getTime() + 60_000), NOW), true);
    assert.equal(isValidSoldAt(new Date(NOW.getTime() + 10 * 60_000), NOW), false);
    assert.equal(isValidSoldAt(new Date("nope"), NOW), false);
  });
});

describe("computeProductKpis", () => {
  it("compares the last 28 full local days with the 28 before and ignores voided sales", () => {
    const sales = [
      sale({ soldAt: new Date("2026-10-12T08:00:00Z"), quantity: 2, userId: "u-1", userName: "Uno" }),
      sale({ soldAt: new Date("2026-10-13T08:00:00Z"), userId: "u-1", userName: "Uno" }),
      sale({ soldAt: new Date("2026-10-13T09:00:00Z") }),
      sale({ soldAt: new Date("2026-10-13T10:00:00Z"), voidedAt: new Date("2026-10-13T11:00:00Z") }),
      sale({ soldAt: new Date("2026-09-10T08:00:00Z"), unitPrice: 10 }),
      // Today: outside both windows.
      sale({ soldAt: new Date("2026-10-15T07:00:00Z"), unitPrice: 999 }),
    ];
    const kpis = computeProductKpis(sales, MADRID, NOW);
    assert.equal(kpis.current.income, 62);
    assert.equal(kpis.current.units, 4);
    assert.equal(kpis.current.saleCount, 3);
    assert.equal(kpis.current.averageTicket, 20.67);
    assert.equal(kpis.current.uniqueCustomers, 1);
    assert.equal(kpis.previous.income, 10);
  });

  it("returns a null ticket without sales", () => {
    assert.equal(computeProductKpis([], MADRID, NOW).current.averageTicket, null);
  });
});

describe("computeBookingIncomeWindows", () => {
  it("sums completed bookings over the same windows", () => {
    const income = computeBookingIncomeWindows(
      [
        { status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), price: 40 },
        { status: "CANCELLED", startTime: new Date("2026-10-12T09:00:00Z"), price: 40 },
        { status: "COMPLETED", startTime: new Date("2026-09-10T08:00:00Z"), price: 30 },
      ],
      MADRID,
      NOW,
    );
    assert.deepEqual(income, { current: 40, previous: 30 });
  });
});

describe("ranking, summaries, customers, history and trend", () => {
  const sales = [
    sale({ soldAt: new Date(NOW.getTime() - 2 * DAY), quantity: 2, userId: "u-1", userName: "Uno" }),
    sale({ soldAt: new Date(NOW.getTime() - 3 * DAY), productId: "p-2", productName: "Champú", unitPrice: 50, userId: "u-2", userName: "Dos" }),
    sale({ soldAt: new Date(NOW.getTime() - 100 * DAY), productId: "p-2", productName: "Champú", unitPrice: 50 }),
    sale({ soldAt: new Date(NOW.getTime() - DAY), voidedAt: NOW }),
    sale({ soldAt: new Date("2026-10-15T06:00:00Z") }),
  ];

  it("ranks products by income in the last 90 days", () => {
    const ranking = computeProductRanking(sales, NOW);
    assert.deepEqual(
      ranking.entries.map((e) => [e.productId, e.units, e.income, e.share]),
      [
        ["p-2", 1, 50, 0.5181],
        ["p-1", 3, 46.5, 0.4819],
      ],
    );
  });

  it("summarises the current month per product, today included", () => {
    const summaries = computeProductSummaries(sales, ["p-1", "p-2", "p-3"], MADRID, NOW);
    assert.deepEqual(
      summaries.map((s) => [s.productId, s.units, s.income]),
      [
        ["p-1", 3, 46.5],
        ["p-2", 1, 50],
        ["p-3", 0, 0],
      ],
    );
    assert.equal(summaries[0]?.lastSoldAt, "2026-10-15T06:00:00.000Z");
    assert.equal(summaries[2]?.lastSoldAt, null);
  });

  it("ranks named customers by income and leaves anonymous sales out", () => {
    const top = computeProductTopCustomers(sales);
    assert.deepEqual(
      top.map((c) => [c.userId, c.units, c.income]),
      [
        ["u-2", 1, 50],
        ["u-1", 2, 31],
      ],
    );
  });

  it("keeps voided sales in the history, marked, most recent first", () => {
    const history = computeProductSaleHistory(sales);
    assert.equal(history.entries[0]?.soldAt, "2026-10-15T06:00:00.000Z");
    assert.equal(history.entries.filter((e) => e.voidedAt !== null).length, 1);
    assert.equal(history.truncated, false);
  });

  it("buckets counted sales by local month", () => {
    const trend = computeProductRevenueTrend(sales, MADRID, NOW);
    const october = trend.months.find((m) => m.month === "2026-10");
    assert.equal(october?.amount, 96.5);
    assert.equal(october?.bookingCount, 3);
  });
});
