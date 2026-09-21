import { createHash } from "node:crypto";

/** First key of the two-int `pg_advisory_xact_lock(int, int)` pair: a fixed
 * namespace for "serialize bookings of one Resource", so these locks can never
 * collide with an advisory lock some other feature might take later. */
export const BOOKING_RESOURCE_LOCK_NAMESPACE = int32FromHash("core-reservas:booking:resource-namespace");

/** First 4 bytes of SHA-256(`text`) as a signed 32-bit integer (Postgres `int4`). */
function int32FromHash(text: string): number {
  return createHash("sha256").update(text).digest().readInt32BE(0);
}

/**
 * Derives the `(namespace, key)` int4 pair used with
 * `pg_advisory_xact_lock(int, int)` to serialize booking creation for ONE
 * `Resource` (Hito 12 M2, finding F-3).
 *
 * Deterministic and computed here rather than with Postgres' `hashtext`
 * (an undocumented internal). Two different resources CAN hash to the same
 * 32-bit key (birthday odds ~n^2/2^33); that only makes them wait for each
 * other needlessly — it can never let two bookings of the SAME resource run
 * unserialized, which is the only property that matters for correctness.
 *
 * @param resourceId - `Resource.id` (UUID).
 * @returns `[namespace, key]`, both in `[-2^31, 2^31-1]`.
 */
export function resourceLockKeys(resourceId: string): [number, number] {
  return [BOOKING_RESOURCE_LOCK_NAMESPACE, int32FromHash(`resource:${resourceId}`)];
}
