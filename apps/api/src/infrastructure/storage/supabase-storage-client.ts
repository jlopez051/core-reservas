import type { StorageConfig } from "../../config/storage-config";

/**
 * The only module that talks to Supabase Storage (Hito 25c, F8), through its REST API with `fetch`: no new
 * dependency. The service-role key goes only in the request headers; it is never logged.
 */

const UPLOAD_TIMEOUT_MS = 20_000;
/** Uploaded files never change (random names), so browsers and CDNs may keep them for a year. */
const CACHE_CONTROL_SECONDS = "31536000";

export class StorageRequestError extends Error {}

/**
 * Stores `bytes` at `key` in the configured bucket. Never overwrites (`x-upsert: false`).
 *
 * @throws StorageRequestError on a non-2xx answer, a network failure or a timeout; the message holds the HTTP status
 *   at most, never the response body or the key.
 */
export async function uploadObject(config: StorageConfig, key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${config.url}/storage/v1/object/${config.bucket}/${encodeObjectKey(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.serviceRoleKey}`,
        apikey: config.serviceRoleKey,
        "Content-Type": contentType,
        "Cache-Control": `max-age=${CACHE_CONTROL_SECONDS}`,
        "x-upsert": "false",
      },
      body: bytes,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
  } catch {
    throw new StorageRequestError("Storage request failed (network or timeout).");
  }
  if (!response.ok) {
    throw new StorageRequestError(`Storage answered HTTP ${response.status}.`);
  }
}

/** Public URL of an object in a public bucket. */
export function publicObjectUrl(config: StorageConfig, key: string): string {
  return `${config.url}/storage/v1/object/public/${config.bucket}/${encodeObjectKey(key)}`;
}

function encodeObjectKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}
