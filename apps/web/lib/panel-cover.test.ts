import { test } from "node:test";
import assert from "node:assert/strict";
import { currentHour, greeting, initials } from "./panel-cover";

test("initials: first letters of the first two words, or the first two letters of one word", () => {
  assert.equal(initials("Estudio Lumbre"), "EL");
  assert.equal(initials("  centro   de   día "), "CD");
  assert.equal(initials("Ágora"), "ÁG");
  assert.equal(initials(""), "?");
});

test("greeting: Spanish greeting by hour, lunch time ends the morning", () => {
  assert.equal(greeting(6), "Buenos días");
  assert.equal(greeting(13), "Buenos días");
  assert.equal(greeting(14), "Buenas tardes");
  assert.equal(greeting(20), "Buenas tardes");
  assert.equal(greeting(21), "Buenas noches");
  assert.equal(greeting(0), "Buenas noches");
  assert.equal(greeting(5), "Buenas noches");
});

test("currentHour: reads the hour in the given time zone", () => {
  const hour = currentHour("UTC");
  assert.ok(Number.isInteger(hour) && hour >= 0 && hour <= 23);
  assert.equal(hour, new Date().getUTCHours());
});
