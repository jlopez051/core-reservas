import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  combineRevenueTrends,
  productsShare,
  formatCurrencyAmount,
  formatDayMonth,
  formatDaysInactive,
  formatHours,
  formatMonthLong,
  formatMonthShort,
  formatRatePercent,
  formatSignedPercent,
  formatWholePercent,
  parseGoalInput,
  previousMonthRange,
} from "./finanzas-format";

describe("formatCurrencyAmount", () => {
  it("formats EUR with the euro symbol, not a bare number", () => {
    const result = formatCurrencyAmount(1234.5, "EUR");
    assert.match(result, /€/);
    assert.doesNotMatch(result, /^1234\.5$/);
  });

  it("formats USD with the dollar symbol", () => {
    const result = formatCurrencyAmount(1234.5, "USD");
    assert.match(result, /\$/);
  });

  it("EUR and USD render visibly differently for the same amount (the whole point of currencyCode)", () => {
    const eur = formatCurrencyAmount(100, "EUR");
    const usd = formatCurrencyAmount(100, "USD");
    assert.notEqual(eur, usd);
  });

  it("falls back to '<amount> <code>' for a well-formed but unrecognized code instead of throwing", () => {
    const result = formatCurrencyAmount(10, "ZZZ");
    assert.doesNotThrow(() => formatCurrencyAmount(10, "ZZZ"));
    assert.match(result, /ZZZ/);
  });

  it("formats zero without throwing (new tenant with no revenue yet)", () => {
    assert.doesNotThrow(() => formatCurrencyAmount(0, "EUR"));
  });
});

describe("formatSignedPercent", () => {
  it("prefixes a positive value with '+'", () => {
    assert.equal(formatSignedPercent(12.34), "+12.3%");
  });

  it("keeps the negative sign as-is for a negative value", () => {
    assert.equal(formatSignedPercent(-40), "-40.0%");
  });

  it("does not add a '+' for exactly zero", () => {
    assert.equal(formatSignedPercent(0), "0.0%");
  });
});

describe("formatRatePercent", () => {
  it("converts a 0..1 fraction to a percent string with no sign", () => {
    assert.equal(formatRatePercent(0.5), "50.0%");
  });

  it("handles zero (no recurring customers yet)", () => {
    assert.equal(formatRatePercent(0), "0.0%");
  });
});

describe("formatDaysInactive", () => {
  it("uses singular for exactly 1 day", () => {
    assert.equal(formatDaysInactive(1), "hace 1 día");
  });

  it("uses plural for 0 and for >1 days", () => {
    assert.equal(formatDaysInactive(0), "hace 0 días");
    assert.equal(formatDaysInactive(200), "hace 200 días");
  });
});

describe("Hito 20b formatters", () => {
  it("formats month and day labels from fixed tables", () => {
    assert.equal(formatMonthShort("2026-10"), "oct");
    assert.equal(formatMonthLong("2026-01"), "enero 2026");
    assert.equal(formatDayMonth("2026-10-05"), "5 oct");
  });

  it("formats hours and whole percents", () => {
    assert.equal(formatHours(12), "12 h");
    assert.equal(formatHours(1.5), "1,5 h");
    assert.equal(formatWholePercent(0.4677), "47 %");
  });

  it("previousMonthRange wraps January to December of the previous year", () => {
    assert.deepEqual(previousMonthRange(2026, 10), { from: "2026-09-01", to: "2026-09-30" });
    assert.deepEqual(previousMonthRange(2027, 1), { from: "2026-12-01", to: "2026-12-31" });
    assert.deepEqual(previousMonthRange(2028, 3), { from: "2028-02-01", to: "2028-02-29" });
  });

  it("parseGoalInput accepts Spanish and plain numbers, empties clear, junk is invalid", () => {
    assert.equal(parseGoalInput("3.500,50"), 3500.5);
    assert.equal(parseGoalInput("3500"), 3500);
    assert.equal(parseGoalInput("3500.5"), 3500.5);
    assert.equal(parseGoalInput("12.000"), 12000);
    assert.equal(parseGoalInput("1.250.000"), 1250000);
    assert.equal(parseGoalInput("12.50"), 12.5);
    assert.equal(parseGoalInput("  "), null);
    assert.equal(parseGoalInput("0"), undefined);
    assert.equal(parseGoalInput("-20"), undefined);
    assert.equal(parseGoalInput("abc"), undefined);
  });
});

describe("Hito 23a: products in Finanzas", () => {
  const point = (month: string, amount: number, previousYearAmount: number | null) => ({
    month,
    amount,
    bookingCount: 1,
    previousYearAmount,
    isCurrent: false,
  });

  it("adds bookings and products bucket by bucket", () => {
    const combined = combineRevenueTrends(
      { months: [point("2026-09", 100, 80), point("2026-10", 50, null)], weeks: [{ weekStart: "2026-10-05", amount: 10, bookingCount: 1, isCurrent: true }] },
      { months: [point("2026-09", 20.1, 5), point("2026-10", 0, 3)], weeks: [{ weekStart: "2026-10-05", amount: 2.5, bookingCount: 2, isCurrent: true }] },
    );
    assert.deepEqual(
      combined.months.map((m) => [m.amount, m.bookingCount, m.previousYearAmount]),
      [
        [120.1, 2, 85],
        [50, 2, null],
      ],
    );
    assert.equal(combined.weeks[0]?.amount, 12.5);
  });

  it("computes the weight of products, or null without income", () => {
    assert.equal(productsShare(25, 75), 0.25);
    assert.equal(productsShare(0, 0), null);
  });
});
