import assert from "node:assert/strict";
import { BookingStatus } from "@prisma/client";
import { describe, it } from "node:test";
import { isConfirmedCancellationNotification, isPendingResolutionNotification } from "./booking-notification.rules";

const ALL_STATUSES = Object.values(BookingStatus);

describe("isPendingResolutionNotification", () => {
  it("is true only for PENDING -> CONFIRMED and PENDING -> CANCELLED", () => {
    assert.equal(isPendingResolutionNotification(BookingStatus.PENDING, BookingStatus.CONFIRMED), true);
    assert.equal(isPendingResolutionNotification(BookingStatus.PENDING, BookingStatus.CANCELLED), true);
  });

  it("is false for CONFIRMED -> CANCELLED (that's the OTHER predicate's job)", () => {
    assert.equal(isPendingResolutionNotification(BookingStatus.CONFIRMED, BookingStatus.CANCELLED), false);
  });

  it("is false for every other (expectedStatus, status) combination", () => {
    for (const expected of ALL_STATUSES) {
      for (const status of ALL_STATUSES) {
        const isOriginalScope =
          expected === BookingStatus.PENDING && (status === BookingStatus.CONFIRMED || status === BookingStatus.CANCELLED);
        assert.equal(
          isPendingResolutionNotification(expected, status),
          isOriginalScope,
          `expected=${expected} status=${status}`,
        );
      }
    }
  });
});

describe("isConfirmedCancellationNotification", () => {
  it("is true only for CONFIRMED -> CANCELLED", () => {
    assert.equal(isConfirmedCancellationNotification(BookingStatus.CONFIRMED, BookingStatus.CANCELLED), true);
  });

  it("is false for CONFIRMED -> COMPLETED (no notification for that transition)", () => {
    assert.equal(isConfirmedCancellationNotification(BookingStatus.CONFIRMED, BookingStatus.COMPLETED), false);
  });

  it("is false for PENDING -> CANCELLED (that's the OTHER predicate's job, no double-fire)", () => {
    assert.equal(isConfirmedCancellationNotification(BookingStatus.PENDING, BookingStatus.CANCELLED), false);
  });

  it("is false for every other (expectedStatus, status) combination", () => {
    for (const expected of ALL_STATUSES) {
      for (const status of ALL_STATUSES) {
        const isNoShowScope = expected === BookingStatus.CONFIRMED && status === BookingStatus.CANCELLED;
        assert.equal(
          isConfirmedCancellationNotification(expected, status),
          isNoShowScope,
          `expected=${expected} status=${status}`,
        );
      }
    }
  });
});

describe("the two predicates never both fire for the same transition", () => {
  it("no (expectedStatus, status) pair triggers both notifications at once", () => {
    for (const expected of ALL_STATUSES) {
      for (const status of ALL_STATUSES) {
        const both = isPendingResolutionNotification(expected, status) && isConfirmedCancellationNotification(expected, status);
        assert.equal(both, false, `expected=${expected} status=${status}`);
      }
    }
  });
});
