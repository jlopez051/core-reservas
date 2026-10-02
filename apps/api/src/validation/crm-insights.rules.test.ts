import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BookingStatus } from "@prisma/client";
import {
  computeAverageLeadDays,
  computeCustomerInsights,
  computeExpectedVisit,
  computePreferences,
  computeReliability,
  computeServiceMix,
  computeSpendComparison,
  CRM_COMPARISON_MIN_CUSTOMERS,
} from "./crm-insights.rules";
import { computeCustomerStats, groupBookingsByUser, type CrmBookingRecord } from "./crm.rules";
import type { DemandHeatmap, TenantCalendar } from "./finance-insights.rules";

/**
 * Tests for the per-customer analytics (Hito 20g). Fixtures only, fixed
 * `now`. Calendar in UTC so local hours equal the fixture hours.
 */

const NOW = new Date("2026-10-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const CALENDAR: TenantCalendar = { timeZone: "UTC", businessHours: null };

function daysAgo(n: number, hour = 10): Date {
  const d = new Date(NOW.getTime() - n * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
}

let seq = 0;
function booking(userId: string, status: BookingStatus, startTime: Date, overrides: Partial<CrmBookingRecord> = {}): CrmBookingRecord {
  seq += 1;
  return {
    id: `b${seq}`,
    userId,
    serviceId: "s1",
    serviceName: "Servicio A",
    resourceId: "r1",
    resourceName: "Recurso A",
    status,
    startTime,
    endTime: new Date(startTime.getTime() + 30 * 60 * 1000),
    price: 20,
    contactName: null,
    createdAt: new Date(startTime.getTime() - 2 * DAY),
    updatedAt: new Date(startTime.getTime() - 2 * DAY),
    ...overrides,
  };
}

describe("computeExpectedVisit", () => {
  const base = { nextBookingAt: null, lastVisitAt: daysAgo(10), averageDaysBetweenVisits: 30 };

  it("is 'booked' when there is an upcoming booking", () => {
    const next = new Date(NOW.getTime() + 3 * DAY);
    assert.deepEqual(computeExpectedVisit({ ...base, nextBookingAt: next }, NOW), {
      status: "booked",
      expectedAt: next,
      daysUntil: null,
      daysLate: null,
    });
  });

  it("is 'unknown' without a pace", () => {
    assert.equal(computeExpectedVisit({ ...base, averageDaysBetweenVisits: null }, NOW).status, "unknown");
    assert.equal(computeExpectedVisit({ ...base, lastVisitAt: null }, NOW).status, "unknown");
  });

  it("is 'on_time' before last visit + mean gap", () => {
    const result = computeExpectedVisit(base, NOW);
    assert.equal(result.status, "on_time");
    assert.equal(result.daysUntil, 20);
  });

  it("is 'late' with whole days past the expected date", () => {
    const result = computeExpectedVisit({ ...base, lastVisitAt: daysAgo(45, 12) }, NOW);
    assert.equal(result.status, "late");
    assert.equal(result.daysLate, 15);
  });

  it("is still 'on_time' within the first day past due", () => {
    const result = computeExpectedVisit({ ...base, lastVisitAt: new Date(NOW.getTime() - 30.5 * DAY) }, NOW);
    assert.equal(result.status, "on_time");
    assert.equal(result.daysUntil, 0);
  });
});

describe("computeSpendComparison", () => {
  function tenant(spends: number[]): Map<string, CrmBookingRecord[]> {
    return groupBookingsByUser(spends.map((price, i) => booking(`u${i}`, "COMPLETED", daysAgo(5), { price })));
  }

  it("ranks the customer against the others with visits", () => {
    const byUser = tenant([10, 20, 30, 40, 50]);
    const result = computeSpendComparison(byUser, "u3");
    assert.equal(result.customersCompared, 5);
    assert.equal(result.spendPercentile, 0.75);
    assert.equal(result.businessAverageTicket, 30);
    assert.equal(result.ticketDifferenceRate, 0.33);
  });

  it("gives no percentile below the minimum pool", () => {
    const byUser = tenant(Array.from({ length: CRM_COMPARISON_MIN_CUSTOMERS - 1 }, (_, i) => 10 * (i + 1)));
    const result = computeSpendComparison(byUser, "u0");
    assert.equal(result.spendPercentile, null);
    assert.notEqual(result.ticketDifferenceRate, null);
  });

  it("gives no percentile or ticket difference to a customer without visits", () => {
    const byUser = tenant([10, 20, 30, 40, 50]);
    byUser.set("ghost", [booking("ghost", "CANCELLED", daysAgo(5))]);
    const result = computeSpendComparison(byUser, "ghost");
    assert.equal(result.spendPercentile, null);
    assert.equal(result.ticketDifferenceRate, null);
    assert.equal(result.customersCompared, 5);
  });

  it("ignores non-completed bookings in the business ticket", () => {
    const byUser = groupBookingsByUser([
      booking("a", "COMPLETED", daysAgo(5), { price: 30 }),
      booking("a", "NO_SHOW", daysAgo(4), { price: 500 }),
    ]);
    assert.equal(computeSpendComparison(byUser, "a").businessAverageTicket, 30);
  });
});

describe("computePreferences", () => {
  function grid(counts: Record<string, Record<number, number>>, fromHour = 8, toHour = 22): DemandHeatmap {
    const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
    const rows = weekdays.map((weekday) => ({
      weekday,
      counts: Array.from({ length: toHour - fromHour }, (_, i) => counts[weekday]?.[fromHour + i] ?? 0),
    }));
    const totalBookings = rows.reduce((s, r) => s + r.counts.reduce((a, c) => a + c, 0), 0);
    return { windowDays: 365, fromHour, toHour, totalBookings, maxCount: 0, rows };
  }

  it("names the busiest weekday and band", () => {
    const result = computePreferences(grid({ tue: { 17: 2, 18: 1 }, fri: { 10: 1 } }));
    assert.deepEqual(result, { preferredWeekday: "tue", preferredDayBand: "afternoon" });
  });

  it("returns nulls below the minimum sample", () => {
    assert.deepEqual(computePreferences(grid({ tue: { 17: 2 } })), { preferredWeekday: null, preferredDayBand: null });
  });

  it("breaks ties towards the earliest day and band", () => {
    const result = computePreferences(grid({ wed: { 9: 2 }, mon: { 13: 2 } }));
    assert.deepEqual(result, { preferredWeekday: "mon", preferredDayBand: "morning" });
  });
});

describe("computeServiceMix", () => {
  it("computes shares over non-cancelled bookings, biggest first", () => {
    const mix = computeServiceMix([
      booking("u", "COMPLETED", daysAgo(30), { serviceId: "s1", serviceName: "A" }),
      booking("u", "COMPLETED", daysAgo(20), { serviceId: "s1", serviceName: "A" }),
      booking("u", "NO_SHOW", daysAgo(10), { serviceId: "s1", serviceName: "A" }),
      booking("u", "COMPLETED", daysAgo(5), { serviceId: "s2", serviceName: "B", resourceId: "r2", resourceName: "R2" }),
      booking("u", "CANCELLED", daysAgo(3), { serviceId: "s3", serviceName: "C" }),
    ]);
    assert.deepEqual(
      mix.services.map((s) => [s.id, s.count, s.share]),
      [
        ["s1", 3, 0.75],
        ["s2", 1, 0.25],
      ],
    );
    assert.deepEqual(
      mix.resources.map((r) => [r.id, r.share]),
      [
        ["r1", 0.75],
        ["r2", 0.25],
      ],
    );
    assert.equal(mix.latestNewService?.id, "s2");
  });

  it("names no 'latest new service' with a single service", () => {
    const mix = computeServiceMix([booking("u", "COMPLETED", daysAgo(30)), booking("u", "COMPLETED", daysAgo(3))]);
    assert.equal(mix.latestNewService, null);
  });

  it("returns empty shares without bookings", () => {
    assert.deepEqual(computeServiceMix([]), { services: [], resources: [], latestNewService: null });
  });
});

describe("lead times", () => {
  it("averages days from creation to start, skipping cancelled and inconsistent rows", () => {
    const start = daysAgo(1);
    const lead = computeAverageLeadDays([
      booking("u", "COMPLETED", start, { createdAt: new Date(start.getTime() - 1 * DAY) }),
      booking("u", "CONFIRMED", start, { createdAt: new Date(start.getTime() - 4 * DAY) }),
      booking("u", "CANCELLED", start, { createdAt: new Date(start.getTime() - 40 * DAY) }),
      booking("u", "COMPLETED", start, { createdAt: new Date(start.getTime() + HOUR) }),
    ]);
    assert.equal(lead, 2.5);
    assert.equal(computeAverageLeadDays([]), null);
  });

  it("averages hours of notice on cancellations made before the start", () => {
    const start = daysAgo(1);
    const result = computeReliability([
      booking("u", "CANCELLED", start, { updatedAt: new Date(start.getTime() - 2 * HOUR) }),
      booking("u", "CANCELLED", start, { updatedAt: new Date(start.getTime() - 48 * HOUR) }),
      booking("u", "CANCELLED", start, { updatedAt: new Date(start.getTime() + HOUR) }),
      booking("u", "COMPLETED", start),
    ]);
    assert.deepEqual(result, { averageCancellationLeadHours: 25, cancellationsMeasured: 2 });
  });
});

describe("computeCustomerInsights", () => {
  const customer = { createdAt: daysAgo(400) };

  it("estimates the 12-month value only from 3 visits up", () => {
    const own = [
      booking("u", "COMPLETED", daysAgo(60), { price: 30 }),
      booking("u", "COMPLETED", daysAgo(30), { price: 30 }),
      booking("u", "COMPLETED", daysAgo(0, 9), { price: 30 }),
    ];
    const stats = computeCustomerStats(customer, own, NOW);
    const insights = computeCustomerInsights({ userId: "u", own, stats, bookingsByUser: groupBookingsByUser(own), calendar: CALENDAR, now: NOW });
    assert.equal(insights.estimatedVisitsPerYear, 12.2);
    assert.equal(insights.estimatedAnnualValue, 365);
    assert.equal(insights.spentLast12Months, 90);

    const two = own.slice(0, 2);
    const twoStats = computeCustomerStats(customer, two, NOW);
    const fewer = computeCustomerInsights({ userId: "u", own: two, stats: twoStats, bookingsByUser: groupBookingsByUser(two), calendar: CALENDAR, now: NOW });
    assert.equal(fewer.estimatedAnnualValue, null);
    assert.equal(fewer.estimatedVisitsPerYear, null);
  });

  it("builds 12 local months with visits and amount, current month last", () => {
    const own = [
      booking("u", "COMPLETED", new Date("2026-09-10T10:00:00Z"), { price: 25 }),
      booking("u", "COMPLETED", new Date("2026-09-20T10:00:00Z"), { price: 15 }),
      booking("u", "NO_SHOW", new Date("2026-08-20T10:00:00Z"), { price: 99 }),
      booking("u", "COMPLETED", new Date("2025-01-10T10:00:00Z"), { price: 50 }),
    ];
    const stats = computeCustomerStats(customer, own, NOW);
    const insights = computeCustomerInsights({ userId: "u", own, stats, bookingsByUser: groupBookingsByUser(own), calendar: CALENDAR, now: NOW });
    assert.equal(insights.months.length, 12);
    assert.deepEqual(insights.months.at(-1), { month: "2026-10", visits: 0, amount: 0, isCurrent: true });
    assert.deepEqual(insights.months.at(-2), { month: "2026-09", visits: 2, amount: 40, isCurrent: false });
    assert.equal(insights.months.at(-3)?.amount, 0);
    assert.equal(insights.spentLast12Months, 40);
  });

  it("builds the habits grid over the last year and excludes cancelled bookings", () => {
    const own = [
      booking("u", "COMPLETED", new Date("2026-09-15T17:00:00Z")), // tue
      booking("u", "COMPLETED", new Date("2026-09-22T18:00:00Z")), // tue
      booking("u", "NO_SHOW", new Date("2026-09-29T17:30:00Z")), // tue
      booking("u", "CANCELLED", new Date("2026-09-26T10:00:00Z")), // sat
      booking("u", "COMPLETED", new Date("2025-06-01T10:00:00Z")), // out of window
    ];
    const stats = computeCustomerStats(customer, own, NOW);
    const insights = computeCustomerInsights({ userId: "u", own, stats, bookingsByUser: groupBookingsByUser(own), calendar: CALENDAR, now: NOW });
    assert.equal(insights.habits.heatmap.totalBookings, 3);
    assert.equal(insights.habits.preferredWeekday, "tue");
    assert.equal(insights.habits.preferredDayBand, "afternoon");
    assert.equal(insights.habits.averageLeadDays, 2);
  });
});
