import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getBookingErrorCopy } from "./booking-error-copy";

describe("booking-error-copy: BOOKING_TOO_FAR_AHEAD (Hito 12 M2, sin firma de Marketing)", () => {
  const copy = getBookingErrorCopy("BOOKING_TOO_FAR_AHEAD");

  it("has its own copy (not the generic network fallback) with the 'Elegir otro horario' action", () => {
    assert.notDeepEqual(copy, getBookingErrorCopy("NETWORK_ERROR"));
    assert.equal(copy.actionLabel, "Elegir otro horario");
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
