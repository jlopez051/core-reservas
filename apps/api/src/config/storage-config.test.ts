import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStorageConfig, StorageConfigError } from "./storage-config";

const SECRET = "service-role-secret-value";

test("parseStorageConfig: unset means uploads are off", () => {
  assert.equal(parseStorageConfig({}), null);
  assert.equal(parseStorageConfig({ SUPABASE_URL: " ", SUPABASE_SERVICE_ROLE_KEY: "" }), null);
});

test("parseStorageConfig: valid settings, default bucket and trimmed origin", () => {
  assert.deepEqual(parseStorageConfig({ SUPABASE_URL: "https://abcd.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: SECRET }), {
    url: "https://abcd.supabase.co",
    serviceRoleKey: SECRET,
    bucket: "landing",
  });
  assert.equal(parseStorageConfig({ SUPABASE_URL: "https://a.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SECRET, SUPABASE_STORAGE_BUCKET: "fotos" })?.bucket, "fotos");
});

test("parseStorageConfig: half-set, plain http in production or a bad bucket fail without leaking the key", () => {
  const bad = [
    { SUPABASE_URL: "https://a.supabase.co" },
    { SUPABASE_SERVICE_ROLE_KEY: SECRET },
    { SUPABASE_URL: "not a url", SUPABASE_SERVICE_ROLE_KEY: SECRET },
    { SUPABASE_URL: "http://a.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SECRET, NODE_ENV: "production" },
    { SUPABASE_URL: "ftp://a.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SECRET },
    { SUPABASE_URL: "https://a.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SECRET, SUPABASE_STORAGE_BUCKET: "../otro" },
  ];
  for (const env of bad) {
    assert.throws(
      () => parseStorageConfig(env),
      (err: unknown) => err instanceof StorageConfigError && !err.message.includes(SECRET),
      JSON.stringify(env),
    );
  }
  // A local stand-in over http is fine outside production.
  assert.equal(parseStorageConfig({ SUPABASE_URL: "http://127.0.0.1:5999", SUPABASE_SERVICE_ROLE_KEY: SECRET })?.url, "http://127.0.0.1:5999");
});
