import { test } from "node:test";
import assert from "node:assert/strict";
import { isReminderDue, reminderStartRange } from "./booking-reminder.rules";

const now = new Date("2026-10-04T10:00:00Z");
const hours = (h: number) => new Date(now.getTime() + h * 3_600_000);
const longAgo = new Date("2026-09-01T10:00:00Z");

test("the start range is 24.5 h to 30 h ahead", () => {
  const { from, to } = reminderStartRange(now);
  assert.equal(from.toISOString(), "2026-10-05T10:30:00.000Z");
  assert.equal(to.toISOString(), "2026-10-05T16:00:00.000Z");
});

test("due inside the window, for a booking made well ahead", () => {
  assert.equal(isReminderDue(hours(27), longAgo, now), true);
  assert.equal(isReminderDue(hours(30), longAgo, now), true);
});

test("not due before the window opens or once the cancel deadline is near", () => {
  assert.equal(isReminderDue(hours(31), longAgo, now), false);
  assert.equal(isReminderDue(hours(24.5), longAgo, now), false);
  assert.equal(isReminderDue(hours(2), longAgo, now), false);
});

test("not due for a booking made less than 48 h ahead", () => {
  assert.equal(isReminderDue(hours(27), hours(-20), now), false);
  assert.equal(isReminderDue(hours(27), hours(-21), now), true);
});
