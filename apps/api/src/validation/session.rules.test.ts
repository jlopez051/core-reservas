import { test } from "node:test";
import assert from "node:assert/strict";
import { isSessionIssuedAfterCutoff, sessionCutoff } from "./session.rules";

test("sessionCutoff floors to the second", () => {
  assert.equal(sessionCutoff(new Date("2026-10-04T10:00:05.987Z")).toISOString(), "2026-10-04T10:00:05.000Z");
});

test("no cut-off accepts every token", () => {
  assert.equal(isSessionIssuedAfterCutoff(0, null), true);
});

test("a token signed in the same second as the cut-off is accepted", () => {
  const cutoff = sessionCutoff(new Date("2026-10-04T10:00:05.400Z"));
  assert.equal(isSessionIssuedAfterCutoff(Date.parse("2026-10-04T10:00:05Z") / 1000, cutoff), true);
});

test("a token signed one second before the cut-off is rejected", () => {
  const cutoff = sessionCutoff(new Date("2026-10-04T10:00:05.400Z"));
  assert.equal(isSessionIssuedAfterCutoff(Date.parse("2026-10-04T10:00:04Z") / 1000, cutoff), false);
});
