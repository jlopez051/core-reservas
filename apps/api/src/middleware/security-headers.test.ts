import { test } from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { securityHeaders } from "./security-headers";

function run(production: boolean): Record<string, string> {
  const headers: Record<string, string> = { "X-Powered-By": "Express" };
  const res = {
    removeHeader(name: string) {
      delete headers[name];
    },
    set(nameOrMap: string | Record<string, string>, value?: string) {
      if (typeof nameOrMap === "string") headers[nameOrMap] = value ?? "";
      else Object.assign(headers, nameOrMap);
      return res;
    },
  };
  let called = false;
  const next: NextFunction = () => {
    called = true;
  };
  securityHeaders(production)({} as Request, res as unknown as Response, next);
  assert.equal(called, true);
  return headers;
}

test("sets the fixed headers and drops X-Powered-By", () => {
  const headers = run(false);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.match(headers["Content-Security-Policy"] ?? "", /frame-ancestors 'none'/);
  assert.equal(headers["X-Powered-By"], undefined);
  assert.equal(headers["Strict-Transport-Security"], undefined);
});

test("adds HSTS only in production", () => {
  assert.match(run(true)["Strict-Transport-Security"] ?? "", /max-age=31536000/);
});
