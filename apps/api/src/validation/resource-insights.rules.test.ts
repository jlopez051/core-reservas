import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TenantCalendar } from "./finance-insights.rules";
import {
  DEFAULT_RESOURCE_SCHEDULE,
  computeResourceFreeSlots,
  computeResourceHistory,
  computeResourceKpis,
  computeResourceServiceMix,
  computeResourceSummaries,
  computeResourceTopCustomers,
  computeResourceUpcoming,
  type ResourceBookingRecord,
} from "./resource-insights.rules";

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
  overrides: Partial<ResourceBookingRecord> & Pick<ResourceBookingRecord, "status" | "startTime">,
): ResourceBookingRecord {
  sequence += 1;
  return {
    id: `b-${sequence}`,
    serviceId: "svc-1",
    serviceName: "Servicio A",
    userId: "user-1",
    userName: "Cliente Uno",
    contactName: null,
    resourceId: RESOURCE.id,
    endTime: new Date(overrides.startTime.getTime() + HOUR),
    createdAt: new Date(overrides.startTime.getTime() - 3 * DAY),
    price: 50,
    ...overrides,
  };
}

describe("computeResourceKpis", () => {
  it("compares the last 28 full local days with the 28 before", () => {
    const bookings = [
      // Current window (Mon 12 Oct and Tue 13 Oct).
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), price: 40 }),
      booking({ status: "COMPLETED", startTime: new Date("2026-10-13T08:00:00Z"), price: 60, userId: "user-2" }),
      booking({ status: "NO_SHOW", startTime: new Date("2026-10-13T10:00:00Z"), userId: "user-3" }),
      booking({ status: "PENDING", startTime: new Date("2026-10-13T12:00:00Z"), userId: "user-4" }),
      // Previous window (Mon 7 Sep).
      booking({ status: "COMPLETED", startTime: new Date("2026-09-07T08:00:00Z"), price: 30 }),
      // Today: outside both windows.
      booking({ status: "COMPLETED", startTime: new Date("2026-10-15T07:00:00Z"), price: 999 }),
    ];

    const result = computeResourceKpis(bookings, RESOURCE, MADRID_WEEKDAYS, DEFAULT_RESOURCE_SCHEDULE, NOW);

    assert.equal(result.windowDays, 28);
    assert.equal(result.occupancyStatus, "ok");
    assert.equal(result.current.income, 100);
    assert.equal(result.current.completedCount, 2);
    assert.equal(result.current.averageTicket, 50);
    // 1 no-show of 3 attended-or-missed.
    assert.equal(result.current.noShowRate, 0.3333);
    // user-1, user-2, user-3 (PENDING does not count); only user-1 visited before.
    assert.equal(result.current.uniqueCustomers, 3);
    assert.equal(result.current.returningCustomerRate, 0.3333);
    // 3 booked hours over 20 weekdays × 8 h.
    assert.equal(result.current.bookedHours, 3);
    assert.equal(result.current.occupancyRate, 0.0188);

    assert.equal(result.previous.income, 30);
    assert.equal(result.previous.completedCount, 1);
    assert.equal(result.previous.noShowRate, 0);
    assert.equal(result.byWeekday.length, 7);
  });

  it("returns null rates instead of a fake 0 % when there is no data", () => {
    const result = computeResourceKpis([], RESOURCE, { timeZone: "Europe/Madrid", businessHours: {} }, DEFAULT_RESOURCE_SCHEDULE, NOW);
    assert.equal(result.occupancyStatus, "no_business_hours");
    assert.equal(result.current.occupancyRate, null);
    assert.equal(result.current.averageTicket, null);
    assert.equal(result.current.noShowRate, null);
    assert.equal(result.current.returningCustomerRate, null);
  });
});

describe("computeResourceServiceMix", () => {
  it("groups occupying bookings of the last 90 days by service", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 2 * DAY), price: 40 }),
      booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() - 3 * DAY) }),
      booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 4 * DAY), serviceId: "svc-2", serviceName: "Servicio B", price: 80 }),
      booking({ status: "CANCELLED", startTime: new Date(NOW.getTime() - 5 * DAY), serviceId: "svc-2", serviceName: "Servicio B" }),
      booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - 120 * DAY), serviceId: "svc-3", serviceName: "Antiguo" }),
    ];
    const mix = computeResourceServiceMix(bookings, NOW);
    assert.deepEqual(
      mix.entries.map((e) => [e.serviceName, e.bookingCount, e.share, e.income]),
      [
        ["Servicio A", 2, 0.6667, 40],
        ["Servicio B", 1, 0.3333, 80],
      ],
    );
  });
});

describe("computeResourceTopCustomers", () => {
  it("ranks customers by completed visits with this resource", () => {
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date("2026-09-01T08:00:00Z"), userId: "a", userName: "Ana" }),
      booking({ status: "COMPLETED", startTime: new Date("2026-09-08T08:00:00Z"), userId: "a", userName: "Ana" }),
      booking({ status: "COMPLETED", startTime: new Date("2026-09-02T08:00:00Z"), userId: "b", userName: "Bea" }),
      booking({ status: "NO_SHOW", startTime: new Date("2026-09-03T08:00:00Z"), userId: "c", userName: "Carla" }),
    ];
    const top = computeResourceTopCustomers(bookings);
    assert.deepEqual(
      top.map((c) => [c.name, c.visitCount, c.income]),
      [
        ["Ana", 2, 100],
        ["Bea", 1, 50],
      ],
    );
    assert.equal(top[0]?.lastVisitAt, "2026-09-08T08:00:00.000Z");
  });
});

describe("computeResourceUpcoming / computeResourceHistory", () => {
  it("lists pending and confirmed bookings of the next 7 days, soonest first", () => {
    const later = booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 2 * DAY) });
    const sooner = booking({ status: "PENDING", startTime: new Date(NOW.getTime() + HOUR), contactName: "Otra" });
    const bookings = [
      later,
      sooner,
      booking({ status: "CANCELLED", startTime: new Date(NOW.getTime() + 3 * HOUR) }),
      booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 9 * DAY) }),
    ];
    const upcoming = computeResourceUpcoming(bookings, NOW);
    assert.deepEqual(
      upcoming.map((e) => e.bookingId),
      [sooner.id, later.id],
    );
    assert.equal(upcoming[0]?.customerName, "Otra");
  });

  it("caps the history and says so", () => {
    const bookings = [0, 1, 2].map((i) => booking({ status: "COMPLETED", startTime: new Date(NOW.getTime() - i * DAY) }));
    const history = computeResourceHistory(bookings, 2);
    assert.equal(history.entries.length, 2);
    assert.equal(history.truncated, true);
    assert.equal(history.entries[0]?.bookingId, bookings[0]?.id);
  });
});

describe("computeResourceFreeSlots", () => {
  it("subtracts bookings and the elapsed part of today from the opening window", () => {
    const bookings = [
      // Today 13:00-14:00 Madrid.
      booking({ status: "CONFIRMED", startTime: new Date("2026-10-15T11:00:00Z") }),
      // Today 14:00-14:10, right after the previous one.
      booking({ status: "PENDING", startTime: new Date("2026-10-15T12:00:00Z"), endTime: new Date("2026-10-15T12:10:00Z") }),
      // Cancelled does not hold the slot.
      booking({ status: "CANCELLED", startTime: new Date("2026-10-15T14:00:00Z") }),
    ];
    const days = computeResourceFreeSlots(bookings, MADRID_WEEKDAYS, DEFAULT_RESOURCE_SCHEDULE, NOW, 3);

    assert.deepEqual(
      days.map((d) => [d.date, d.isOpen]),
      [
        ["2026-10-15", true],
        ["2026-10-16", true],
        ["2026-10-17", false],
      ],
    );
    const today = days[0];
    assert.ok(today);
    // From 12:00 (now) to 17:00, minus 13:00-14:10.
    assert.deepEqual(today.slots, [
      { startTime: "2026-10-15T10:00:00.000Z", endTime: "2026-10-15T11:00:00.000Z" },
      { startTime: "2026-10-15T12:10:00.000Z", endTime: "2026-10-15T15:00:00.000Z" },
    ]);
    assert.equal(today.openMinutes, 300);
    assert.equal(today.freeMinutes, 230);
    assert.equal(days[1]?.freeMinutes, 480);
  });

  it("starts today's free time on a whole 5 minutes, without seconds", () => {
    const now = new Date("2026-10-15T10:42:43.571Z");
    const [today] = computeResourceFreeSlots([], MADRID_WEEKDAYS, DEFAULT_RESOURCE_SCHEDULE, now, 1);
    assert.deepEqual(today?.slots, [{ startTime: "2026-10-15T10:45:00.000Z", endTime: "2026-10-15T15:00:00.000Z" }]);
  });

  it("drops gaps shorter than the minimum", () => {
    const bookings = [
      booking({ status: "CONFIRMED", startTime: new Date("2026-10-16T07:00:00Z"), endTime: new Date("2026-10-16T10:50:00Z") }),
      booking({ status: "CONFIRMED", startTime: new Date("2026-10-16T11:00:00Z"), endTime: new Date("2026-10-16T15:00:00Z") }),
    ];
    const [, friday] = computeResourceFreeSlots(bookings, MADRID_WEEKDAYS, DEFAULT_RESOURCE_SCHEDULE, NOW, 2);
    assert.equal(friday?.freeMinutes, 0);
    assert.deepEqual(friday?.slots, []);
  });

  it("handles the DST change in Madrid (25 Oct 2026)", () => {
    const sunday = { timeZone: "Europe/Madrid", businessHours: { mon: WEEKDAY_HOURS } };
    // Saturday 24 Oct 12:00 CEST; Monday 26 Oct is already CET (UTC+1).
    const days = computeResourceFreeSlots([], sunday, DEFAULT_RESOURCE_SCHEDULE, new Date("2026-10-24T10:00:00Z"), 3);
    assert.deepEqual(days[2]?.slots, [{ startTime: "2026-10-26T08:00:00.000Z", endTime: "2026-10-26T16:00:00.000Z" }]);
  });
});

describe("computeResourceSummaries", () => {
  it("returns occupancy, income and the next booking per active resource", () => {
    const other = { id: "res-2", name: "Sala 2" };
    const bookings = [
      booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z"), price: 40 }),
      booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 3 * DAY) }),
      booking({ status: "PENDING", startTime: new Date(NOW.getTime() + DAY) }),
      booking({ status: "CONFIRMED", startTime: new Date(NOW.getTime() + 10 * DAY), resourceId: other.id }),
    ];
    const summary = computeResourceSummaries(bookings, [RESOURCE, other], MADRID_WEEKDAYS, new Map(), NOW);
    const [first, second] = summary.resources;
    assert.equal(first?.income, 40);
    assert.equal(first?.upcomingCount, 2);
    assert.equal(first?.nextBookingAt, new Date(NOW.getTime() + DAY).toISOString());
    assert.equal(second?.upcomingCount, 0);
    assert.equal(second?.nextBookingAt, new Date(NOW.getTime() + 10 * DAY).toISOString());
  });
});

describe("resource schedule (Hito 21c)", () => {
  const bookings = [
    booking({ status: "COMPLETED", startTime: new Date("2026-10-12T08:00:00Z") }),
    booking({ status: "COMPLETED", startTime: new Date("2026-10-13T08:00:00Z"), userId: "user-2" }),
    booking({ status: "CONFIRMED", startTime: new Date("2026-10-13T09:00:00Z"), userId: "user-3" }),
  ];
  const MORNINGS = { open: "09:00", close: "13:00" };
  const mornings = { mon: MORNINGS, tue: MORNINGS, wed: MORNINGS, thu: MORNINGS, fri: MORNINGS };

  it("measures occupancy on the resource's own hours", () => {
    const result = computeResourceKpis(bookings, RESOURCE, MADRID_WEEKDAYS, { workingHours: mornings, timeOffs: [] }, NOW);
    // 3 booked hours over 20 weekdays × 4 h.
    assert.equal(result.current.occupancyRate, 0.0375);
  });

  it("takes time off out of the available time", () => {
    // Monday 5 to Friday 9 October, whole days in Madrid: 5 × 8 h off.
    const timeOffs = [{ startTime: new Date("2026-10-04T22:00:00Z"), endTime: new Date("2026-10-09T22:00:00Z") }];
    const result = computeResourceKpis(bookings, RESOURCE, MADRID_WEEKDAYS, { workingHours: null, timeOffs }, NOW);
    // 3 booked hours over (160 - 40) h.
    assert.equal(result.current.occupancyRate, 0.025);
    const monday = result.byWeekday.find((entry) => entry.weekday === "mon");
    assert.equal(monday?.availableHours, 24);
  });

  it("shows free time only inside its hours and outside its time off", () => {
    // Friday 16 October 10:00-11:00 Madrid.
    const timeOffs = [{ startTime: new Date("2026-10-16T08:00:00Z"), endTime: new Date("2026-10-16T09:00:00Z") }];
    const [, friday] = computeResourceFreeSlots([], MADRID_WEEKDAYS, { workingHours: mornings, timeOffs }, NOW, 2);
    assert.deepEqual(friday?.slots, [
      { startTime: "2026-10-16T07:00:00.000Z", endTime: "2026-10-16T08:00:00.000Z" },
      { startTime: "2026-10-16T09:00:00.000Z", endTime: "2026-10-16T11:00:00.000Z" },
    ]);
  });

  it("uses each resource's schedule in the list summary", () => {
    const schedules = new Map([[RESOURCE.id, { workingHours: mornings, timeOffs: [] }]]);
    const summary = computeResourceSummaries(bookings, [RESOURCE], MADRID_WEEKDAYS, schedules, NOW);
    assert.equal(summary.resources[0]?.occupancyRate, 0.0375);
  });
});
