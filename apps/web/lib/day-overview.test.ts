import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDayLede, getNextStart, getOpeningWindow, groupBookingsByStatus, layoutTimeline } from "./day-overview";
import type { BookingDto, BookingStatus } from "@/types/booking";

function booking(id: string, start: string, end: string, status: BookingStatus = "CONFIRMED", resourceId = "r1"): BookingDto {
  return {
    id,
    tenantId: "t",
    userId: "u",
    resourceId,
    serviceId: "s",
    contactName: null,
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
    status,
    createdAt: "",
    updatedAt: "",
  };
}

// Local-time strings (no zone suffix): the dashboard reads dates in the browser's zone.
const DAY = new Date(2026, 9, 2); // Friday 2 October 2026

test("groupBookingsByStatus: four columns, chronological", () => {
  const groups = groupBookingsByStatus([
    booking("b", "2026-10-02T11:00", "2026-10-02T11:30", "PENDING"),
    booking("a", "2026-10-02T09:00", "2026-10-02T09:30", "PENDING"),
    booking("c", "2026-10-02T10:00", "2026-10-02T10:30", "COMPLETED"),
  ]);
  assert.deepEqual(groups.PENDING.map((b) => b.id), ["a", "b"]);
  assert.deepEqual(groups.COMPLETED.map((b) => b.id), ["c"]);
  assert.equal(groups.CONFIRMED.length, 0);
  assert.equal(groups.CANCELLED.length, 0);
});

test("layoutTimeline: percentages of the visible range, cancelled skipped, edges clipped", () => {
  const lanes = layoutTimeline(
    [
      booking("a", "2026-10-02T10:00", "2026-10-02T11:00"),
      booking("x", "2026-10-02T12:00", "2026-10-02T13:00", "CANCELLED"),
      booking("late", "2026-10-02T19:30", "2026-10-02T21:00", "CONFIRMED", "r2"),
    ],
    DAY,
    9,
    20,
  );
  const r1 = lanes.get("r1");
  assert.ok(r1);
  assert.equal(r1.length, 1);
  assert.ok(Math.abs(r1[0].leftPct - (1 / 11) * 100) < 1e-9);
  assert.ok(Math.abs(r1[0].widthPct - (1 / 11) * 100) < 1e-9);
  const r2 = lanes.get("r2");
  assert.ok(r2);
  assert.ok(Math.abs(r2[0].leftPct + r2[0].widthPct - 100) < 1e-9, "a booking past closing is clipped at the right edge");
});

test("getOpeningWindow reads the weekday of the date and tolerates bad data", () => {
  assert.deepEqual(getOpeningWindow({ fri: { open: "09:00", close: "20:00" } }, DAY), { open: "09:00", close: "20:00" });
  assert.equal(getOpeningWindow({ fri: null }, DAY), null);
  assert.equal(getOpeningWindow("garbage", DAY), null);
});

test("buildDayLede: empty, singular/plural, pending, next start", () => {
  assert.equal(buildDayLede({ bookingsCount: 0, pendingCount: 0, nextStart: null, isToday: true }), "Todavía no hay reservas hoy.");
  assert.equal(buildDayLede({ bookingsCount: 0, pendingCount: 0, nextStart: null, isToday: false }), "No hay reservas este día.");
  assert.equal(
    buildDayLede({ bookingsCount: 6, pendingCount: 2, nextStart: "10:30", isToday: true }),
    "Tienes 6 reservas hoy y 2 esperan tu respuesta. La siguiente empieza a las 10:30.",
  );
  assert.equal(
    buildDayLede({ bookingsCount: 1, pendingCount: 1, nextStart: "09:00", isToday: false }),
    "Tienes 1 reserva este día y 1 espera tu respuesta. La primera empieza a las 09:00.",
  );
  assert.equal(buildDayLede({ bookingsCount: 3, pendingCount: 0, nextStart: null, isToday: true }), "Tienes 3 reservas hoy.");
});

test("getNextStart: today skips what already started, another day takes the first", () => {
  const list = [
    booking("a", "2026-10-02T09:00", "2026-10-02T09:30"),
    booking("b", "2026-10-02T12:00", "2026-10-02T12:30"),
    booking("c", "2026-10-02T08:00", "2026-10-02T08:30", "CANCELLED"),
  ];
  assert.equal(getNextStart(list, true, new Date(2026, 9, 2, 10, 0)), "12:00");
  assert.equal(getNextStart(list, false), "09:00");
  assert.equal(getNextStart(list, true, new Date(2026, 9, 2, 13, 0)), null);
});
