import { test } from "node:test";
import assert from "node:assert/strict";
import { getLoginErrorMessage, LOGIN_GENERIC_ERROR_MESSAGE, LOGIN_RATE_LIMITED_MESSAGE } from "./login-error-copy";

test("429 shows the dedicated rate-limit message", () => {
  assert.equal(getLoginErrorMessage(429), "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
  assert.equal(getLoginErrorMessage(429), LOGIN_RATE_LIMITED_MESSAGE);
});

test("401 and every other failure keep the generic message (no account-existence oracle)", () => {
  for (const status of [400, 401, 403, 404, 500, 502, 503]) {
    assert.equal(getLoginErrorMessage(status), LOGIN_GENERIC_ERROR_MESSAGE, String(status));
  }
});

test("the rate-limit message does not hint at accounts, identities or which limit fired", () => {
  assert.doesNotMatch(LOGIN_RATE_LIMITED_MESSAGE, /cuenta|usuario|email|contraseña|IP|existe/i);
});
