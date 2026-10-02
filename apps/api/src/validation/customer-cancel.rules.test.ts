import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BookingStatus } from "@prisma/client";
import { checkCustomerCancel, customerCancelDeadline } from "./customer-cancel.rules";

const START = new Date("2026-10-10T10:00:00Z");

describe("checkCustomerCancel", () => {
  it("allows PENDING and CONFIRMED bookings up to 24 h before the start", () => {
    const justInTime = new Date("2026-10-09T10:00:00Z");
    assert.equal(checkCustomerCancel(BookingStatus.PENDING, START, justInTime).allowed, true);
    assert.equal(checkCustomerCancel(BookingStatus.CONFIRMED, START, justInTime).allowed, true);
  });

  it("refuses inside the last 24 h", () => {
    const late = new Date("2026-10-09T10:00:01Z");
    assert.deepEqual(checkCustomerCancel(BookingStatus.CONFIRMED, START, late), {
      allowed: false,
      reason: "TOO_LATE",
      deadline: customerCancelDeadline(START),
    });
  });

  it("refuses bookings that are no longer active", () => {
    const early = new Date("2026-10-01T10:00:00Z");
    for (const status of [BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW]) {
      const check = checkCustomerCancel(status, START, early);
      assert.equal(check.allowed, false);
      assert.equal(check.allowed === false && check.reason, "NOT_ACTIVE");
    }
  });
});
