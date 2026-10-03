/**
 * Image storage settings (Hito 25c, F8): Supabase Storage, reached over its REST API with `fetch` (no client
 * library). Pure parser, unit-tested in `storage-config.test.ts`. The service-role key is a full-access secret of
 * the Supabase project: it lives only in `apps/api`'s environment and is never logged or put in an error message.
 */

export interface StorageConfig {
  /** Project URL without a trailing slash, e.g. `https://abcd.supabase.co`. */
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

export class StorageConfigError extends Error {}

const BUCKET_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;

/**
 * @returns the settings, or `null` when uploads are simply not set up (`SUPABASE_URL` and
 *   `SUPABASE_SERVICE_ROLE_KEY` both unset): the endpoint then answers `503 UPLOADS_NOT_CONFIGURED`.
 * @throws StorageConfigError when only one of the two is set, the URL is not `https` (plain `http` only outside
 *   production, for a local stand-in) or the bucket name is invalid. The message names the rule, never a value.
 */
export function parseStorageConfig(env: Readonly<Record<string, string | undefined>>): StorageConfig | null {
  const url = env.SUPABASE_URL?.trim() ?? "";
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url && !serviceRoleKey) {
    return null;
  }
  if (!url || !serviceRoleKey) {
    throw new StorageConfigError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set together.");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new StorageConfigError("SUPABASE_URL is not a valid URL.");
  }
  const httpAllowed = env.NODE_ENV !== "production";
  if (parsed.protocol !== "https:" && !(httpAllowed && parsed.protocol === "http:")) {
    throw new StorageConfigError("SUPABASE_URL must use https.");
  }
  const bucket = env.SUPABASE_STORAGE_BUCKET?.trim() || "landing";
  if (!BUCKET_PATTERN.test(bucket)) {
    throw new StorageConfigError("SUPABASE_STORAGE_BUCKET must be lowercase letters, digits and hyphens.");
  }
  return { url: parsed.origin, serviceRoleKey, bucket };
}
