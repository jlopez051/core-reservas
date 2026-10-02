import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BookingStatus } from "@prisma/client";
import { canMarkNoShow, isValidStatusTransition } from "./booking.rules";

/** Booking state machine, including `NO_SHOW` (Hito 20f, CRM Fase 2 A1). */

const ALL = Object.values(BookingStatus);

describe("isValidStatusTransition", () => {
  it("allows CONFIRMED -> NO_SHOW", () => {
    assert.equal(isValidStatusTransition("CONFIRMED", "NO_SHOW"), true);
  });

  it("only reaches NO_SHOW from CONFIRMED", () => {
    for (const from of ALL.filter((s) => s !== "CONFIRMED")) {
      assert.equal(isValidStatusTransition(from, "NO_SHOW"), false, `${from} -> NO_SHOW`);
    }
  });

  it("treats NO_SHOW as terminal", () => {
    for (const to of ALL) assert.equal(isValidStatusTransition("NO_SHOW", to), false, `NO_SHOW -> ${to}`);
  });

  it("keeps the pre-existing transitions unchanged", () => {
    assert.equal(isValidStatusTransition("PENDING", "CONFIRMED"), true);
    assert.equal(isValidStatusTransition("PENDING", "CANCELLED"), true);
    assert.equal(isValidStatusTransition("PENDING", "COMPLETED"), false);
    assert.equal(isValidStatusTransition("CONFIRMED", "CANCELLED"), true);
    assert.equal(isValidStatusTransition("CONFIRMED", "COMPLETED"), true);
    assert.equal(isValidStatusTransition("COMPLETED", "CANCELLED"), false);
  });
});

describe("canMarkNoShow", () => {
  const now = new Date("2026-10-02T10:00:00Z");
  it("is false before the start time", () => {
    assert.equal(canMarkNoShow(new Date("2026-10-02T10:00:01Z"), now), false);
  });
  it("is true at or after the start time", () => {
    assert.equal(canMarkNoShow(now, now), true);
    assert.equal(canMarkNoShow(new Date("2026-10-01T10:00:00Z"), now), true);
  });
});
