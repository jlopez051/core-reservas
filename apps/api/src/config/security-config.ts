/**
 * Pure parsers/validators for the security-relevant environment variables
 * (Hito 12, M2 — `docs/hitos/12b_m2_prepilot_hardening.md`). Everything here
 * takes the raw env value (or the whole env object) as a parameter and never
 * reads `process.env` itself, so every rule is unit-testable without touching
 * the process environment (`security-config.test.ts`).
 *
 * Policy shared by every parser: a value that is unset gets the SAFE default;
 * a value that is set but unusable (typo, `abc`, negative, `true`...) throws
 * {@link SecurityConfigError} so the process refuses to start instead of
 * silently running with a control the operator believes is configured
 * differently. Error messages name the variable and the rule, never a secret.
 */

/** Thrown by every parser here for a set-but-invalid value. */
export class SecurityConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecurityConfigError";
  }
}

/** Reads an env value that must be a plain non-negative decimal integer. */
function parseIntegerInRange(name: string, raw: string, min: number, max: number): number {
  const trimmed = raw.trim();
  if (!/^\d{1,9}$/.test(trimmed)) {
    throw new SecurityConfigError(`${name} must be an integer between ${min} and ${max}.`);
  }
  const value = Number(trimmed);
  if (value < min || value > max) {
    throw new SecurityConfigError(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// TRUST_PROXY (finding S-1 / F2)
// ---------------------------------------------------------------------------

/** Largest number of trusted proxy hops accepted. No real topology of this
 * project needs more than 2-3 (edge proxy -> Next -> API); a large value
 * would let a client-controlled `X-Forwarded-For` entry become `req.ip`. */
export const MAX_TRUST_PROXY_HOPS = 5;

/**
 * Parses `TRUST_PROXY` into the value handed to `app.set("trust proxy", ...)`.
 *
 * - unset / empty / `false` / `0` -> `false`: Express ignores
 *   `X-Forwarded-For` and `req.ip` is the socket address (SAFE default: a
 *   caller cannot choose its own rate-limit key).
 * - an integer `1..MAX_TRUST_PROXY_HOPS` -> that many trusted hops: Express
 *   treats the socket peer plus the `n-1` nearest `X-Forwarded-For` entries
 *   as proxies and takes the next one as the client (`n = 1` -> the rightmost
 *   entry, the one appended by the proxy directly in front of `apps/api`).
 * - anything else (`true`, `loopback`, a CIDR list, negative, huge...) is
 *   rejected: `true` would trust the WHOLE header (fully spoofable) and the
 *   other forms are not needed by any topology of this repo.
 *
 * @param raw - Raw `process.env.TRUST_PROXY`.
 * @returns `false` or a hop count.
 * @throws {@link SecurityConfigError} for any other value.
 */
export function parseTrustProxy(raw: string | undefined): false | number {
  if (raw === undefined) {
    return false;
  }
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "" || trimmed === "false" || trimmed === "0") {
    return false;
  }
  return parseIntegerInRange("TRUST_PROXY", trimmed, 1, MAX_TRUST_PROXY_HOPS);
}

// ---------------------------------------------------------------------------
// Login attempt limits (finding S-2)
// ---------------------------------------------------------------------------

/** Effective policy of `middleware/login-rate-limit.ts`. */
export interface LoginRateLimitConfig {
  /** Sliding window shared by both counters, in milliseconds. */
  windowMs: number;
  /** Max FAILED-or-in-flight attempts per `(tenantSlug, email)` per window. */
  maxPerIdentity: number;
  /** Max FAILED-or-in-flight attempts per client IP per window. */
  maxPerIp: number;
}

/** Defaults justified in `docs/hitos/12b_m2_prepilot_hardening.md` section 3. */
export const DEFAULT_LOGIN_RATE_LIMIT: LoginRateLimitConfig = {
  windowMs: 15 * 60 * 1000,
  maxPerIdentity: 8,
  maxPerIp: 30,
};

/**
 * Parses the three optional login-limit variables.
 *
 * - `LOGIN_RATE_WINDOW_MINUTES` (default 15, range 1..1440)
 * - `LOGIN_MAX_ATTEMPTS_PER_IDENTITY` (default 8, range 1..1000)
 * - `LOGIN_MAX_ATTEMPTS_PER_IP` (default 30, range 1..10000)
 *
 * @param env - The environment object (normally `process.env`).
 * @throws {@link SecurityConfigError} if any is set to an unusable value.
 */
export function parseLoginRateLimitConfig(env: Record<string, string | undefined>): LoginRateLimitConfig {
  const minutes = env.LOGIN_RATE_WINDOW_MINUTES;
  const perIdentity = env.LOGIN_MAX_ATTEMPTS_PER_IDENTITY;
  const perIp = env.LOGIN_MAX_ATTEMPTS_PER_IP;
  return {
    windowMs:
      minutes === undefined || minutes.trim() === ""
        ? DEFAULT_LOGIN_RATE_LIMIT.windowMs
        : parseIntegerInRange("LOGIN_RATE_WINDOW_MINUTES", minutes, 1, 1440) * 60 * 1000,
    maxPerIdentity:
      perIdentity === undefined || perIdentity.trim() === ""
        ? DEFAULT_LOGIN_RATE_LIMIT.maxPerIdentity
        : parseIntegerInRange("LOGIN_MAX_ATTEMPTS_PER_IDENTITY", perIdentity, 1, 1000),
    maxPerIp:
      perIp === undefined || perIp.trim() === ""
        ? DEFAULT_LOGIN_RATE_LIMIT.maxPerIp
        : parseIntegerInRange("LOGIN_MAX_ATTEMPTS_PER_IP", perIp, 1, 10_000),
  };
}

// ---------------------------------------------------------------------------
// Public booking advance limit (finding F-1)
// ---------------------------------------------------------------------------

/** Default max advance, in local calendar days, of a PUBLIC booking. Chosen by
 * the founder ("apruebo", 2026-09-21); always overridable by env. */
export const DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS = 14;

/**
 * Parses `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (default 14, range 0..365; `0`
 * means "same local day only").
 *
 * @throws {@link SecurityConfigError} for a set-but-unusable value.
 */
export function parseMaxAdvanceDays(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") {
    return DEFAULT_PUBLIC_BOOKING_MAX_ADVANCE_DAYS;
  }
  return parseIntegerInRange("PUBLIC_BOOKING_MAX_ADVANCE_DAYS", raw, 0, 365);
}

// ---------------------------------------------------------------------------
// JWT_SECRET guard (finding S-5)
// ---------------------------------------------------------------------------

/** Minimum accepted `JWT_SECRET` length in production. The documented
 * generator (`randomBytes(48).toString('hex')`) yields 96 characters. */
export const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;

/** Distinct-character floor: rejects `aaaa...`/`abababab...` style values that
 * pass a pure length check. A 32+ char random secret has far more. */
const MIN_DISTINCT_CHARS = 10;

/**
 * Exact values (compared lower-cased and trimmed) that are known examples or
 * classic weak defaults. Includes the placeholders shipped in `.env.example`
 * (a test additionally reads that file so the two cannot drift apart).
 */
const KNOWN_WEAK_SECRETS: ReadonlySet<string> = new Set([
  "dev-local-placeholder-change-me",
  "change-me",
  "changeme",
  "secret",
  "jwt_secret",
  "jwtsecret",
  "jwt-secret",
  "your-secret-here",
  "your_secret_here",
  "supersecret",
  "password",
  "test",
  "example",
]);

/** Substrings that mark a value as a placeholder even when padded to length. */
const PLACEHOLDER_MARKERS: readonly string[] = ["placeholder", "change-me", "changeme", "change_me", "example", "dev-local"];

/** Why a `JWT_SECRET` was rejected. Never includes the value itself. */
export type JwtSecretRejection = "MISSING" | "TOO_SHORT" | "KNOWN_EXAMPLE" | "LOW_ENTROPY";

/** Result of {@link assessJwtSecret}. */
export type JwtSecretAssessment = { ok: true } | { ok: false; reason: JwtSecretRejection };

/**
 * Judges a candidate `JWT_SECRET` against the PRODUCTION policy. Pure: the
 * caller decides whether the policy applies (only when `NODE_ENV=production`).
 *
 * Order matters only for which reason is reported: missing -> known example /
 * placeholder marker -> too short -> too few distinct characters.
 *
 * @param secret - The candidate value (never logged or echoed).
 */
export function assessJwtSecret(secret: string | undefined): JwtSecretAssessment {
  if (secret === undefined || secret.trim().length === 0) {
    return { ok: false, reason: "MISSING" };
  }
  const normalized = secret.trim().toLowerCase();
  if (KNOWN_WEAK_SECRETS.has(normalized) || PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker))) {
    return { ok: false, reason: "KNOWN_EXAMPLE" };
  }
  if (secret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH) {
    return { ok: false, reason: "TOO_SHORT" };
  }
  if (new Set(secret).size < MIN_DISTINCT_CHARS) {
    return { ok: false, reason: "LOW_ENTROPY" };
  }
  return { ok: true };
}

/** Human-readable (secret-free) explanation for each rejection. */
const JWT_REJECTION_MESSAGE: Record<JwtSecretRejection, string> = {
  MISSING: "JWT_SECRET is not set.",
  TOO_SHORT: `JWT_SECRET is shorter than ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters.`,
  KNOWN_EXAMPLE: "JWT_SECRET is a known example/placeholder value.",
  LOW_ENTROPY: "JWT_SECRET has too little variety (repeated characters).",
};

/** Whether `env` describes a production process. */
export function isProduction(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === "production";
}

/**
 * Startup guard: in `NODE_ENV=production` throws {@link SecurityConfigError}
 * unless `JWT_SECRET` passes {@link assessJwtSecret}. In any other
 * environment it does nothing (development behavior unchanged).
 *
 * @param env - The environment object (normally `process.env`).
 * @throws {@link SecurityConfigError} carrying the reason, never the secret.
 */
export function assertProductionJwtSecret(env: Record<string, string | undefined>): void {
  if (!isProduction(env)) {
    return;
  }
  const assessment = assessJwtSecret(env.JWT_SECRET);
  if (!assessment.ok) {
    throw new SecurityConfigError(
      `${JWT_REJECTION_MESSAGE[assessment.reason]} Refusing to start in production. ` +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
    );
  }
}

// ---------------------------------------------------------------------------
// PLATFORM_API_KEY guard (Hito 15, gate 4.3 — founder-approved, scoped ONLY
// to this startup guard: `middleware/platform-auth.ts`'s header comparison
// is untouched, see `docs/hitos/15d_security_deploy_artifacts.md`)
// ---------------------------------------------------------------------------

/** Minimum accepted `PLATFORM_API_KEY` length in production. Same floor as
 * `JWT_SECRET` ({@link MIN_PRODUCTION_JWT_SECRET_LENGTH}): both are bearer
 * secrets compared byte-for-byte (`utils/jwt.ts` / `middleware/platform-auth.ts`),
 * so no looser policy is justified for one over the other. */
export const MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH = MIN_PRODUCTION_JWT_SECRET_LENGTH;

/** Why a `PLATFORM_API_KEY` was rejected. Never includes the value itself. */
export type PlatformApiKeyRejection = "MISSING" | "TOO_SHORT" | "KNOWN_EXAMPLE" | "LOW_ENTROPY";

/** Result of {@link assessPlatformApiKey}. */
export type PlatformApiKeyAssessment = { ok: true } | { ok: false; reason: PlatformApiKeyRejection };

/**
 * Judges a candidate `PLATFORM_API_KEY` against the PRODUCTION policy. Pure,
 * same shape and order as {@link assessJwtSecret} and deliberately reusing
 * its constants (`KNOWN_WEAK_SECRETS`, `PLACEHOLDER_MARKERS`,
 * `MIN_DISTINCT_CHARS`) instead of duplicating the weak-value list: both
 * secrets are compared byte-for-byte against a fixed value, so the same
 * placeholder/entropy policy applies unchanged.
 *
 * @param secret - The candidate value (never logged or echoed).
 */
export function assessPlatformApiKey(secret: string | undefined): PlatformApiKeyAssessment {
  if (secret === undefined || secret.trim().length === 0) {
    return { ok: false, reason: "MISSING" };
  }
  const normalized = secret.trim().toLowerCase();
  if (KNOWN_WEAK_SECRETS.has(normalized) || PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker))) {
    return { ok: false, reason: "KNOWN_EXAMPLE" };
  }
  if (secret.length < MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH) {
    return { ok: false, reason: "TOO_SHORT" };
  }
  if (new Set(secret).size < MIN_DISTINCT_CHARS) {
    return { ok: false, reason: "LOW_ENTROPY" };
  }
  return { ok: true };
}

/** Human-readable (secret-free) explanation for each rejection. */
const PLATFORM_API_KEY_REJECTION_MESSAGE: Record<PlatformApiKeyRejection, string> = {
  MISSING: "PLATFORM_API_KEY is not set.",
  TOO_SHORT: `PLATFORM_API_KEY is shorter than ${MIN_PRODUCTION_PLATFORM_API_KEY_LENGTH} characters.`,
  KNOWN_EXAMPLE: "PLATFORM_API_KEY is a known example/placeholder value.",
  LOW_ENTROPY: "PLATFORM_API_KEY has too little variety (repeated characters).",
};

/**
 * Startup guard: in `NODE_ENV=production` throws {@link SecurityConfigError}
 * unless `PLATFORM_API_KEY` passes {@link assessPlatformApiKey}. In any
 * other environment it does nothing (development behavior unchanged). Does
 * NOT change how `middleware/platform-auth.ts` compares the `X-Platform-Key`
 * header — this only refuses to START the process with a missing, short, or
 * example key configured.
 *
 * @param env - The environment object (normally `process.env`).
 * @throws {@link SecurityConfigError} carrying the reason, never the secret.
 */
export function assertProductionPlatformApiKey(env: Record<string, string | undefined>): void {
  if (!isProduction(env)) {
    return;
  }
  const assessment = assessPlatformApiKey(env.PLATFORM_API_KEY);
  if (!assessment.ok) {
    throw new SecurityConfigError(
      `${PLATFORM_API_KEY_REJECTION_MESSAGE[assessment.reason]} Refusing to start in production. ` +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
    );
  }
}

// ---------------------------------------------------------------------------
// BOOKING_LINK_SECRET guard (Hito 22a, gate 4.3 approved by the founder on
// 2026-10-02): signs the customer's "view / cancel my booking" links
// (`utils/booking-link-token.ts`). Same production policy as `JWT_SECRET`.
// ---------------------------------------------------------------------------

/** Used only outside production when `BOOKING_LINK_SECRET` is unset, so local
 * development works out of the box. Production refuses to start with it. */
export const DEV_BOOKING_LINK_SECRET = "dev-local-booking-link-secret";

const BOOKING_LINK_REJECTION_MESSAGE: Record<JwtSecretRejection, string> = {
  MISSING: "BOOKING_LINK_SECRET is not set.",
  TOO_SHORT: `BOOKING_LINK_SECRET is shorter than ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters.`,
  KNOWN_EXAMPLE: "BOOKING_LINK_SECRET is a known example/placeholder value.",
  LOW_ENTROPY: "BOOKING_LINK_SECRET has too little variety (repeated characters).",
};

/**
 * Startup guard: in `NODE_ENV=production` throws {@link SecurityConfigError}
 * unless `BOOKING_LINK_SECRET` passes the same policy as `JWT_SECRET`
 * ({@link assessJwtSecret}). No-op in any other environment.
 *
 * @throws {@link SecurityConfigError} carrying the reason, never the secret.
 */
export function assertProductionBookingLinkSecret(env: Record<string, string | undefined>): void {
  if (!isProduction(env)) {
    return;
  }
  const assessment = assessJwtSecret(env.BOOKING_LINK_SECRET);
  if (!assessment.ok) {
    throw new SecurityConfigError(
      `${BOOKING_LINK_REJECTION_MESSAGE[assessment.reason]} Refusing to start in production. ` +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
    );
  }
}

/**
 * The secret that signs booking links: `BOOKING_LINK_SECRET`, or
 * {@link DEV_BOOKING_LINK_SECRET} outside production when it is unset.
 *
 * @throws {@link SecurityConfigError} in production with a weak or missing secret.
 */
export function resolveBookingLinkSecret(env: Record<string, string | undefined>): string {
  assertProductionBookingLinkSecret(env);
  const secret = env.BOOKING_LINK_SECRET;
  return secret !== undefined && secret.trim().length > 0 ? secret : DEV_BOOKING_LINK_SECRET;
}
