import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import { getBookingErrorCopy } from "./booking-error-copy";

describe("booking-error-copy: BOOKING_TOO_FAR_AHEAD (Hito 12 M2 body/title firmados en 13b; actionLabel Hito 13 M6)", () => {
  const copy = getBookingErrorCopy("BOOKING_TOO_FAR_AHEAD");

  it("has its own copy (not the generic network fallback) with the 'Elegir otra fecha' action (M6: the recovery step now has a date picker)", () => {
    assert.notDeepEqual(copy, getBookingErrorCopy("NETWORK_ERROR"));
    assert.equal(copy.actionLabel, "Elegir otra fecha");
    assert.equal(copy.recovery, "secondary");
    assert.equal(copy.severity, "error");
  });

  it("follows the 08c lexical discipline: never 'reservar'/'confirmar' before submit, no blame", () => {
    const text = `${copy.title} ${copy.body}`.toLowerCase();
    assert.ok(!/reserv|confirm/.test(text), `forbidden word in: ${text}`);
    assert.ok(text.includes("solicitud"));
    assert.ok(!/\bhas\b|\bhaces\b|\bte has equivocado\b/.test(text), "must not blame the client");
  });

  it("does not hardcode the configurable limit (the API does not send it)", () => {
    assert.ok(!/\d/.test(`${copy.title} ${copy.body}`), "no numbers in the copy");
  });

  it("an unknown code still falls back to the generic copy", () => {
    assert.deepEqual(getBookingErrorCopy("SOMETHING_NEW"), getBookingErrorCopy("NETWORK_ERROR"));
  });
});

describe("booking-error-copy: lexical fix of docs/hitos/13b_copy_signoff.md section 4 (Hito 13 M6, previously uncovered)", () => {
  test("DEFAULT_COPY.body (NETWORK_ERROR / UNKNOWN) never claims the time slot is still 'libre' after a failed submit", () => {
    for (const code of ["NETWORK_ERROR", "UNKNOWN"] as const) {
      const text = getBookingErrorCopy(code).body.toLowerCase();
      assert.ok(!/\blibre\b/.test(text), `${code}.body must not claim availability: "${text}"`);
      assert.ok(text.includes("solicitud"), `${code}.body should describe what is actually known (the request)`);
    }
  });

  test("CONFLICT.body says 'ha solicitado', never 'ha reservado' (a 409 can fire against another PENDING request, not only a confirmed one)", () => {
    const text = getBookingErrorCopy("CONFLICT").body.toLowerCase();
    assert.ok(!/\bha reservado\b/.test(text), `CONFLICT.body must not say "ha reservado": "${text}"`);
    assert.ok(/\bha solicitado\b/.test(text), `CONFLICT.body should say "ha solicitado": "${text}"`);
  });

  test("BOOKING_TOO_FAR_AHEAD names the date, not the hour, as the cause (13b section 3)", () => {
    const text = getBookingErrorCopy("BOOKING_TOO_FAR_AHEAD").body.toLowerCase();
    assert.ok(text.includes("fecha"), `body should name "fecha" as the cause: "${text}"`);
  });

  test("OUTSIDE_BUSINESS_HOURS body names 'horario' explicitly in the recovery instruction (13b section 2)", () => {
    const text = getBookingErrorCopy("OUTSIDE_BUSINESS_HOURS").body.toLowerCase();
    assert.ok(text.includes("elige otro horario"), `body should say "Elige otro horario": "${text}"`);
  });
});
