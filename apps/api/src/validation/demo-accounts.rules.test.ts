/**
 * Unit tests for `demo-accounts.rules.ts`, with Node's built-in `node:test`
 * through the `tsx` already in the monorepo:
 *
 *   npx tsx --test apps/api/src/validation/demo-accounts.rules.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isLockedDemoAccount, parseLockedDemoEmails } from "./demo-accounts.rules";

test("parseLockedDemoEmails: unset or empty locks nobody", () => {
  assert.equal(parseLockedDemoEmails(undefined).size, 0);
  assert.equal(parseLockedDemoEmails("").size, 0);
  assert.equal(parseLockedDemoEmails(" , ,").size, 0);
});

test("parseLockedDemoEmails: trims, lower-cases and drops empty entries", () => {
  const locked = parseLockedDemoEmails(" Lucia@Estudio-Olivo.example , nerea@estudio-olivo.example,, ");
  assert.deepEqual([...locked].sort(), ["lucia@estudio-olivo.example", "nerea@estudio-olivo.example"]);
});

test("isLockedDemoAccount: matches regardless of case and spaces", () => {
  const locked = parseLockedDemoEmails("lucia@estudio-olivo.example");
  assert.equal(isLockedDemoAccount("LUCIA@estudio-olivo.example ", locked), true);
  assert.equal(isLockedDemoAccount("otra@negocio.example", locked), false);
});

test("isLockedDemoAccount: nothing is locked when the list is empty", () => {
  assert.equal(isLockedDemoAccount("lucia@estudio-olivo.example", parseLockedDemoEmails(undefined)), false);
});
