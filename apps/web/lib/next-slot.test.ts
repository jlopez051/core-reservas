import { test } from "node:test";
import assert from "node:assert/strict";
import { earliestFreeSlot, NEXT_SLOT_MAX_DAYS, NEXT_SLOT_MAX_RESOURCES, nextSlotText, planNextSlotSearch } from "./next-slot";
import type { PublicResourceDto, PublicServiceDto } from "@/types/public";

const MADRID = "Europe/Madrid";
// Monday 21 December 2026, 17:10 in Madrid.
const now = new Date("2026-12-21T16:10:00Z");
const hours = {
  mon: { open: "09:00", close: "18:00" },
  tue: { open: "09:00", close: "18:00" },
  thu: { open: "09:00", close: "13:00" },
};
const tenant = { businessHours: hours, timezone: MADRID, closures: [] };
const service = (id: string, durationMin: number): PublicServiceDto => ({ id, name: id, durationMin, price: "10", description: null, imageUrl: null });
const resource = (id: string, overrides: Partial<PublicResourceDto> = {}): PublicResourceDto => ({ id, name: id, serviceIds: null, workingHours: null, ...overrides });

test("planNextSlotSearch skips closed days and uses each resource's shortest service", () => {
  const days = planNextSlotSearch(tenant, [resource("r1")], [service("s1", 60), service("s2", 30)], now);
  // Four open days: Monday, Tuesday, Thursday and the next Monday (Wednesday and the weekend have no hours).
  assert.deepEqual(days.map((day) => day.date), ["2026-12-21", "2026-12-22", "2026-12-24", "2026-12-28"]);
  assert.equal(days[0].checks[0].durationMin, 30);
  // 17:10 with 5 minutes of tolerance and 30 min services: 17:30 is today's only start.
  assert.deepEqual(days[0].checks[0].slots, ["17:30"]);
});

test("planNextSlotSearch respects closures, offered services and the resource cap", () => {
  const closed = { ...tenant, closures: [{ startsOn: "2026-12-22", endsOn: "2026-12-22", label: null }] };
  assert.deepEqual(planNextSlotSearch(closed, [resource("r1")], [service("s1", 30)], now).map((day) => day.date), [
    "2026-12-21",
    "2026-12-24",
    "2026-12-28",
    "2026-12-29",
  ]);
  // The window bounds the search: `0` = today only.
  assert.deepEqual(planNextSlotSearch(tenant, [resource("r1")], [service("s1", 30)], now, 0).length, 1);
  // A resource offering none of the active services is never asked about.
  assert.deepEqual(planNextSlotSearch(tenant, [resource("r1", { serviceIds: ["gone"] })], [service("s1", 30)], now), []);
  const many = Array.from({ length: 5 }, (_, i) => resource(`r${i}`));
  assert.equal(planNextSlotSearch(tenant, many, [service("s1", 30)], now)[1].checks.length, NEXT_SLOT_MAX_RESOURCES);
  assert.equal(planNextSlotSearch(tenant, many, [service("s1", 30)], now).length, NEXT_SLOT_MAX_DAYS);
});

test("earliestFreeSlot takes the first free start across resources and ignores failed requests", () => {
  const [, tuesday] = planNextSlotSearch(tenant, [resource("r1"), resource("r2")], [service("s1", 30)], now);
  const busyMorningR1 = [{ start: "2026-12-22T08:00:00.000Z", end: "2026-12-22T10:00:00.000Z" }]; // 09:00-11:00 local
  const busyFromNineR2 = [{ start: "2026-12-22T08:00:00.000Z", end: "2026-12-22T09:30:00.000Z" }]; // 09:00-10:30 local
  assert.equal(earliestFreeSlot(tuesday, [busyMorningR1, busyFromNineR2], MADRID, now), "10:30");
  assert.equal(earliestFreeSlot(tuesday, [busyMorningR1, null], MADRID, now), "11:00");
  assert.equal(earliestFreeSlot(tuesday, [null, null], MADRID, now), null);
});

test("nextSlotText names today, tomorrow or the weekday", () => {
  assert.equal(nextSlotText("2026-12-21", "17:30", MADRID, now), "Próxima hora para reservar: hoy a las 17:30");
  assert.equal(nextSlotText("2026-12-22", "09:00", MADRID, now), "Próxima hora para reservar: mañana a las 09:00");
  assert.equal(nextSlotText("2026-12-24", "09:00", MADRID, now), "Próxima hora para reservar: el jueves 24 a las 09:00");
  assert.equal(nextSlotText("2026-12-28", "09:00", MADRID, now), "Próxima hora para reservar: el lunes 28 a las 09:00");
  assert.equal(nextSlotText("2027-01-10", "09:00", MADRID, now), null);
});
