import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FinanceBookingRecord } from "./finance-analytics.rules";
import {
  buildBookingsCsv,
  computeDemandHeatmap,
  computeMonthForecast,
  computeOccupancy,
  computeRevenueTrend,
  parseIsoDateKey,
  rangeLengthDays,
  readMonthlyRevenueGoal,
  resolveTimeZone,
  DEMAND_HEATMAP_DEFAULT_FROM_HOUR,
  DEMAND_HEATMAP_DEFAULT_TO_HOUR,
  REVENUE_TREND_MONTHS,
  REVENUE_TREND_WEEKS,
  type TenantCalendar,
} from "./finance-insights.rules";

// Thursday 2026-10-15, 12:00 in Madrid (CEST, UTC+2).
const NOW = new Date("2026-10-15T10:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const WEEKDAY_HOURS = { open: "09:00", close: "17:00" };
const MADRID_WEEKDAYS: TenantCalendar = {
  timeZone: "Europe/Madrid",
  businessHours: { mon: WEEKDAY_HOURS, tue: WEEKDAY_HOURS, wed: WEEKDAY_HOURS, thu: WEEKDAY_HOURS, fri: WEEKDAY_HOURS },
};
const RESOURCE = { id: "res-1", name: "Sala 1" };

let sequence = 0;
function booking(
  overrides: Partial<FinanceBookingRecord> & Pick<FinanceBookingRecord, "status" | "startTime">,
): FinanceBookingRecord {
  sequence += 1;
  return {
    id: `b-${sequence}`,
    serviceId: "svc-1",
    userId: "user-1",
    resourceId: RESOURCE.id,
    endTime: new Date(overrides.startTime.getTime() + HOUR),
    createdAt: new Date(overrides.startTime.getTime() - 3 * DAY),
    price: 50,
    ...overrides,
  };
}

describe("computeOccupancy (F1)", () => {
  it("divides booked CONFIRMED/COMPLETED hours by opening hours of the last 28 full local days", () => {
    const bookings = [
      // Monday 12 Oct, 10:00 Madrid.
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), price: 40 }),
      booking({ status: "CONFIRMED", startTime: new Date("2026-10-13T08:00:00Z"), price: 30 }),
      // Never occupy a slot.
      booking({ status: "PENDING", startTime: new Date("2026-10-13T10:00:00Z") }),
      booking({ status: "CANCELLED", startTime: new Date("2026-10-13T12:00:00Z") }),
      // Today is still being sold: outside the window.
      booking({ status: "COMPLETED", startTime: new Date("2026-10-15T07:00:00Z"), price: 999 }),
      // Older than 28 days.
      booking({ status: "COMPLETED", startTime: new Date("2026-09-16T08:00:00Z"), price: 999 }),
    ];
    const result = computeOccupancy(bookings, [RESOURCE], MADRID_WEEKDAYS, NOW);

    assert.equal(result.status, "ok");
    // 20 weekdays × 8 h × 1 resource.
    assert.equal(result.availableHours, 160);
    assert.equal(result.bookedHours, 2);
    assert.equal(result.occupancyRate, 0.0125);
    assert.equal(result.incomeGenerated, 40);
    assert.equal(result.incomePerAvailableHour, 0.25);
    const monday = result.byWeekday.find((row) => row.weekday === "mon");
    assert.deepEqual(monday, { weekday: "mon", availableHours: 32, bookedHours: 1, occupancyRate: 0.0313 });
    const saturday = result.byWeekday.find((row) => row.weekday === "sat");
    assert.equal(saturday?.occupancyRate, null);
    assert.deepEqual(result.byResource, [
      { resourceId: "res-1", resourceName: "Sala 1", bookedHours: 2, occupancyRate: 0.0125, incomeGenerated: 40 },
    ]);
  });

  it("buckets by the tenant's local date, not UTC", () => {
    // 14 Oct 23:30 UTC is already Thursday 15 Oct (today) in Madrid: excluded.
    const bookings = [booking({ status: "COMPLETED", startTime: new Date("2026-10-14T23:30:00Z") })];
    const result = computeOccupancy(bookings, [RESOURCE], MADRID_WEEKDAYS, NOW);
    assert.equal(result.bookedHours, 0);
  });

  it("counts every local day exactly once across a DST change", () => {
    // Europe/Madrid falls back on Sunday 25 Oct 2026. Open every day 09-17.
    const everyDay = Object.fromEntries(
      ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [day, WEEKDAY_HOURS]),
    );
    const result = computeOccupancy([], [RESOURCE], { timeZone: "Europe/Madrid", businessHours: everyDay }, new Date("2026-11-02T00:30:00Z"));
    assert.equal(result.availableHours, 28 * 8);
  });

  it("ignores bookings of inactive resources for time, but keeps their income", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), resourceId: "gone", price: 20 }),
    ];
    const result = computeOccupancy(bookings, [RESOURCE], MADRID_WEEKDAYS, NOW);
    assert.equal(result.bookedHours, 0);
    assert.equal(result.incomeGenerated, 20);
    assert.equal(result.byResource[0]?.incomeGenerated, 0);
  });

  it("reports no_business_hours instead of a fake 0 % when no opening window exists", () => {
    const result = computeOccupancy([], [RESOURCE], { timeZone: "Europe/Madrid", businessHours: {} }, NOW);
    assert.equal(result.status, "no_business_hours");
    assert.equal(result.occupancyRate, null);
    assert.equal(result.incomePerAvailableHour, null);
    assert.equal(result.availableHours, 0);
  });

  it("reports no_resources when the tenant has no active resource", () => {
    const result = computeOccupancy([], [], MADRID_WEEKDAYS, NOW);
    assert.equal(result.status, "no_resources");
    assert.equal(result.occupancyRate, null);
  });
});

describe("computeDemandHeatmap (F2)", () => {
  it("counts non-cancelled bookings by local weekday and hour inside the opening span", () => {
    const bookings = [
      // Tuesday 13 Oct, 10:30 Madrid.
      booking({ status: "PENDING", startTime: new Date("2026-10-13T08:30:00Z") }),
      booking({ status: "COMPLETED", startTime: new Date("2026-10-13T08:00:00Z") }),
      booking({ status: "CANCELLED", startTime: new Date("2026-10-13T08:00:00Z") }),
    ];
    const result = computeDemandHeatmap(bookings, MADRID_WEEKDAYS, NOW);
    assert.equal(result.fromHour, 9);
    assert.equal(result.toHour, 17);
    assert.equal(result.totalBookings, 2);
    assert.equal(result.maxCount, 2);
    const tuesday = result.rows.find((row) => row.weekday === "tue");
    assert.equal(tuesday?.counts[10 - 9], 2);
    assert.equal(result.rows.length, 7);
    assert.ok(result.rows.every((row) => row.counts.length === 8));
  });

  it("widens the span so a booking outside opening hours is never dropped", () => {
    // Tuesday 13 Oct, 20:00 Madrid.
    const bookings = [booking({ status: "CONFIRMED", startTime: new Date("2026-10-13T18:00:00Z") })];
    const result = computeDemandHeatmap(bookings, MADRID_WEEKDAYS, NOW);
    assert.equal(result.toHour, 21);
    assert.equal(result.rows.find((row) => row.weekday === "tue")?.counts[20 - 9], 1);
  });

  it("falls back to a default span with no hours and no bookings", () => {
    const result = computeDemandHeatmap([], { timeZone: "Europe/Madrid", businessHours: null }, NOW);
    assert.equal(result.fromHour, DEMAND_HEATMAP_DEFAULT_FROM_HOUR);
    assert.equal(result.toHour, DEMAND_HEATMAP_DEFAULT_TO_HOUR);
    assert.equal(result.maxCount, 0);
  });
});

describe("computeRevenueTrend (F3)", () => {
  it("returns 12 local months and 12 weeks, oldest first, current flagged", () => {
    const result = computeRevenueTrend([], MADRID_WEEKDAYS, NOW);
    assert.equal(result.months.length, REVENUE_TREND_MONTHS);
    assert.equal(result.months[0]?.month, "2025-11");
    assert.equal(result.months.at(-1)?.month, "2026-10");
    assert.equal(result.months.at(-1)?.isCurrent, true);
    assert.equal(result.weeks.length, REVENUE_TREND_WEEKS);
    assert.equal(result.weeks.at(-1)?.weekStart, "2026-10-12");
    assert.equal(result.weeks[0]?.weekStart, "2026-07-27");
  });

  it("assigns a booking to its local month (30 Sep 22:30 UTC is 1 Oct in Madrid)", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date("2026-09-30T22:30:00Z"), price: 30 }),
      booking({ status: "COMPLETED", startTime: new Date("2026-10-02T08:00:00Z"), price: 20 }),
      booking({ status: "CONFIRMED", startTime: new Date("2026-10-02T09:00:00Z"), price: 999 }),
    ];
    const result = computeRevenueTrend(bookings, MADRID_WEEKDAYS, NOW);
    assert.deepEqual(
      { amount: result.months.at(-1)?.amount, count: result.months.at(-1)?.bookingCount },
      { amount: 50, count: 2 },
    );
    assert.equal(result.months.at(-2)?.amount, 0);
  });

  it("previous-year amount is null without history that old and 0 when history exists", () => {
    const bookings = [booking({ status: "COMPLETED", startTime: new Date("2025-10-10T08:00:00Z"), price: 70 })];
    const result = computeRevenueTrend(bookings, MADRID_WEEKDAYS, NOW);
    assert.equal(result.months.at(-1)?.previousYearAmount, 70);
    // September 2025 is before the first booking: no history, not "0".
    assert.equal(result.months.at(-2)?.previousYearAmount, null);
  });
});

describe("computeMonthForecast (F6 + F7)", () => {
  const history = [
    // September: one booking that entered after the 15th (pickup), one before.
    booking({
      status: "COMPLETED",
      startTime: new Date("2026-09-20T08:00:00Z"),
      createdAt: new Date("2026-09-16T08:00:00Z"),
      price: 80,
    }),
    booking({
      status: "COMPLETED",
      startTime: new Date("2026-09-20T09:00:00Z"),
      createdAt: new Date("2026-09-10T08:00:00Z"),
      price: 999,
    }),
    // August: pickup of 40.
    booking({
      status: "COMPLETED",
      startTime: new Date("2026-08-25T08:00:00Z"),
      createdAt: new Date("2026-08-15T08:00:00Z"),
      price: 40,
    }),
  ];
  const thisMonth = [
    booking({ status: "COMPLETED", startTime: new Date("2026-10-05T08:00:00Z"), price: 100 }),
    booking({ status: "CONFIRMED", startTime: new Date("2026-10-20T08:00:00Z"), price: 60 }),
    booking({ status: "PENDING", startTime: new Date("2026-10-21T08:00:00Z"), price: 999 }),
    // Next month: not this month's forecast.
    booking({ status: "CONFIRMED", startTime: new Date("2026-11-02T08:00:00Z"), price: 999 }),
  ];

  it("adds realized, confirmed-to-come and the average pickup of previous months", () => {
    const result = computeMonthForecast([...history, ...thisMonth], MADRID_WEEKDAYS, NOW, 400);
    assert.equal(result.month, "2026-10");
    assert.equal(result.dayOfMonth, 15);
    assert.equal(result.daysInMonth, 31);
    assert.deepEqual(result.realized, { amount: 100, bookingCount: 1 });
    assert.deepEqual(result.onBooks, { amount: 60, bookingCount: 1 });
    assert.deepEqual(result.pickup, { status: "ok", monthsUsed: 2, amount: 60 });
    assert.equal(result.forecast, 220);
    assert.equal(result.elapsedFraction, 0.4677);
    assert.deepEqual(result.goal, { monthlyRevenueGoal: 400, progressRate: 0.25, forecastRate: 0.55, pace: "behind" });
  });

  it("does not guess a pickup with fewer than 2 months of history", () => {
    const result = computeMonthForecast([history[0]!, ...thisMonth], MADRID_WEEKDAYS, NOW, null);
    assert.deepEqual(result.pickup, { status: "insufficient_data", monthsUsed: 1, amount: null });
    assert.equal(result.forecast, 160);
    assert.deepEqual(result.goal, { monthlyRevenueGoal: null, progressRate: null, forecastRate: null, pace: null });
  });

  it("reads ahead / on track against the elapsed share of the month", () => {
    const ahead = computeMonthForecast(thisMonth, MADRID_WEEKDAYS, NOW, 150);
    assert.equal(ahead.goal.pace, "ahead");
    const onTrack = computeMonthForecast(thisMonth, MADRID_WEEKDAYS, NOW, 214);
    assert.equal(onTrack.goal.pace, "on_track");
  });
});

describe("readMonthlyRevenueGoal (F7)", () => {
  it("only accepts a positive finite number", () => {
    assert.equal(readMonthlyRevenueGoal({ monthlyRevenueGoal: 3000, mood: "editorial" }), 3000);
    assert.equal(readMonthlyRevenueGoal({ monthlyRevenueGoal: "3000" }), null);
    assert.equal(readMonthlyRevenueGoal({ monthlyRevenueGoal: -5 }), null);
    assert.equal(readMonthlyRevenueGoal({ monthlyRevenueGoal: 0 }), null);
    assert.equal(readMonthlyRevenueGoal(null), null);
    assert.equal(readMonthlyRevenueGoal([]), null);
  });
});

describe("buildBookingsCsv (F10)", () => {
  const range = { fromKey: 20261001, toKey: 20261031 };

  it("writes local dates, decimal comma, BOM, and no customer column", () => {
    const csv = buildBookingsCsv(
      [
        {
          startTime: new Date("2026-09-30T22:30:00Z"),
          serviceName: "Sesión",
          resourceName: "Sala 1",
          status: "COMPLETED",
          price: 12.5,
        },
        // Outside the range in local time (30 Sep 21:00 Madrid).
        { startTime: new Date("2026-09-30T19:00:00Z"), serviceName: "X", resourceName: "Y", status: "COMPLETED", price: 1 },
      ],
      range,
      "Europe/Madrid",
      "EUR",
    );
    assert.ok(csv.startsWith("﻿"));
    const lines = csv.slice(1).trimEnd().split("\r\n");
    assert.equal(lines[0], "Fecha;Hora;Tipo;Concepto;Recurso;Estado;Cantidad;Importe;Moneda");
    assert.equal(lines[1], "2026-10-01;00:30;Reserva;Sesión;Sala 1;Completada;1;12,50;EUR");
    assert.equal(lines.length, 2);
  });

  it("neutralises formula cells and quotes separators", () => {
    const csv = buildBookingsCsv(
      [
        {
          startTime: new Date("2026-10-05T08:00:00Z"),
          serviceName: "=HYPERLINK(\"x\")",
          resourceName: "Sala; norte",
          status: "PENDING",
          price: 10,
        },
      ],
      range,
      "Europe/Madrid",
      "EUR",
    );
    const row = csv.slice(1).split("\r\n")[1];
    assert.equal(row, "2026-10-05;10:00;Reserva;\"'=HYPERLINK(\"\"x\"\")\";\"Sala; norte\";Pendiente;1;10,00;EUR");
  });

  it("adds product sales (Hito 23a) in time order, voided ones marked", () => {
    const csv = buildBookingsCsv(
      [{ startTime: new Date("2026-10-05T08:00:00Z"), serviceName: "Sesión", resourceName: "Sala 1", status: "COMPLETED", price: 40 }],
      range,
      "Europe/Madrid",
      "EUR",
      [
        { soldAt: new Date("2026-10-05T09:15:00Z"), productName: "Crema", quantity: 2, amount: 31, voided: false },
        { soldAt: new Date("2026-10-04T09:00:00Z"), productName: "-Champú", quantity: 1, amount: 9.9, voided: true },
        { soldAt: new Date("2026-11-04T09:00:00Z"), productName: "Fuera", quantity: 1, amount: 1, voided: false },
      ],
    );
    const lines = csv.slice(1).trimEnd().split("\r\n");
    assert.deepEqual(lines.slice(1), [
      "2026-10-04;11:00;Producto;'-Champú;;Anulada;1;9,90;EUR",
      "2026-10-05;10:00;Reserva;Sesión;Sala 1;Completada;1;40,00;EUR",
      "2026-10-05;11:15;Producto;Crema;;Vendido;2;31,00;EUR",
    ]);
  });
});

describe("date helpers", () => {
  it("parseIsoDateKey rejects impossible dates and bad formats", () => {
    assert.equal(parseIsoDateKey("2026-02-28"), 20260228);
    assert.equal(parseIsoDateKey("2026-02-30"), null);
    assert.equal(parseIsoDateKey("2026-2-1"), null);
    assert.equal(parseIsoDateKey("not-a-date"), null);
  });

  it("rangeLengthDays is inclusive", () => {
    assert.equal(rangeLengthDays({ fromKey: 20260101, toKey: 20261231 }), 365);
    assert.equal(rangeLengthDays({ fromKey: 20261005, toKey: 20261005 }), 1);
  });

  it("resolveTimeZone falls back to UTC for an unknown zone", () => {
    assert.equal(resolveTimeZone("Europe/Madrid"), "Europe/Madrid");
    assert.equal(resolveTimeZone("Mars/Olympus"), "UTC");
  });
});
