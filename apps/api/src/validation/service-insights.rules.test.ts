import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TenantCalendar } from "./finance-insights.rules";
import {
  computeServiceHistory,
  computeServiceKpis,
  computeServiceResourceMix,
  computeServiceRevenueTrend,
  computeServiceTopCustomers,
  computeServiceUpcoming,
  type ServiceBookingRecord,
} from "./service-insights.rules";

// Thursday 2026-10-15, 12:00 in Madrid (CEST, UTC+2).
const NOW = new Date("2026-10-15T10:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MADRID: TenantCalendar = { timeZone: "Europe/Madrid", businessHours: {} };

let sequence = 0;
function booking(
  overrides: Partial<ServiceBookingRecord> & Pick<ServiceBookingRecord, "status" | "startTime">,
): ServiceBookingRecord {
  sequence += 1;
  return {
    id: `b-${sequence}`,
    serviceId: "svc-1",
    serviceName: "Servicio A",
    resourceId: "res-1",
    resourceName: "Sala 1",
    userId: "user-1",
    userName: "Cliente Uno",
    contactName: null,
    endTime: new Date(overrides.startTime.getTime() + HOUR),
    createdAt: new Date(overrides.startTime.getTime() - 3 * DAY),
    price: 50,
    ...overrides,
  };
}

describe("computeServiceKpis", () => {
  it("compares the last 28 full local days with the 28 before, only for the service", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), price: 40 }),
      booking({ status: "COMPLETED", startTime: new Date("2026-10-13T08:00:00Z"), price: 60, userId: "user-2" }),
      booking({ status: "NO_SHOW", startTime: new Date("2026-10-13T10:00:00Z"), userId: "user-3" }),
      booking({ status: "CANCELLED", startTime: new Date("2026-10-13T12:00:00Z"), userId: "user-4" }),
      // Another service of the tenant: counts only for the share.
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T09:00:00Z"), price: 100, serviceId: "svc-2" }),
      // Previous window.
      booking({ status: "COMPLETED", startTime: new Date("2026-09-07T08:00:00Z"), price: 30 }),
      // Today: outside both windows.
      booking({ status: "COMPLETED", startTime: new Date("2026-10-15T07:00:00Z"), price: 999 }),
    ];
    const kpis = computeServiceKpis(bookings, "svc-1", MADRID, NOW);

    assert.equal(kpis.windowDays, 28);
    assert.equal(kpis.current.income, 100);
    assert.equal(kpis.current.completedCount, 2);
    assert.equal(kpis.current.averageTicket, 50);
    assert.equal(kpis.current.incomeShare, 0.5);
    assert.equal(kpis.current.noShowRate, 0.3333);
    assert.equal(kpis.current.cancellationRate, 0.25);
    assert.equal(kpis.current.uniqueCustomers, 3);
    // user-1 had a COMPLETED visit of this service before the window.
    assert.equal(kpis.current.returningCustomerRate, 0.3333);
    assert.equal(kpis.previous.income, 30);
    assert.equal(kpis.previous.completedCount, 1);
  });

  it("returns nulls, not zeros, for ratios without data", () => {
    const kpis = computeServiceKpis([], "svc-1", MADRID, NOW);
    assert.equal(kpis.current.income, 0);
    assert.equal(kpis.current.averageTicket, null);
    assert.equal(kpis.current.incomeShare, null);
    assert.equal(kpis.current.noShowRate, null);
    assert.equal(kpis.current.cancellationRate, null);
    assert.equal(kpis.current.returningCustomerRate, null);
  });
});

describe("computeServiceResourceMix", () => {
  it("groups occupying bookings of the last 90 days by resource", () => {
    const mix = computeServiceResourceMix(
      [
        booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 2 * DAY), price: 40 }),
        booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() - 3 * DAY) }),
        booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 4 * DAY), resourceId: "res-2", resourceName: "Sala 2" }),
        booking({ status: "CANCELLED", startTime: new Date(NOW.getTime() - 4 * DAY), resourceId: "res-2", resourceName: "Sala 2" }),
        booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 100 * DAY), resourceId: "res-3", resourceName: "Sala 3" }),
        booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + DAY), resourceId: "res-3", resourceName: "Sala 3" }),
      ],
      NOW,
    );
    assert.deepEqual(
      mix.entries.map((e) => [e.resourceId, e.bookingCount, e.share, e.income]),
      [
        ["res-1", 2, 0.6667, 40],
        ["res-2", 1, 0.3333, 50],
      ],
    );
  });
});

describe("agenda, history, customers and trend", () => {
  const bookings = [
    booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 2 * DAY), contactName: "Nombre reserva" }),
    booking({ status: "PENDING", startTime: new Date(NOW.getTime() + DAY) }),
    booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 20 * DAY) }),
    booking({ status: "COMPLETED", startTime: new Date("2026-10-05T08:00:00Z"), userId: "user-2", userName: "Dos" }),
    booking({ status: "COMPLETED", startTime: new Date("2026-09-05T08:00:00Z"), userId: "user-2", userName: "Dos" }),
    booking({ status: "COMPLETED", startTime: new Date("2026-10-01T08:00:00Z") }),
  ];

  it("lists bookings of the next 14 days, soonest first, with the booking's name", () => {
    const upcoming = computeServiceUpcoming(bookings, NOW);
    assert.equal(upcoming.length, 2);
    assert.equal(upcoming[0]?.status, "PENDING");
    assert.equal(upcoming[1]?.customerName, "Nombre reserva");
    assert.equal(upcoming[1]?.resourceName, "Sala 1");
  });

  it("caps the history, most recent first", () => {
    const history = computeServiceHistory(bookings, 2);
    assert.equal(history.truncated, true);
    assert.equal(history.entries.length, 2);
    assert.ok(history.entries[0]!.startTime > history.entries[1]!.startTime);
  });

  it("ranks customers by completed visits", () => {
    const top = computeServiceTopCustomers(bookings);
    assert.deepEqual(
      top.map((c) => [c.userId, c.visitCount]),
      [
        ["user-2", 2],
        ["user-1", 1],
      ],
    );
  });

  it("sums completed income by local month", () => {
    const trend = computeServiceRevenueTrend(bookings, MADRID, NOW);
    const october = trend.months.find((m) => m.month === "2026-10");
    const september = trend.months.find((m) => m.month === "2026-09");
    assert.equal(october?.amount, 100);
    assert.equal(september?.amount, 50);
  });
});
