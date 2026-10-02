import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CHURN_RED_WINDOW_MULTIPLIER,
  CHURN_YELLOW_WINDOW_MULTIPLIER,
  DEFAULT_RECURRENCE_WINDOW_DAYS,
  REALIZED_REVENUE_TRAILING_DAYS,
  REVENUE_PROJECTION_MID_DAYS,
  REVENUE_PROJECTION_NEAR_DAYS,
  TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED,
  TENANT_ACTIVITY_MONTH_ALERT_PCT,
  TENANT_ACTIVITY_MONTH_PERIOD_DAYS,
  TENANT_ACTIVITY_WEEK_ALERT_PCT,
  computeCustomerChurnAlerts,
  computeRecurrence,
  computeRevenueProjection,
  computeServiceMatrix,
  computeTenantActivityChurn,
  resolveBookingPrice,
  type FinanceActiveService,
  type FinanceBookingRecord,
  type FinanceCustomerRecord,
} from "./finance-analytics.rules";

const NOW = new Date("2026-09-28T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

function daysFromNow(days: number): Date {
  return new Date(NOW.getTime() + days * DAY);
}

function booking(overrides: Partial<FinanceBookingRecord> & Pick<FinanceBookingRecord, "status" | "startTime">): FinanceBookingRecord {
  return {
    id: `b-${Math.random()}`,
    serviceId: "svc-1",
    userId: "user-1",
    resourceId: "res-1",
    endTime: new Date(overrides.startTime.getTime() + 60 * 60 * 1000),
    createdAt: new Date(overrides.startTime.getTime() - DAY),
    price: 50,
    ...overrides,
  };
}

describe("computeRevenueProjection (metric 1)", () => {
  it("a brand-new tenant with zero bookings gets zeroed periods, not an error", () => {
    const result = computeRevenueProjection([], NOW);
    assert.deepEqual(result.confirmedNext7Days, { amount: 0, bookingCount: 0 });
    assert.deepEqual(result.confirmedNext30Days, { amount: 0, bookingCount: 0 });
    assert.deepEqual(result.completedLast30Days, { amount: 0, bookingCount: 0 });
  });

  it("sums CONFIRMED bookings inside [now, now+7d) into the near horizon", () => {
    const bookings = [
      booking({ status: "CONFIRMED", startTime: daysFromNow(1), price: 40 }),
      booking({ status: "CONFIRMED", startTime: daysFromNow(6.9), price: 10 }),
      // Outside the 7-day window (but inside 30d) — must NOT count here.
      booking({ status: "CONFIRMED", startTime: daysFromNow(10), price: 999 }),
      // Wrong status — must never count toward the projection.
      booking({ status: "PENDING", startTime: daysFromNow(2), price: 999 }),
    ];
    const result = computeRevenueProjection(bookings, NOW);
    assert.deepEqual(result.confirmedNext7Days, { amount: 50, bookingCount: 2 });
  });

  it("REVENUE_PROJECTION_NEAR_DAYS/MID_DAYS/REALIZED_REVENUE_TRAILING_DAYS match the spec's defaults (7/30/30)", () => {
    assert.equal(REVENUE_PROJECTION_NEAR_DAYS, 7);
    assert.equal(REVENUE_PROJECTION_MID_DAYS, 30);
    assert.equal(REALIZED_REVENUE_TRAILING_DAYS, 30);
  });

  it("realized revenue only counts COMPLETED bookings in the trailing 30 days, never CONFIRMED", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: daysFromNow(-5), price: 30 }),
      booking({ status: "CONFIRMED", startTime: daysFromNow(-5), price: 999 }),
      // Outside the trailing 30d window.
      booking({ status: "COMPLETED", startTime: daysFromNow(-31), price: 999 }),
    ];
    const result = computeRevenueProjection(bookings, NOW);
    assert.deepEqual(result.completedLast30Days, { amount: 30, bookingCount: 1 });
  });

  it("no-show revenue counts NO_SHOW bookings in the trailing 30 days, never as realized (Hito 20f)", () => {
    const bookings = [
      booking({ status: "NO_SHOW", startTime: daysFromNow(-3), price: 25 }),
      booking({ status: "NO_SHOW", startTime: daysFromNow(-31), price: 999 }),
      booking({ status: "COMPLETED", startTime: daysFromNow(-3), price: 10 }),
    ];
    const result = computeRevenueProjection(bookings, NOW);
    assert.deepEqual(result.noShowLast30Days, { amount: 25, bookingCount: 1 });
    assert.deepEqual(result.completedLast30Days, { amount: 10, bookingCount: 1 });
  });
});

describe("computeServiceMatrix (metric 2)", () => {
  const services: FinanceActiveService[] = [
    { id: "svc-a", name: "Servicio A" },
    { id: "svc-b", name: "Servicio B" },
  ];

  it("a Service with zero COMPLETED bookings gets a zeroed entry, never omitted", () => {
    const bookings = [booking({ status: "COMPLETED", serviceId: "svc-a", startTime: daysFromNow(-1), price: 20 })];
    const matrix = computeServiceMatrix(bookings, services, NOW);
    const svcB = matrix.services.find((s) => s.serviceId === "svc-b");
    assert.ok(svcB);
    assert.equal(svcB.completedCount, 0);
    assert.equal(svcB.incomeGenerated, 0);
  });

  it("names the income column 'incomeGenerated', never invents a cost/profit field", () => {
    const matrix = computeServiceMatrix([], services, NOW);
    for (const entry of matrix.services) {
      assert.ok(Object.hasOwn(entry, "incomeGenerated"));
      assert.ok(!Object.hasOwn(entry, "profit"));
      assert.ok(!Object.hasOwn(entry, "margin"));
      assert.ok(!Object.hasOwn(entry, "rentabilidad"));
    }
  });

  it("classifies above/below the tenant's OWN median, not a fixed absolute number", () => {
    const bookings = [
      booking({ status: "COMPLETED", serviceId: "svc-a", startTime: daysFromNow(-1), price: 100 }),
      booking({ status: "COMPLETED", serviceId: "svc-a", startTime: daysFromNow(-2), price: 100 }),
      booking({ status: "COMPLETED", serviceId: "svc-b", startTime: daysFromNow(-1), price: 10 }),
    ];
    const matrix = computeServiceMatrix(bookings, services, NOW);
    const svcA = matrix.services.find((s) => s.serviceId === "svc-a")!;
    const svcB = matrix.services.find((s) => s.serviceId === "svc-b")!;
    assert.equal(svcA.volumeTier, "alto");
    assert.equal(svcA.incomeTier, "alto");
    assert.equal(svcB.volumeTier, "bajo");
    assert.equal(svcB.incomeTier, "bajo");
  });

  it("with fewer than 2 active services, every tier is 'sin_datos' (nothing to compare against)", () => {
    const oneService: FinanceActiveService[] = [{ id: "svc-a", name: "Servicio A" }];
    const bookings = [booking({ status: "COMPLETED", serviceId: "svc-a", startTime: daysFromNow(-1), price: 100 })];
    const matrix = computeServiceMatrix(bookings, oneService, NOW);
    assert.equal(matrix.services[0]!.volumeTier, "sin_datos");
    assert.equal(matrix.services[0]!.incomeTier, "sin_datos");
  });

  it("excludes COMPLETED bookings outside the trailing window", () => {
    const bookings = [
      booking({ status: "COMPLETED", serviceId: "svc-a", startTime: daysFromNow(-91), price: 1000 }),
    ];
    const matrix = computeServiceMatrix(bookings, services, NOW, 90);
    assert.equal(matrix.services.find((s) => s.serviceId === "svc-a")!.completedCount, 0);
  });
});

describe("computeRecurrence (metric 3)", () => {
  it("a brand-new tenant (zero COMPLETED bookings) is 'insufficient_data', never a 0% rate", () => {
    const result = computeRecurrence([], NOW);
    assert.equal(result.status, "insufficient_data");
    assert.equal(result.recurrenceRate, null);
    assert.equal(result.customersWithActivity, 0);
  });

  it("bookings that exist but fall entirely OUTSIDE the recurrence window also read 'insufficient_data'", () => {
    const bookings = [
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-200) }),
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-190) }),
    ];
    const result = computeRecurrence(bookings, NOW, DEFAULT_RECURRENCE_WINDOW_DAYS);
    assert.equal(result.status, "insufficient_data");
    assert.equal(result.customersWithActivity, 0);
    assert.equal(result.recurringCustomers, 0);
  });

  it("a customer with 2 COMPLETED bookings on 2 distinct calendar dates inside the window is recurring", () => {
    const bookings = [
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-10) }),
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-5) }),
      booking({ status: "COMPLETED", userId: "user-2", startTime: daysFromNow(-3) }),
    ];
    const result = computeRecurrence(bookings, NOW);
    assert.equal(result.status, "ok");
    assert.equal(result.customersWithActivity, 2);
    assert.equal(result.recurringCustomers, 1);
    assert.equal(result.recurrenceRate, 0.5);
  });

  it("two bookings the SAME calendar date do not count as recurrence (same-visit guard)", () => {
    const sameDay = daysFromNow(-1);
    const sameDayLaterHour = new Date(sameDay.getTime() + 2 * 60 * 60 * 1000);
    const bookings = [
      booking({ status: "COMPLETED", userId: "user-1", startTime: sameDay }),
      booking({ status: "COMPLETED", userId: "user-1", startTime: sameDayLaterHour }),
    ];
    const result = computeRecurrence(bookings, NOW);
    assert.equal(result.recurringCustomers, 0);
  });

  it("counts a customer as 'new' only when their FIRST-EVER COMPLETED booking (all-time) falls inside the window", () => {
    const bookings = [
      // user-1's true first COMPLETED booking is OUTSIDE the window — not new,
      // even though they also have a COMPLETED booking inside it.
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-500) }),
      booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-5) }),
      // user-2's only-ever booking is inside the window — genuinely new.
      booking({ status: "COMPLETED", userId: "user-2", startTime: daysFromNow(-2) }),
    ];
    const result = computeRecurrence(bookings, NOW);
    assert.equal(result.newCustomers, 1);
  });

  it("PENDING/CANCELLED bookings never count toward recurrence", () => {
    const bookings = [
      booking({ status: "PENDING", userId: "user-1", startTime: daysFromNow(-1) }),
      booking({ status: "CANCELLED", userId: "user-1", startTime: daysFromNow(-2) }),
    ];
    const result = computeRecurrence(bookings, NOW);
    assert.equal(result.status, "insufficient_data");
  });
});

describe("computeCustomerChurnAlerts (metric 4a)", () => {
  const customers: FinanceCustomerRecord[] = [
    { id: "user-1", name: "Cliente Fiel", createdAt: daysFromNow(-1000) },
    { id: "user-2", name: "Cliente Nuevo Sin Reservas", createdAt: daysFromNow(-5) },
  ];

  it("thresholds are exactly 2x/3x the recurrence window, never an independent magic number", () => {
    const result = computeCustomerChurnAlerts([], customers, NOW, DEFAULT_RECURRENCE_WINDOW_DAYS);
    assert.equal(result.yellowThresholdDays, DEFAULT_RECURRENCE_WINDOW_DAYS * CHURN_YELLOW_WINDOW_MULTIPLIER);
    assert.equal(result.redThresholdDays, DEFAULT_RECURRENCE_WINDOW_DAYS * CHURN_RED_WINDOW_MULTIPLIER);
  });

  it("a brand-new customer with no COMPLETED bookings, anchored on a recent createdAt, gets no alert", () => {
    const result = computeCustomerChurnAlerts([], customers, NOW, 90);
    assert.equal(result.alerts.find((a) => a.userId === "user-2"), undefined);
  });

  it("a customer inactive since their last COMPLETED booking past the red threshold gets a red alert", () => {
    const bookings = [booking({ status: "COMPLETED", userId: "user-1", startTime: daysFromNow(-300) })];
    const result = computeCustomerChurnAlerts(bookings, customers, NOW, 90); // red threshold = 270 days
    const alert = result.alerts.find((a) => a.userId === "user-1");
    assert.ok(alert);
    assert.equal(alert.level, "red");
    assert.equal(result.redCount, 1);
  });

  it("a customer with no COMPLETED booking ever, whose createdAt is old enough, still gets an alert (anchored on createdAt)", () => {
    const oldCustomers: FinanceCustomerRecord[] = [{ id: "user-3", name: "Cliente Muy Antiguo", createdAt: daysFromNow(-1000) }];
    const result = computeCustomerChurnAlerts([], oldCustomers, NOW, 90);
    assert.equal(result.alerts[0]!.level, "red");
  });
});

describe("computeTenantActivityChurn (metric 4b)", () => {
  it("a brand-new Tenant (fewer than the minimum COMPLETED bookings in the previous period) is 'insufficient_data', never a computed %", () => {
    const result = computeTenantActivityChurn([], NOW);
    assert.equal(result.week.status, "insufficient_data");
    assert.equal(result.week.variationPct, null);
    assert.equal(result.month.status, "insufficient_data");
    assert.equal(result.month.variationPct, null);
  });

  it(`requires >= ${TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED} COMPLETED bookings in the PREVIOUS period before computing a %, closing the 0->1 "+Infinity%" trap`, () => {
    const bookings = Array.from({ length: TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED - 1 }, (_, i) =>
      booking({ status: "COMPLETED", startTime: daysFromNow(-8 - i) }),
    );
    const result = computeTenantActivityChurn(bookings, NOW);
    assert.equal(result.week.status, "insufficient_data");
  });

  it("flags a >= 25% weekly drop as an alert, using the week's own (looser) threshold", () => {
    // Previous period is [now-14d, now-7d) — spread strictly inside that
    // open interval so all 8 bookings land in the window regardless of
    // rounding at either boundary.
    const previousWeek = Array.from({ length: 8 }, (_, i) => booking({ status: "COMPLETED", startTime: daysFromNow(-7.5 - i * 0.7) }));
    const currentWeek = Array.from({ length: 5 }, (_, i) => booking({ status: "COMPLETED", startTime: daysFromNow(-1 - i) }));
    const result = computeTenantActivityChurn([...previousWeek, ...currentWeek], NOW);
    assert.equal(result.week.status, "ok");
    assert.equal(result.week.previousPeriodCompleted, 8);
    assert.equal(result.week.currentPeriodCompleted, 5);
    assert.ok(result.week.variationPct! <= TENANT_ACTIVITY_WEEK_ALERT_PCT);
    assert.equal(result.week.alertLevel, "alert");
  });

  it("a mild drop that clears the week threshold but not the (stricter) month threshold reads 'none' for the month", () => {
    // 30% drop: below the week's -25% alert bar, but above the month's -40% bar.
    const previousMonth = Array.from({ length: 10 }, (_, i) => booking({ status: "COMPLETED", startTime: daysFromNow(-31 - i) }));
    const currentMonth = Array.from({ length: 7 }, (_, i) => booking({ status: "COMPLETED", startTime: daysFromNow(-1 - i) }));
    const result = computeTenantActivityChurn([...previousMonth, ...currentMonth], NOW);
    assert.equal(result.month.status, "ok");
    assert.ok(result.month.variationPct! > TENANT_ACTIVITY_MONTH_ALERT_PCT);
    assert.equal(result.month.alertLevel, "none");
  });

  it(`TENANT_ACTIVITY_MONTH_PERIOD_DAYS is 30 and its threshold (${TENANT_ACTIVITY_MONTH_ALERT_PCT}%) is stricter than the week's (${TENANT_ACTIVITY_WEEK_ALERT_PCT}%)`, () => {
    assert.equal(TENANT_ACTIVITY_MONTH_PERIOD_DAYS, 30);
    assert.ok(TENANT_ACTIVITY_MONTH_ALERT_PCT < TENANT_ACTIVITY_WEEK_ALERT_PCT);
  });
});

describe("resolveBookingPrice (Hito 20c, F8)", () => {
  it("uses the price frozen at booking time when present, even if the service price changed", () => {
    assert.equal(resolveBookingPrice(30, 45), 30);
    assert.equal(resolveBookingPrice(0, 45), 0);
  });

  it("falls back to the current service price for bookings created before the migration", () => {
    assert.equal(resolveBookingPrice(null, 45), 45);
  });
});

describe("computeCustomerChurnAlerts: upcoming bookings (Hito 20c, aligned with CRM)", () => {
  const customers: FinanceCustomerRecord[] = [{ id: "user-1", name: "A", createdAt: daysFromNow(-1000) }];
  const lastVisit = booking({ status: "COMPLETED", startTime: daysFromNow(-400) });

  it("never alerts on a customer with a future PENDING or CONFIRMED booking", () => {
    for (const status of ["PENDING", "CONFIRMED"] as const) {
      const result = computeCustomerChurnAlerts([lastVisit, booking({ status, startTime: daysFromNow(3) })], customers, NOW);
      assert.equal(result.redCount, 0);
      assert.equal(result.alerts.length, 0);
    }
  });

  it("still alerts when the only future booking is cancelled", () => {
    const result = computeCustomerChurnAlerts(
      [lastVisit, booking({ status: "CANCELLED", startTime: daysFromNow(3) })],
      customers,
      NOW,
    );
    assert.equal(result.redCount, 1);
  });
});
