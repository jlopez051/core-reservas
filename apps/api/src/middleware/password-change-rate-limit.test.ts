import { test } from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { createPasswordChangeRateLimit } from "./password-change-rate-limit";

interface FakeResponse {
  statusCode: number;
  finish: (() => void) | null;
}

function call(limit: ReturnType<typeof createPasswordChangeRateLimit>, operatorId: string, finalStatus: number): number {
  const state: FakeResponse = { statusCode: 200, finish: null };
  const res = {
    get statusCode() {
      return state.statusCode;
    },
    set() {
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json() {
      return res;
    },
    on(_event: string, handler: () => void) {
      state.finish = handler;
      return res;
    },
  };
  let passed = false;
  const next: NextFunction = () => {
    passed = true;
  };
  limit({ auth: { operatorId, tenantId: "t", role: "TENANT_STAFF" } } as unknown as Request, res as unknown as Response, next);
  if (!passed) return state.statusCode;
  state.statusCode = finalStatus;
  state.finish?.();
  return finalStatus;
}

test("failed attempts count; the next one past the max gets 429", () => {
  const limit = createPasswordChangeRateLimit([{ windowMs: 60_000, max: 2 }], () => 1_000);
  assert.equal(call(limit, "op-1", 400), 400);
  assert.equal(call(limit, "op-1", 400), 400);
  assert.equal(call(limit, "op-1", 200), 429);
  assert.equal(call(limit, "op-2", 200), 200);
});

test("successful changes give their slot back", () => {
  const limit = createPasswordChangeRateLimit([{ windowMs: 60_000, max: 1 }], () => 1_000);
  assert.equal(call(limit, "op-1", 200), 200);
  assert.equal(call(limit, "op-1", 200), 200);
});
