/**
 * Sender identity for every outgoing email (Hito 12, M3 / B2): who the email
 * "comes from", the platform's own name, and the optional `Reply-To`.
 *
 * Pure (no I/O beyond reading `process.env` inside the two `resolve*`
 * helpers, which take the env as a parameter so tests never touch the real
 * one). The rules here exist for ONE reason: a `Tenant.name` is free text
 * typed by a business owner and ends up inside an email header
 * (`From: Name <addr>`). Header text must never be able to (a) start a new
 * header line (CR/LF injection: `Bcc:`, `Subject:` ...), (b) close the
 * display name and swap the address (`"x" <attacker@evil.com>`), or (c)
 * visually spoof another address or reorder the text (`@`, bidi controls).
 *
 * White-label rule (`docs/hitos/11b_pulido_marketing.md`, B2): the address
 * (`RESEND_FROM_EMAIL`) is the platform's — only a verified domain may send —
 * but the VISIBLE NAME of the customer-facing emails is the tenant's.
 */

/** Platform name used in emails addressed to the `Operator` (never in the ones the end customer receives). Override with `PLATFORM_NAME`. */
export const DEFAULT_PLATFORM_NAME = "Core Reservas";

/** Resend's shared sandbox sender address (works without a verified domain) — used when `RESEND_FROM_EMAIL` is unset. */
export const DEFAULT_FROM_ADDRESS = "onboarding@resend.dev";

/** Longest display name kept (code points). A `From` name longer than this is truncated, not rejected. */
export const MAX_DISPLAY_NAME_LENGTH = 64;

/** RFC 5321 upper bound for a whole address. */
const MAX_ADDRESS_LENGTH = 254;

/**
 * Deliberately strict subset of RFC 5322 addr-spec: ASCII local part and a
 * dotted ASCII domain. Anything exotic (quoted local parts, comments, IDN in
 * raw form, whitespace, CR/LF, angle brackets) is rejected — a stricter
 * grammar is the safe side for a value that lands in a header.
 */
const ADDRESS_PATTERN = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

/** Control (Cc), format (Cf: zero-width, bidi overrides/isolates, BOM), line/paragraph separators, surrogates and private use. */
const UNSAFE_DISPLAY_CHARS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\p{Co}]/gu;

/** Characters that could end the display name, start another mailbox or make it look like an address. */
const HEADER_SYNTAX_CHARS = /["<>\\@]/g;

/** RFC 5322 "specials" that remain after sanitizing; a display name containing one must be sent as a quoted string. */
const NEEDS_QUOTING = /[()[\]:;,.]/;

/** Thrown for an unusable sender configuration. The message NEVER contains the offending value. */
export class EmailIdentityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailIdentityError";
  }
}

/**
 * Turns free text (a `Tenant.name`) into a display name that is safe to put
 * in a `From` header.
 *
 * Removes control/format/separator characters (so no CR, LF, NUL, U+2028,
 * bidi overrides, zero-width), replaces them by a space where they could be
 * separating words, deletes `" < > \ @`, collapses whitespace, trims and
 * truncates to `maxLength` code points.
 *
 * @param raw - untrusted text.
 * @param maxLength - maximum length in code points (default {@link MAX_DISPLAY_NAME_LENGTH}).
 * @returns the sanitized name, possibly `""` when nothing printable is left (callers must fall back).
 */
export function sanitizeDisplayName(raw: string, maxLength: number = MAX_DISPLAY_NAME_LENGTH): string {
  const singleLine = raw.replace(UNSAFE_DISPLAY_CHARS, " ").replace(HEADER_SYNTAX_CHARS, "");
  const collapsed = singleLine.replace(/\s+/gu, " ").trim();
  const truncated = Array.from(collapsed).slice(0, maxLength).join("").trim();
  return truncated;
}

/**
 * @param value - candidate address.
 * @returns `true` when `value` is a bare `local@domain` address in the strict grammar above.
 */
export function isValidEmailAddress(value: string): boolean {
  return value.length <= MAX_ADDRESS_LENGTH && ADDRESS_PATTERN.test(value);
}

export interface ParsedSender {
  /** Sanitized display name from the config, when it had one. */
  name?: string;
  /** Validated bare address. */
  address: string;
}

/**
 * Parses `RESEND_FROM_EMAIL`, accepting both `Name <addr@domain>` and a bare
 * `addr@domain`. `undefined`/empty means "use the sandbox default".
 *
 * @throws {EmailIdentityError} when the value is present but its address is not valid (fail closed: no email is better than an email with a forged sender). The error message does not include the value.
 */
export function parseSender(fromEnv: string | undefined): ParsedSender {
  const raw = fromEnv?.trim();
  if (!raw) return { address: DEFAULT_FROM_ADDRESS };

  const angle = /^(.*)<([^<>]*)>\s*$/su.exec(raw);
  if (angle) {
    const address = (angle[2] ?? "").trim();
    if (!isValidEmailAddress(address)) throw new EmailIdentityError("RESEND_FROM_EMAIL does not contain a valid address");
    const rawName = (angle[1] ?? "").trim().replace(/^"(.*)"$/su, "$1");
    const name = sanitizeDisplayName(rawName);
    return name ? { name, address } : { address };
  }

  if (!isValidEmailAddress(raw)) throw new EmailIdentityError("RESEND_FROM_EMAIL is not a valid address");
  return { address: raw };
}

/**
 * Formats `Name <address>`. The name must already be sanitized (no `"`, `<`,
 * `>`, `\`, controls); it is wrapped in quotes when it contains an RFC 5322
 * special (comma, dot, colon...) so the header stays one mailbox.
 */
export function formatMailbox(displayName: string, address: string): string {
  const name = NEEDS_QUOTING.test(displayName) ? `"${displayName}"` : displayName;
  return `${name} <${address}>`;
}

/**
 * The platform's own name (for emails to the `Operator`), from `PLATFORM_NAME`
 * when set and printable, else {@link DEFAULT_PLATFORM_NAME}.
 */
export function resolvePlatformName(env: Record<string, string | undefined> = process.env): string {
  const configured = sanitizeDisplayName(env.PLATFORM_NAME ?? "");
  return configured || DEFAULT_PLATFORM_NAME;
}

/**
 * `From` for emails to the `Operator`: the platform brand. Uses the display
 * name written in `RESEND_FROM_EMAIL` when there is one, else the platform name.
 *
 * @throws {EmailIdentityError} when `RESEND_FROM_EMAIL` is malformed.
 */
export function composePlatformSender(env: Record<string, string | undefined> = process.env): string {
  const sender = parseSender(env.RESEND_FROM_EMAIL);
  return formatMailbox(sender.name ?? resolvePlatformName(env), sender.address);
}

export interface CustomerEmailEnvelope {
  /** `Tenant Name <address-from-RESEND_FROM_EMAIL>`. */
  from: string;
  /** Present only when a valid contact address was supplied. */
  replyTo?: string;
}

/**
 * `From`/`Reply-To` for emails the END CUSTOMER receives: the visible name is
 * the tenant's; the address is the platform's (`RESEND_FROM_EMAIL`).
 *
 * `Reply-To` is added only when `replyTo` is a bare, valid address — anything
 * else (a list, `Name <a@b>`, CR/LF, garbage) is DROPPED, never repaired, and
 * the email still goes out without it.
 *
 * @param input.tenantName - `Tenant.name` (untrusted free text).
 * @param input.replyTo - the tenant's contact address, when the data model has one (today it has none; see `notification.service.ts`).
 * @param env - environment (injectable for tests).
 * @throws {EmailIdentityError} when `RESEND_FROM_EMAIL` is malformed.
 */
export function composeCustomerEnvelope(
  input: { tenantName: string; replyTo?: string | null },
  env: Record<string, string | undefined> = process.env,
): CustomerEmailEnvelope {
  const sender = parseSender(env.RESEND_FROM_EMAIL);
  const displayName = sanitizeDisplayName(input.tenantName) || resolvePlatformName(env);
  const from = formatMailbox(displayName, sender.address);

  const candidate = input.replyTo?.trim();
  return candidate && isValidEmailAddress(candidate) ? { from, replyTo: candidate } : { from };
}
