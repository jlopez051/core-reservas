import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BookingStatus } from "@prisma/client";
import {
  buildCrmRows,
  classifyCustomer,
  computeCustomerStats,
  computeVipUserIds,
  groupBookingsByUser,
  matchesSearch,
  queryCrmRows,
  VIP_MIN_POOL,
  type CrmBookingRecord,
  type CrmCustomerRecord,
  type CrmListQuery,
} from "./crm.rules";

/**
 * Tests for the pure CRM rules (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md`).
 * Fixtures only, no Postgres. Fixed `now` so every window is deterministic.
 */

const NOW = new Date("2026-10-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function daysAgo(n: number): Date {
  return new Date(NOW.getTime() - n * DAY);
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
    createdAt: new Date(startTime.getTime() - 3 * DAY),
    updatedAt: new Date(startTime.getTime() - 3 * DAY),
    ...overrides,
  };
}

function customer(id: string, createdDaysAgo = 400, name = `Cliente ${id}`): CrmCustomerRecord {
  return {
    id,
    name,
    phoneNumber: "+34600111222",
    email: null,
    createdAt: daysAgo(createdDaysAgo),
    marketingConsent: false,
    marketingConsentAt: null,
    whatsappOptInAt: null,
    whatsappOptOutAt: null,
    anonymizedAt: null,
  };
}

function segmentOf(c: CrmCustomerRecord, bookings: CrmBookingRecord[], vip = new Set<string>()) {
  const stats = computeCustomerStats(c, bookings, NOW);
  return classifyCustomer(c.id, stats, bookings, vip, NOW);
}

describe("computeCustomerStats", () => {
  it("returns empty-safe values for a customer with no bookings", () => {
    const stats = computeCustomerStats(customer("u1", 10), [], NOW);
    assert.equal(stats.visitCount, 0);
    assert.equal(stats.firstVisitAt, null);
    assert.equal(stats.lastVisitAt, null);
    assert.equal(stats.nextBookingAt, null);
    assert.equal(stats.totalSpent, 0);
    assert.equal(stats.averageTicket, null);
    assert.equal(stats.averageDaysBetweenVisits, null);
    assert.equal(stats.cancellationRate, null);
    assert.equal(stats.topService, null);
    assert.equal(stats.daysInactive, 10);
  });

  it("only counts COMPLETED bookings as visits and spend", () => {
    const list = [
      booking("u1", "COMPLETED", daysAgo(30), { price: 30 }),
      booking("u1", "COMPLETED", daysAgo(10), { price: 10 }),
      booking("u1", "CANCELLED", daysAgo(5), { price: 99 }),
      booking("u1", "PENDING", new Date(NOW.getTime() + 2 * DAY), { price: 99 }),
    ];
    const stats = computeCustomerStats(customer("u1"), list, NOW);
    assert.equal(stats.visitCount, 2);
    assert.equal(stats.totalSpent, 40);
    assert.equal(stats.averageTicket, 20);
    assert.deepEqual(stats.firstVisitAt, daysAgo(30));
    assert.deepEqual(stats.lastVisitAt, daysAgo(10));
    assert.equal(stats.daysInactive, 10);
    assert.equal(stats.averageDaysBetweenVisits, 20);
    assert.equal(stats.cancellationRate, 0.25);
    assert.equal(stats.bookingCounts.total, 4);
    assert.equal(stats.bookingCounts.CANCELLED, 1);
  });

  it("picks the earliest future PENDING/CONFIRMED as next booking, ignoring past and cancelled", () => {
    const soon = new Date(NOW.getTime() + 1 * DAY);
    const later = new Date(NOW.getTime() + 5 * DAY);
    const list = [
      booking("u1", "CONFIRMED", later),
      booking("u1", "PENDING", soon),
      booking("u1", "CANCELLED", new Date(NOW.getTime() + 1000)),
      booking("u1", "PENDING", daysAgo(1)),
    ];
    assert.deepEqual(computeCustomerStats(customer("u1"), list, NOW).nextBookingAt, soon);
  });

  it("finds the most booked service and resource, excluding cancelled bookings", () => {
    const list = [
      booking("u1", "COMPLETED", daysAgo(3), { serviceId: "s2", serviceName: "B", resourceId: "r2", resourceName: "R2" }),
      booking("u1", "COMPLETED", daysAgo(2), { serviceId: "s2", serviceName: "B", resourceId: "r2", resourceName: "R2" }),
      booking("u1", "CANCELLED", daysAgo(1)),
      booking("u1", "CANCELLED", daysAgo(1)),
      booking("u1", "CANCELLED", daysAgo(1)),
    ];
    const stats = computeCustomerStats(customer("u1"), list, NOW);
    assert.deepEqual(stats.topService, { id: "s2", name: "B", count: 2 });
    assert.deepEqual(stats.topResource, { id: "r2", name: "R2", count: 2 });
  });

  it("counts two visits on the same day as one date for the average gap", () => {
    const list = [
      booking("u1", "COMPLETED", new Date("2026-09-01T09:00:00Z")),
      booking("u1", "COMPLETED", new Date("2026-09-01T11:00:00Z")),
    ];
    assert.equal(computeCustomerStats(customer("u1"), list, NOW).averageDaysBetweenVisits, null);
  });
});

describe("no-shows (Hito 20f, A1)", () => {
  it("counts NO_SHOW in the last 12 months and flags 2+ as unreliable", () => {
    const one = [booking("u1", "NO_SHOW", daysAgo(10)), booking("u1", "COMPLETED", daysAgo(20))];
    const s1 = computeCustomerStats(customer("u1"), one, NOW);
    assert.equal(s1.noShowCountLast12Months, 1);
    assert.equal(s1.unreliable, false);
    assert.equal(s1.noShowRate, 0.5);
    assert.equal(s1.bookingCounts.NO_SHOW, 1);

    const two = [...one, booking("u1", "NO_SHOW", daysAgo(300))];
    assert.equal(computeCustomerStats(customer("u1"), two, NOW).unreliable, true);
  });

  it("ignores no-shows older than 12 months for the flag, but not for the rate", () => {
    const list = [booking("u1", "NO_SHOW", daysAgo(400)), booking("u1", "NO_SHOW", daysAgo(10))];
    const stats = computeCustomerStats(customer("u1"), list, NOW);
    assert.equal(stats.noShowCountLast12Months, 1);
    assert.equal(stats.unreliable, false);
    assert.equal(stats.noShowRate, 1);
  });

  it("a no-show is not a visit", () => {
    const stats = computeCustomerStats(customer("u1", 5), [booking("u1", "NO_SHOW", daysAgo(2))], NOW);
    assert.equal(stats.visitCount, 0);
    assert.equal(stats.totalSpent, 0);
    assert.equal(stats.lastVisitAt, null);
  });

  it("noShowRate is null without completed or no-show bookings", () => {
    assert.equal(computeCustomerStats(customer("u1"), [booking("u1", "CANCELLED", daysAgo(2))], NOW).noShowRate, null);
  });
});

describe("classifyCustomer", () => {
  it("never-visited, recently created customer is no_visits", () => {
    assert.equal(segmentOf(customer("u1", 5), [booking("u1", "CANCELLED", daysAgo(2))]), "no_visits");
  });

  it("first-ever visit inside the 90-day window is new", () => {
    assert.equal(segmentOf(customer("u1"), [booking("u1", "COMPLETED", daysAgo(20))]), "new");
  });

  it("visits on 2 distinct dates inside the window is recurring", () => {
    const list = [booking("u1", "COMPLETED", daysAgo(20)), booking("u1", "COMPLETED", daysAgo(50))];
    assert.equal(segmentOf(customer("u1"), list), "recurring");
  });

  it("one old visit, not yet at risk, is occasional", () => {
    assert.equal(segmentOf(customer("u1"), [booking("u1", "COMPLETED", daysAgo(120))]), "occasional");
  });

  it("uses the Finanzas thresholds: >= 180 days at_risk, >= 270 days lost", () => {
    assert.equal(segmentOf(customer("u1"), [booking("u1", "COMPLETED", daysAgo(179))]), "occasional");
    assert.equal(segmentOf(customer("u1"), [booking("u1", "COMPLETED", daysAgo(180))]), "at_risk");
    assert.equal(segmentOf(customer("u1"), [booking("u1", "COMPLETED", daysAgo(270))]), "lost");
  });

  it("an upcoming booking suppresses at_risk/lost", () => {
    const list = [
      booking("u1", "COMPLETED", daysAgo(300)),
      booking("u1", "CONFIRMED", new Date(NOW.getTime() + DAY)),
    ];
    assert.equal(segmentOf(customer("u1"), list), "occasional");
  });

  it("VIP wins over recurring but not over lost", () => {
    const recent = [booking("u1", "COMPLETED", daysAgo(20)), booking("u1", "COMPLETED", daysAgo(50))];
    assert.equal(segmentOf(customer("u1"), recent, new Set(["u1"])), "vip");
    assert.equal(segmentOf(customer("u2"), [booking("u2", "COMPLETED", daysAgo(300))], new Set(["u2"])), "lost");
  });
});

describe("computeVipUserIds", () => {
  function poolOf(n: number): CrmBookingRecord[] {
    const out: CrmBookingRecord[] = [];
    for (let i = 0; i < n; i += 1) {
      out.push(booking(`u${i}`, "COMPLETED", daysAgo(10), { price: 10 + i }));
      out.push(booking(`u${i}`, "COMPLETED", daysAgo(40), { price: 10 + i }));
    }
    return out;
  }

  it("is empty below the minimum eligible pool", () => {
    assert.equal(computeVipUserIds(groupBookingsByUser(poolOf(VIP_MIN_POOL - 1)), NOW).size, 0);
  });

  it("takes the top 10% (rounded up) by spend", () => {
    const vip = computeVipUserIds(groupBookingsByUser(poolOf(11)), NOW);
    assert.deepEqual([...vip].sort(), ["u10", "u9"]);
  });

  it("ignores customers with a single visit in the last 12 months", () => {
    const list = [...poolOf(10), booking("whale", "COMPLETED", daysAgo(5), { price: 10_000 })];
    assert.equal(computeVipUserIds(groupBookingsByUser(list), NOW).has("whale"), false);
  });
});

describe("matchesSearch", () => {
  const row = { name: "José Pérez", phoneNumber: "+34600123456", email: "Jose@Example.com" };
  it("matches name ignoring case and accents", () => {
    assert.equal(matchesSearch(row, "jose"), true);
    assert.equal(matchesSearch(row, "PEREZ"), true);
  });
  it("matches phone by digits only", () => {
    assert.equal(matchesSearch(row, "600 123"), true);
    assert.equal(matchesSearch(row, "999"), false);
  });
  it("matches email", () => {
    assert.equal(matchesSearch(row, "example.com"), true);
  });
  it("does not match unrelated text", () => {
    assert.equal(matchesSearch(row, "maria"), false);
  });
});

describe("buildCrmRows + queryCrmRows", () => {
  const customers = [customer("a", 400, "Ana"), customer("b", 400, "Bea"), customer("c", 5, "Carla")];
  const bookings = [
    booking("a", "COMPLETED", daysAgo(10), { price: 50 }),
    booking("a", "COMPLETED", daysAgo(40), { price: 50 }),
    booking("b", "COMPLETED", daysAgo(200), { price: 10 }),
  ];
  const rows = buildCrmRows(customers, bookings, NOW);
  const base: CrmListQuery = { sort: "name", order: "asc", page: 1, pageSize: 25 };

  it("builds one row per customer with stats and segment", () => {
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId.a!.segment, "recurring");
    assert.equal(byId.a!.totalSpent, 100);
    assert.equal(byId.b!.segment, "at_risk");
    assert.equal(byId.c!.segment, "no_visits");
  });

  it("counts segments over the whole base, regardless of filters", () => {
    const page = queryCrmRows(rows, { ...base, segment: "recurring" });
    assert.equal(page.total, 1);
    assert.equal(page.segmentCounts.recurring, 1);
    assert.equal(page.segmentCounts.at_risk, 1);
    assert.equal(page.segmentCounts.no_visits, 1);
  });

  it("sorts by total spent descending", () => {
    const page = queryCrmRows(rows, { ...base, sort: "totalSpent", order: "desc" });
    assert.deepEqual(page.items.map((r) => r.id), ["a", "b", "c"]);
  });

  it("paginates and returns an empty page past the end", () => {
    const p1 = queryCrmRows(rows, { ...base, pageSize: 2 });
    assert.deepEqual(p1.items.map((r) => r.id), ["a", "b"]);
    assert.equal(p1.total, 3);
    const p3 = queryCrmRows(rows, { ...base, pageSize: 2, page: 3 });
    assert.equal(p3.items.length, 0);
    assert.equal(p3.total, 3);
  });

  it("filters by tag", () => {
    const tagged = buildCrmRows(customers, bookings, NOW, new Map([["b", ["t1"]]]));
    assert.deepEqual(queryCrmRows(tagged, { ...base, tagId: "t1" }).items.map((r) => r.id), ["b"]);
    assert.equal(queryCrmRows(tagged, { ...base, tagId: "t1" }).segmentCounts.recurring, 1);
  });

  it("hides the placeholder phone of an erased customer from rows and search", () => {
    const erased = { ...customer("z", 400, "Cliente eliminado"), phoneNumber: "anon-123456", anonymizedAt: daysAgo(1) };
    const [row] = buildCrmRows([erased], [], NOW);
    assert.equal(row!.phoneNumber, "");
    assert.equal(row!.anonymized, true);
    assert.equal(matchesSearch(row!, "123456"), false);
  });

  it("applies the search filter", () => {
    const page = queryCrmRows(rows, { ...base, search: "bea" });
    assert.deepEqual(page.items.map((r) => r.id), ["b"]);
  });
});
